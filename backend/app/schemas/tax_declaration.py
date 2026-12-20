from datetime import datetime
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
