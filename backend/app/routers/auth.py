import logging
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import ApiKey, User
from app.models.invite_code import InviteCode
from app.schemas import (
    ApiKeyCreate,
    ApiKeyCreated,
    ApiKeyRead,
    ForgotPasswordRequest,
    PasswordChange,
    ResendVerificationRequest,
    ResetPasswordRequest,
    Token,
    UserCreate,
    UserResponse,
    UserUpdate,
    VerifyEmailRequest,
)
from app.services import auth_tokens, email_templates, mail_service
from app.utils.rate_limit import clear_rate_limit, enforce_rate_limit
from app.utils.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    API_KEY_MAX_PER_USER,
    generate_api_key,
    get_current_user,
    get_current_user_authenticated,
    get_password_hash,
    token_issued_before_session_invalidation,
    verify_password,
)
from app.utils.urls import public_base_url

router = APIRouter(prefix="/auth", tags=["Authentication"])
logger = logging.getLogger("app")

GENERIC_INVITE_ERROR = "Invite code is invalid, expired, or already used."


def _send_verification_email(db: Session, user: User, request: Request) -> None:
    plaintext = auth_tokens.create_user_token(
        db, user.id, "email_verify", auth_tokens.EMAIL_VERIFY_EXPIRE_MINUTES
    )
    verify_url = f"{public_base_url(request)}/verify-email?token={plaintext}"
    html, text = email_templates.verify_email(verify_url)
    mail_service.send_transactional_email(
        user.email,
        "Verify your email",
        html,
        text,
        settings,
        action_link=verify_url,
    )


class CurrencyPreferences(BaseModel):
    mode: str = Field(pattern="^(converted|separate|both)$")
    base: str = Field(pattern="^[A-Z]{3}$")
    provider: str | None = Field(default=None, pattern="^(exchange-rate-api|frankfurter)$")
    refresh_minutes: int | None = Field(default=None, ge=15, le=1440)
    show_rate_date: bool | None = None


@router.get("/me/currency-preferences", response_model=CurrencyPreferences)
def get_currency_preferences(current_user: User = Depends(get_current_user_authenticated)):
    return {"mode": current_user.currency_display_mode, "base": current_user.currency_base, "provider": current_user.currency_rate_provider, "refresh_minutes": current_user.currency_refresh_minutes, "show_rate_date": current_user.currency_show_rate_date}


@router.put("/me/currency-preferences", response_model=CurrencyPreferences)
def update_currency_preferences(
    preferences: CurrencyPreferences,
    current_user: User = Depends(get_current_user_authenticated),
    db: Session = Depends(get_db),
):
    current_user.currency_display_mode = preferences.mode
    current_user.currency_base = preferences.base
    if preferences.provider is not None:
        current_user.currency_rate_provider = preferences.provider
    if preferences.refresh_minutes is not None:
        current_user.currency_refresh_minutes = preferences.refresh_minutes
    if preferences.show_rate_date is not None:
        current_user.currency_show_rate_date = preferences.show_rate_date
    db.commit()
    return get_currency_preferences(current_user)


class DashboardPreferences(BaseModel):
    accounts: bool = True
    spending: bool = True
    income: bool = True
    recent: bool = True


class DashboardPreferencesUpdate(BaseModel):
    accounts: bool | None = None
    spending: bool | None = None
    income: bool | None = None
    recent: bool | None = None


@router.get("/me/dashboard-preferences", response_model=DashboardPreferences)
def get_dashboard_preferences(current_user: User = Depends(get_current_user_authenticated)):
    return {
        field: getattr(current_user, f"dashboard_show_{field}")
        for field in DashboardPreferences.model_fields
    }


@router.put("/me/dashboard-preferences", response_model=DashboardPreferences)
def update_dashboard_preferences(
    preferences: DashboardPreferencesUpdate,
    current_user: User = Depends(get_current_user_authenticated),
    db: Session = Depends(get_db),
):
    for field, value in preferences.model_dump(exclude_none=True).items():
        setattr(current_user, f"dashboard_show_{field}", value)
    db.commit()
    return get_dashboard_preferences(current_user)


class TransactionPreferences(BaseModel):
    page_size: Literal[10, 20, 30, 50, 100]


@router.get("/me/transaction-preferences", response_model=TransactionPreferences)
def get_transaction_preferences(current_user: User = Depends(get_current_user_authenticated)):
    return {"page_size": current_user.transactions_page_size}


@router.put("/me/transaction-preferences", response_model=TransactionPreferences)
def update_transaction_preferences(
    preferences: TransactionPreferences,
    current_user: User = Depends(get_current_user_authenticated),
    db: Session = Depends(get_db),
):
    current_user.transactions_page_size = preferences.page_size
    db.commit()
    return get_transaction_preferences(current_user)


class InterfacePreferences(BaseModel):
    language: str | None = Field(default=None, pattern="^(en|el|ru|fr|de|it|lu)$")
    theme: str | None = Field(default=None, pattern="^(light|dark|system)$")


@router.get("/me/interface-preferences", response_model=InterfacePreferences)
def get_interface_preferences(current_user: User = Depends(get_current_user_authenticated)):
    return {"language": current_user.interface_language, "theme": current_user.interface_theme}


@router.put("/me/interface-preferences", response_model=InterfacePreferences)
def update_interface_preferences(
    preferences: InterfacePreferences,
    current_user: User = Depends(get_current_user_authenticated),
    db: Session = Depends(get_db),
):
    if preferences.language is not None:
        current_user.interface_language = preferences.language
    if preferences.theme is not None:
        current_user.interface_theme = preferences.theme
    db.commit()
    return {"language": current_user.interface_language, "theme": current_user.interface_theme}


class InitialAdminInput(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=1)
    password: str = Field(min_length=8, max_length=72)


@router.get("/setup-status")
def setup_status(db: Session = Depends(get_db)):
    """Public flag used to show first-run setup; does not expose user details."""
    return {"setup_required": db.query(User.id).first() is None}


@router.post("/setup", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def setup_first_admin(user_data: InitialAdminInput, request: Request, db: Session = Depends(get_db)):
    """Create the first administrator exactly once, without an invite code."""
    from sqlalchemy import text

    enforce_rate_limit(request, email=user_data.email)
    # SQLite: serialize concurrent setup requests before checking for users.
    if db.bind is not None and db.bind.dialect.name == "sqlite":
        db.execute(text("BEGIN IMMEDIATE"))
    if db.query(User.id).first() is not None:
        raise HTTPException(status_code=409, detail="Initial setup already completed")
    if not user_data.full_name.strip():
        raise HTTPException(status_code=422, detail="Administrator name is required")
    if len(user_data.password) < 8:
        raise HTTPException(status_code=422, detail="Password must be at least 8 characters")
    admin = User(
        email=user_data.email,
        full_name=user_data.full_name,
        hashed_password=get_password_hash(user_data.password),
        is_admin=True,
        is_active=True,
        email_verified=True,
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin


@router.post(
    "/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED
)
def register(user_data: UserCreate, request: Request, db: Session = Depends(get_db)):
    """Register a new user. Requires a valid, unused, unexpired invite code."""
    enforce_rate_limit(request, email=user_data.email)

    # Check if email already exists
    if db.query(User).filter(User.email == user_data.email).first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered"
        )

    code_hash = auth_tokens.hash_token(user_data.invite_code)
    invite = db.query(InviteCode).filter(InviteCode.code_hash == code_hash).first()
    now = datetime.utcnow()
    if (
        invite is None
        or invite.used_at is not None
        or invite.revoked_at is not None
        or (invite.expires_at is not None and invite.expires_at < now)
    ):
        # Uniform error regardless of which of the above is true — never reveal
        # whether a code exists, is expired, or was already used.
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=GENERIC_INVITE_ERROR
        )

    # Create new user
    db_user = User(
        email=user_data.email,
        hashed_password=get_password_hash(user_data.password),
        full_name=user_data.full_name,
        email_verified=False,
    )
    db.add(db_user)
    db.flush()  # assign db_user.id without committing yet

    # Atomically claim the invite in the same transaction as the user insert —
    # a conditional UPDATE (not a read-then-write) closes the race where two
    # concurrent registrations both pass the check above for the same code.
    claimed = (
        db.query(InviteCode)
        .filter(
            InviteCode.id == invite.id,
            InviteCode.used_at.is_(None),
            InviteCode.revoked_at.is_(None),
        )
        .update({"used_at": now, "used_by_user_id": db_user.id})
    )
    if not claimed:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=GENERIC_INVITE_ERROR
        )

    db.commit()
    db.refresh(db_user)

    try:
        _send_verification_email(db, db_user, request)
    except Exception:
        logger.exception("Failed to send verification email to %s", db_user.email)

    return db_user


@router.post("/login", response_model=Token)
def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    """Login user and return JWT tokens."""
    enforce_rate_limit(request, email=form_data.username)

    # Find user by email
    user = db.query(User).filter(User.email == form_data.username).first()

    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Inactive user"
        )

    if not user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email before logging in. Check your inbox for a verification link.",
        )

    # Credentials checked out — don't let a legitimate sign-in eat into the
    # brute-force budget (see clear_rate_limit).
    clear_rate_limit(request, email=form_data.username)

    user.last_login_at = datetime.utcnow()
    db.commit()

    # Create tokens
    access_token = create_access_token(data={"sub": str(user.id)})
    refresh_token = create_refresh_token(data={"sub": str(user.id)})

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
    }


@router.post("/refresh", response_model=Token)
def refresh_token(refresh_token: str, db: Session = Depends(get_db)):
    """Refresh access token using refresh token."""
    payload = decode_token(refresh_token)

    if not payload or payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token"
        )

    user_id = payload.get("sub")
    user = db.query(User).filter(User.id == int(user_id)).first()

    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive",
        )

    # A refresh token minted before a password reset/change must die with the
    # old sessions — otherwise it could mint fresh access tokens (with a new
    # iat) and sidestep the invalidation entirely.
    if token_issued_before_session_invalidation(payload, user):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token"
        )

    # A silent refresh means the user is still around; keep "last login" fresh
    # without a write on every refresh.
    now = datetime.utcnow()
    if user.last_login_at is None or now - user.last_login_at > timedelta(minutes=15):
        user.last_login_at = now
        db.commit()

    # Create new tokens
    new_access_token = create_access_token(data={"sub": str(user.id)})
    new_refresh_token = create_refresh_token(data={"sub": str(user.id)})

    return {
        "access_token": new_access_token,
        "refresh_token": new_refresh_token,
        "token_type": "bearer",
    }


@router.post("/mobile-web-session")
def create_mobile_web_session(
    current_user: User = Depends(get_current_user_authenticated),
    db: Session = Depends(get_db),
):
    """Issue a short-lived, single-use code for a mobile WebView login."""
    code = auth_tokens.create_user_token(db, current_user.id, "mobile_web", 1)
    return {"code": code, "expires_in": 60}


@router.post("/mobile-web-session/exchange", response_model=Token)
def exchange_mobile_web_session(
    payload: dict,
    db: Session = Depends(get_db),
):
    """Redeem a one-time code; never accept a JWT through the WebView URL."""
    code = payload.get("code")
    if not isinstance(code, str) or not (20 <= len(code) <= 256):
        raise HTTPException(status_code=401, detail="Invalid or expired login code")
    from app.models.user_token import UserToken
    from sqlalchemy import update
    now = datetime.utcnow()
    token_hash = auth_tokens.hash_token(code)
    # Atomic claim: concurrent redemption can succeed only once.
    result = db.execute(
        update(UserToken)
        .where(
            UserToken.token_hash == token_hash,
            UserToken.purpose == "mobile_web",
            UserToken.used_at.is_(None),
            UserToken.expires_at > now,
        )
        .values(used_at=now)
    )
    if result.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=401, detail="Invalid or expired login code")
    token = db.query(UserToken).filter(UserToken.token_hash == token_hash).first()
    user = db.query(User).filter(User.id == token.user_id).first()
    if not user or not user.is_active or token_issued_before_session_invalidation(
        {"iat": int(token.created_at.timestamp())}, user
    ):
        db.rollback()
        raise HTTPException(status_code=401, detail="Invalid or expired login code")
    db.commit()
    return {
        "access_token": create_access_token(data={"sub": str(user.id)}),
        "refresh_token": create_refresh_token(data={"sub": str(user.id)}),
        "token_type": "bearer",
    }


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user_authenticated)):
    """Logout user (client should discard tokens)."""
    # In a more advanced implementation, you could blacklist tokens
    return {"message": "Successfully logged out"}


@router.get("/me", response_model=UserResponse)
def get_current_user_info(current_user: User = Depends(get_current_user_authenticated)):
    """Get current user information."""
    return current_user


@router.put("/me", response_model=UserResponse)
def update_current_user(
    user_update: UserUpdate,
    current_user: User = Depends(get_current_user_authenticated),
    db: Session = Depends(get_db),
):
    """Update current user profile."""
    # Check if email is being changed and if it's already taken
    if user_update.email and user_update.email != current_user.email:
        if db.query(User).filter(User.email == user_update.email).first():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered",
            )
        current_user.email = user_update.email

    if user_update.full_name is not None:
        current_user.full_name = user_update.full_name

    db.commit()
    db.refresh(current_user)

    return current_user


@router.post("/change-password")
def change_password(
    password_data: PasswordChange,
    current_user: User = Depends(get_current_user_authenticated),
    db: Session = Depends(get_db),
):
    """Change user password."""
    # Verify current password
    if not verify_password(
        password_data.current_password, current_user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )

    if password_data.new_password != password_data.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password and confirmation do not match",
        )

    # Update password
    current_user.hashed_password = get_password_hash(password_data.new_password)
    # Invalidate any JWTs issued before now — see get_current_user's iat check.
    current_user.sessions_valid_from = datetime.utcnow()
    db.commit()

    return {"message": "Password changed successfully"}


@router.post("/forgot-password")
def forgot_password(
    payload: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)
):
    """Always returns the same response, whether or not the email exists —
    prevents account enumeration via this endpoint."""
    enforce_rate_limit(request, email=payload.email)

    user = db.query(User).filter(User.email == payload.email).first()
    if user is not None and user.is_active:
        plaintext = auth_tokens.create_user_token(
            db, user.id, "password_reset", auth_tokens.PASSWORD_RESET_EXPIRE_MINUTES
        )
        reset_url = f"{public_base_url(request)}/reset-password?token={plaintext}"
        html, text = email_templates.password_reset(
            reset_url, auth_tokens.PASSWORD_RESET_EXPIRE_MINUTES
        )
        try:
            mail_service.send_transactional_email(
                user.email,
                "Reset your password",
                html,
                text,
                settings,
                action_link=reset_url,
            )
        except Exception:
            logger.exception("Failed to send password reset email to %s", user.email)

    return {
        "message": "If an account with that email exists, a password reset link has been sent."
    }


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Validate a password-reset token, set the new password, invalidate outstanding sessions."""
    token_row = auth_tokens.consume_user_token(db, payload.token, "password_reset")
    if token_row is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset link is invalid or has expired.",
        )

    user = db.query(User).filter(User.id == token_row.user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset link is invalid or has expired.",
        )

    user.hashed_password = get_password_hash(payload.new_password)
    user.sessions_valid_from = datetime.utcnow()
    db.commit()

    return {"message": "Password has been reset. Please log in with your new password."}


@router.post("/verify-email")
def verify_email(payload: VerifyEmailRequest, db: Session = Depends(get_db)):
    """Consume an email-verification token and mark the account verified."""
    token_row = auth_tokens.consume_user_token(db, payload.token, "email_verify")
    if token_row is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification link is invalid or has expired.",
        )

    user = db.query(User).filter(User.id == token_row.user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification link is invalid or has expired.",
        )

    user.email_verified = True
    db.commit()

    return {"message": "Email verified. You can now log in."}


@router.post("/resend-verification")
def resend_verification(
    payload: ResendVerificationRequest, request: Request, db: Session = Depends(get_db)
):
    """Resend the verification email. Same generic response either way, to
    avoid leaking whether an email is registered or already verified."""
    enforce_rate_limit(request, email=payload.email)

    user = db.query(User).filter(User.email == payload.email).first()
    if user is not None and user.is_active and not user.email_verified:
        try:
            _send_verification_email(db, user, request)
        except Exception:
            logger.exception("Failed to resend verification email to %s", user.email)

    return {
        "message": "If an account with that email exists and isn't verified yet, a new verification link has been sent."
    }


@router.get("/api-keys", response_model=list[ApiKeyRead])
def list_api_keys(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List the current user's active API keys (JWT only)."""
    return (
        db.query(ApiKey)
        .filter(ApiKey.user_id == current_user.id, ApiKey.revoked_at.is_(None))
        .order_by(ApiKey.created_at.desc())
        .all()
    )


@router.post(
    "/api-keys", response_model=ApiKeyCreated, status_code=status.HTTP_201_CREATED
)
def create_api_key(
    payload: ApiKeyCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a named API key. The plaintext is returned ONCE - only its sha256
    hash is stored. JWT only, so a key can never mint more keys."""
    active = (
        db.query(ApiKey)
        .filter(ApiKey.user_id == current_user.id, ApiKey.revoked_at.is_(None))
        .count()
    )
    if active >= API_KEY_MAX_PER_USER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You can have at most {API_KEY_MAX_PER_USER} active API keys. Revoke one first.",
        )

    plaintext = generate_api_key()
    record = ApiKey(
        user_id=current_user.id,
        name=payload.name.strip(),
        key_hash=auth_tokens.hash_token(plaintext),
        key_prefix=plaintext[:8],
        last_four=plaintext[-4:],
        scope=payload.scope,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return ApiKeyCreated(key=plaintext, api_key=ApiKeyRead.model_validate(record))


@router.delete("/api-keys/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_api_key(
    key_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Revoke one of the current user's API keys (JWT only)."""
    record = (
        db.query(ApiKey)
        .filter(ApiKey.id == key_id, ApiKey.user_id == current_user.id)
        .first()
    )
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="API key not found"
        )
    if record.revoked_at is None:
        record.revoked_at = datetime.utcnow()
        db.commit()
