import { apiFetch } from '../lib/apiClient'

export interface TaxFormPack {
  country: string
  tax_year: number
  form_code: string
  name: string
  currency: string
  pack_version: string
  standard_deadline: string
  source_url: string
  calculations_available: boolean
  exports_available: boolean
}

export interface TaxDraft {
  id: number
  country: string
  tax_year: number
  form_code: string
  pack_version: string
  currency: string
  title: string
  status: 'draft'
  created_at: string
  updated_at: string
}

export interface TaxPerson {
  first_name: string | null
  last_name: string | null
  date_of_birth: string | null
  residence_country: string | null
}

export type CivilStatus = 'single' | 'married' | 'partnered' | 'separated' | 'divorced' | 'widowed'
export const civilStatuses: CivilStatus[] = ['single', 'married', 'partnered', 'separated', 'divorced', 'widowed']

export interface TaxHousehold {
  taxpayer: TaxPerson
  civil_status: CivilStatus | null
  partner: TaxPerson | null
  children: TaxPerson[]
}

export function emptyPerson(): TaxPerson {
  return { first_name: null, last_name: null, date_of_birth: null, residence_country: null }
}

const root = '/tax-declarations'
const json = (method: string, value: unknown): RequestInit => ({
  method, body: JSON.stringify(value), cache: 'no-store',
})

export const listTaxForms = () => apiFetch<TaxFormPack[]>(root + '/forms', { cache: 'no-store' })
export const listTaxDrafts = () => apiFetch<TaxDraft[]>(root, { cache: 'no-store' })
export const getTaxDraft = (id: number) => apiFetch<TaxDraft>(root + '/' + id, { cache: 'no-store' })
export const createTaxDraft = (input: Pick<TaxDraft, 'country' | 'tax_year' | 'form_code' | 'title'>) =>
  apiFetch<TaxDraft>(root, json('POST', input))
export const renameTaxDraft = (id: number, title: string) => apiFetch<TaxDraft>(root + '/' + id, json('PATCH', { title }))
export const deleteTaxDraft = (id: number) => apiFetch<void>(root + '/' + id, { method: 'DELETE', cache: 'no-store' })
export const getTaxHousehold = (id: number) => apiFetch<TaxHousehold>(root + '/' + id + '/household', { cache: 'no-store' })
export const saveTaxHousehold = (id: number, profile: TaxHousehold) =>
  apiFetch<TaxHousehold>(root + '/' + id + '/household', json('PUT', profile))
