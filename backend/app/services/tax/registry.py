"""Versioned catalogue of declaration packs; not a tax calculator.

A registered form means users can start a draft, not that every field, tax rule,
or government export has been implemented. Never silently fall back to another
country, year, or form.
"""
from datetime import date
from types import MappingProxyType

from pydantic import BaseModel, ConfigDict


class TaxFormPack(BaseModel):
    model_config = ConfigDict(frozen=True)

    country: str
    tax_year: int
    form_code: str
    name: str
    currency: str
    pack_version: str
    standard_deadline: date
    source_url: str
    official_pdf_url: str
    official_xsd_url: str
    calculations_available: bool = False
    exports_available: bool = False


_LU_2025_100 = TaxFormPack(
    country="LU",
    tax_year=2025,
    form_code="100",
    name="Modèle 100",
    currency="EUR",
    pack_version="foundation-1",
    standard_deadline=date(2026, 12, 31),
    source_url="https://impotsdirects.public.lu/fr/echanges_electroniques/decl_pph.html",
    official_pdf_url="https://impotsdirects.public.lu/dam-assets/fr/formulaires/pers_physiques/2025/100f-2025.pdf",
    official_xsd_url="https://impotsdirects.public.lu/dam-assets/fr/echanges-electroniques/decl_pph/acd-pp-2025-modele-100-xsd-import.zip",
)

PACKS = MappingProxyType({
    (p.country, p.tax_year, p.form_code): p for p in (_LU_2025_100,)
})


def find_pack(country: str, tax_year: int, form_code: str) -> TaxFormPack | None:
    return PACKS.get((country, tax_year, form_code))
