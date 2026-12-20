"""Authenticated endpoints for tax form discovery and draft metadata."""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import TaxDeclaration, User
from app.schemas.tax_declaration import (
    TaxDeclarationCreate,
    TaxDeclarationRename,
    TaxDeclarationResponse,
    TaxHouseholdProfile,
)
from app.services.tax.registry import PACKS, TaxFormPack, find_pack
from app.utils.security import get_current_user_authenticated as get_current_user

def _private_response(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"


router = APIRouter(
    prefix="/tax-declarations",
    tags=["Tax declarations"],
    dependencies=[Depends(_private_response)],
)


def _owned_draft(db: Session, declaration_id: int, user_id: int) -> TaxDeclaration:
    draft = db.query(TaxDeclaration).filter(
        TaxDeclaration.id == declaration_id, TaxDeclaration.user_id == user_id
    ).first()
    if draft is None:
        raise HTTPException(status_code=404, detail="Tax declaration not found")
    return draft


@router.get("/forms", response_model=list[TaxFormPack])
def list_forms(current_user: User = Depends(get_current_user)):
    return list(PACKS.values())


@router.get("", response_model=list[TaxDeclarationResponse])
def list_drafts(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(TaxDeclaration).filter(
        TaxDeclaration.user_id == current_user.id
    ).order_by(TaxDeclaration.updated_at.desc(), TaxDeclaration.id.desc()).all()


@router.post("", response_model=TaxDeclarationResponse, status_code=status.HTTP_201_CREATED)
def create_draft(body: TaxDeclarationCreate, current_user: User = Depends(get_current_user),
                 db: Session = Depends(get_db)):
    pack = find_pack(body.country, body.tax_year, body.form_code)
    if pack is None:
        raise HTTPException(status_code=422, detail="Tax form or year is not supported")
    draft = TaxDeclaration(
        user_id=current_user.id,
        country=pack.country,
        tax_year=pack.tax_year,
        form_code=pack.form_code,
        pack_version=pack.pack_version,
        currency=pack.currency,
        title=body.title,
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)
    return draft


@router.get("/{declaration_id}", response_model=TaxDeclarationResponse)
def read_draft(declaration_id: int, current_user: User = Depends(get_current_user),
               db: Session = Depends(get_db)):
    return _owned_draft(db, declaration_id, current_user.id)


@router.patch("/{declaration_id}", response_model=TaxDeclarationResponse)
def rename_draft(declaration_id: int, body: TaxDeclarationRename,
                 current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    draft = _owned_draft(db, declaration_id, current_user.id)
    draft.title = body.title
    db.commit()
    db.refresh(draft)
    return draft


@router.delete("/{declaration_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_draft(declaration_id: int, current_user: User = Depends(get_current_user),
                 db: Session = Depends(get_db)):
    draft = _owned_draft(db, declaration_id, current_user.id)
    db.delete(draft)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{declaration_id}/household", response_model=TaxHouseholdProfile)
def read_household(declaration_id: int,
                   current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    draft = _owned_draft(db, declaration_id, current_user.id)
    return TaxHouseholdProfile.model_validate(draft.household_profile or {})


@router.put("/{declaration_id}/household", response_model=TaxHouseholdProfile)
def save_household(declaration_id: int, body: TaxHouseholdProfile,
                   current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    draft = _owned_draft(db, declaration_id, current_user.id)
    people = [body.taxpayer, *body.children]
    if body.partner is not None:
        people.append(body.partner)
    if any(p.date_of_birth and p.date_of_birth > date(draft.tax_year, 12, 31) for p in people):
        raise HTTPException(status_code=422, detail="A date of birth is after the declaration tax year")

    # Whole document replacement makes clearing partner/children explicit.
    # Do not log request content or infer filing status from these fields.
    draft.household_profile = body.model_dump(mode="json")
    db.commit()
    return body
