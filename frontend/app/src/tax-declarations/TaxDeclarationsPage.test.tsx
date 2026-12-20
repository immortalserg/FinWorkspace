import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import * as api from './taxApi'
import { TaxDeclarationDetailPage, TaxDeclarationsPage } from './TaxDeclarationsPage'

vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ user: { id: 1 } }) }))

const draft: api.TaxDraft = {
  id: 1, country: 'LU', tax_year: 2025, form_code: '100', pack_version: 'foundation-1',
  title: '2025 family', currency: 'EUR', status: 'draft', created_at: '2026-01-01', updated_at: '2026-01-01',
}
const form: api.TaxFormPack = {
  country: 'LU', tax_year: 2025, form_code: '100', name: 'Modèle 100', currency: 'EUR',
  pack_version: 'foundation-1', standard_deadline: '2026-12-31', source_url: 'https://impotsdirects.public.lu/',
  calculations_available: false, exports_available: false,
}
const empty: api.TaxHousehold = { taxpayer: api.emptyPerson(), partner: null, civil_status: null, children: [] }
function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/tax-declarations" element={<TaxDeclarationsPage />} />
      <Route path="/tax-declarations/:id" element={<TaxDeclarationDetailPage />} />
    </Routes>
  </MemoryRouter></QueryClientProvider>)
}

describe('Tax declarations', () => {
  afterEach(() => vi.restoreAllMocks())

  it('creates a supported declaration and opens its draft editor', async () => {
    vi.spyOn(api, 'listTaxForms').mockResolvedValue([form])
    vi.spyOn(api, 'listTaxDrafts').mockResolvedValue([])
    vi.spyOn(api, 'getTaxDraft').mockResolvedValue(draft)
    vi.spyOn(api, 'getTaxHousehold').mockResolvedValue(empty)
    const create = vi.spyOn(api, 'createTaxDraft').mockResolvedValue(draft)
    renderAt('/tax-declarations')
    await screen.findByRole('option', { name: /LU · 2025/ })
    await userEvent.type(screen.getByLabelText('Draft name'), '2025 family')
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }))
    expect(await screen.findByRole('heading', { name: '2025 family' })).toBeInTheDocument()
    expect(create).toHaveBeenCalledWith({ country: 'LU', tax_year: 2025, form_code: '100', title: '2025 family' })
  })

  it('adds partner and child to one draft and explicitly saves', async () => {
    vi.spyOn(api, 'getTaxDraft').mockResolvedValue(draft)
    vi.spyOn(api, 'getTaxHousehold').mockResolvedValue(empty)
    const save = vi.spyOn(api, 'saveTaxHousehold').mockImplementation(async (_id, profile) => profile)
    renderAt('/tax-declarations/1')
    await userEvent.click(await screen.findByRole('button', { name: 'Add spouse / partner' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add child' }))
    await userEvent.type(within(screen.getByRole('group', { name: 'Child 1' })).getByLabelText('First name'), 'Test child')
    await userEvent.selectOptions(screen.getByLabelText('Civil status'), 'married')
    expect(save).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith(1, {
      taxpayer: api.emptyPerson(), civil_status: 'married', partner: api.emptyPerson(),
      children: [{ ...api.emptyPerson(), first_name: 'Test child' }],
    }))
    expect(await screen.findByText('Saved')).toBeInTheDocument()
  })
})
