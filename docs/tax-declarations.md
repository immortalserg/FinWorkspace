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

The initial migration 036 adds the draft metadata table. The user cannot supply another user's ID, a custom pack version, or a filed status. Unknown jurisdictions, years and forms are rejected, not substituted.

**Not ready for filing:** no taxpayer inputs, calculations, XML/PDF generation, government API access, or tax UI are implemented yet. Do not enter real tax data into the draft title. No tax data is transmitted externally.

Official resources: [ACD XML and form schemas](https://impotsdirects.public.lu/fr/echanges_electroniques/decl_pph.html), [Guichet Form 100](https://guichet.public.lu/en/citoyens/fiscalite/declaration-impot-decompte/activite-professionnelle/declaration-revenus/declaration-impot-electronique.html), [ACD tax rates](https://impotsdirects.public.lu/fr/baremes.html).
