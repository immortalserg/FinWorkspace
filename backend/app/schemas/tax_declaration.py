from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

DraftTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class TaxDeclarationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    country: str = Field(pattern=r"^[A-Z]{2}$")
    tax_year: int = Field(strict=True, ge=1900, le=9999)
    form_code: str = Field(min_length=1, max_length=20)
    title: DraftTitle


class TaxDeclarationRename(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: DraftTitle


class TaxDeclarationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    country: str
    tax_year: int
    form_code: str
    pack_version: str
    currency: str
    title: str
    status: Literal["draft"]
    created_at: datetime
    updated_at: datetime


# Minimal identity data for a year-specific draft. Unknown is explicitly null.
# A tax ID, address, filing election and eligibility rules belong to a later
# form-specific step; we do not infer them from the household's composition.
PersonName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
CountryCode = Annotated[str, StringConstraints(pattern=r"^[A-Z]{2}$")]


class TaxHouseholdPerson(BaseModel):
    model_config = ConfigDict(extra="forbid")

    first_name: PersonName | None = None
    last_name: PersonName | None = None
    date_of_birth: date | None = None
    residence_country: CountryCode | None = None


class TaxHouseholdProfile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    taxpayer: TaxHouseholdPerson = Field(default_factory=TaxHouseholdPerson)
    civil_status: Literal["single", "married", "partnered", "separated", "divorced", "widowed"] | None = None
    partner: TaxHouseholdPerson | None = None
    children: list[TaxHouseholdPerson] = Field(default_factory=list, max_length=30)
