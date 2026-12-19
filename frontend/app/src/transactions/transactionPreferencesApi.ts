import { apiFetch } from '../lib/apiClient'

export const transactionPageSizes = [10, 20, 30, 50, 100] as const
export type TransactionPageSize = (typeof transactionPageSizes)[number]
export const defaultTransactionPageSize: TransactionPageSize = 20

export interface TransactionPreferences {
  page_size: TransactionPageSize
}

export const transactionPreferencesKey = (userId?: number) => ['transaction-preferences', userId] as const

export function getTransactionPreferences(): Promise<TransactionPreferences> {
  return apiFetch<TransactionPreferences>('/auth/me/transaction-preferences')
}

export function updateTransactionPreferences(value: TransactionPreferences): Promise<TransactionPreferences> {
  return apiFetch<TransactionPreferences>('/auth/me/transaction-preferences', {
    method: 'PUT',
    body: JSON.stringify(value),
  })
}
