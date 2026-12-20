# Tax declarations (development)

The tax module is planned in [roadmap issue #8](https://github.com/immortalserg/FinWorkspace/issues/8).
The initial backend work tracks [issue #9](https://github.com/immortalserg/FinWorkspace/issues/9).

## Initial foundation

The catalogue currently contains one draft-only pack: Luxembourg (LU), tax year 2025, Modèle 100, EUR, `foundation-1`. Its standard deadline and official source links are metadata, not an eligibility determination. The pack version freezes the draft's schema identity; later rule implementations must explicitly migrate or retain prior versions.

Authenticated endpoints under `/api/tax-declarations`:

- `GET /forms` — list the catalogue and implemented capability flags.
- `GET /api/tax-declarations` — list the current user's drafts.
- `POST /api/tax-declarations` — create a draft with `country`, `tax_year`, `form_code`, and `title`.
- `GET /{id}`, `PATCH /{id}` (title only), `DELETE /{id}` — owner-scoped draft operations.
- `GET /{id}/household`, `PUT /{id}/household` — read/replace a separate household snapshot (taxpayer, spouse/partner, children, civil status, dates of birth, residence). Unknown values remain null; dates after the tax year are rejected.

The initial migration 036 adds the draft metadata table. The user cannot supply another user's ID, a custom pack version, or a filed status. Unknown jurisdictions, years and forms are rejected, not substituted.

Migration 037 adds the nullable household snapshot; existing drafts are unchanged. The UI is under **Tax declarations** in the sidebar and the mobile More menu. Open a draft to edit its household; changes require an explicit save. The profile belongs to that draft and year, not to the current account profile, and is omitted from draft lists. The country field uses a two-letter code; this is not yet a residency or eligibility check.

Tax household responses have `Cache-Control: no-store`, tax validation logs omit submitted values, and database SQL parameter logging is disabled. Information is stored in the application's own database; protect the database and backups as sensitive. Do not enter real tax data into the draft title.

**Not ready for filing:** calculations, full tax form fields (including taxpayer IDs), eligibility checks, XML/PDF generation and government API access are not implemented yet. No tax data is transmitted externally.

Official resources: [ACD XML and form schemas](https://impotsdirects.public.lu/fr/echanges_electroniques/decl_pph.html), [Guichet Form 100](https://guichet.public.lu/en/citoyens/fiscalite/declaration-impot-decompte/activite-professionnelle/declaration-revenus/declaration-impot-electronique.html), [ACD tax rates](https://impotsdirects.public.lu/fr/baremes.html).
