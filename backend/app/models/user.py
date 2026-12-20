from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, String
from sqlalchemy.orm import relationship

from app.database import Base


class User(Base):
    """User model for authentication and user data."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255))
    currency_display_mode = Column(String(12), nullable=False, default="both")
    currency_base = Column(String(3), nullable=False, default="EUR")
    currency_rate_provider = Column(String(24), nullable=False, default="exchange-rate-api")
    currency_refresh_minutes = Column(Integer, nullable=False, default=60)
    currency_show_rate_date = Column(Boolean, nullable=False, default=True)
    dashboard_show_accounts = Column(Boolean, nullable=False, default=True)
    dashboard_show_spending = Column(Boolean, nullable=False, default=True)
    dashboard_show_income = Column(Boolean, nullable=False, default=True)
    dashboard_show_recent = Column(Boolean, nullable=False, default=True)
    transactions_page_size = Column(Integer, nullable=False, default=20)
    interface_language = Column(String(2), nullable=True)
    interface_theme = Column(String(6), nullable=True)
    is_active = Column(Boolean, default=True)
    is_admin = Column(Boolean, default=False, nullable=False)
    email_verified = Column(Boolean, default=False, nullable=False)
    sessions_valid_from = Column(DateTime, default=datetime.utcnow, nullable=False)
    # Deprecated: plaintext key superseded by the `api_keys` table (migration 024).
    api_key = Column(String(255), unique=True, index=True, nullable=True)
    last_login_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    accounts = relationship(
        "Account", back_populates="user", cascade="all, delete-orphan"
    )
    categories = relationship(
        "Category", back_populates="user", cascade="all, delete-orphan"
    )
    transactions = relationship(
        "Transaction", back_populates="user", cascade="all, delete-orphan"
    )
    budgets = relationship(
        "Budget", back_populates="user", cascade="all, delete-orphan"
    )
    import_batches = relationship(
        "ImportBatch", back_populates="user", cascade="all, delete-orphan"
    )
    saved_reports = relationship(
        "SavedReport", back_populates="user", cascade="all, delete-orphan"
    )
    goals = relationship(
        "FinancialGoal", back_populates="user", cascade="all, delete-orphan"
    )
    debts = relationship("Debt", back_populates="user", cascade="all, delete-orphan")
    notification_settings = relationship(
        "NotificationSettings", uselist=False, cascade="all, delete-orphan"
    )
    notification_rules = relationship("NotificationRule", cascade="all, delete-orphan")
    push_subscriptions = relationship("PushSubscription", cascade="all, delete-orphan")
    api_keys = relationship("ApiKey", cascade="all, delete-orphan")

    tax_declarations = relationship(
        "TaxDeclaration", back_populates="user", cascade="all, delete-orphan"
    )
