import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as dashboardApi from '../dashboard/dashboardPreferencesApi'
import * as currencyApi from '../dashboard/currencyPreferencesApi'
import { UserSettingsPage } from './UserSettingsPage'
import * as transactionApi from '../transactions/transactionPreferencesApi'

vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ user: { id: 1 } }) }))
vi.mock('../components/LanguageToggle', () => ({ LanguageToggle: () => null }))
vi.mock('../components/ThemeToggle', () => ({ ThemeToggle: () => null }))
vi.mock('../dashboard/exchangeRates', () => ({
  exchangeRateOptions: () => ({
    queryKey: ['fx', 'test'],
    queryFn: async () => ({ rates: { EUR: 1 }, time_last_update_utc: '' }),
  }),
}))

describe('User settings', () => {
  beforeEach(() => {
    vi.spyOn(transactionApi, 'getTransactionPreferences').mockResolvedValue({ page_size: 20 })
  })
  afterEach(() => vi.restoreAllMocks())

  it('saves the four independent switches and updates the dashboard cache', async () => {
    let persisted = { ...dashboardApi.defaultDashboardPreferences }
    vi.spyOn(dashboardApi, 'getDashboardPreferences').mockImplementation(async () => persisted)
    const update = vi.spyOn(dashboardApi, 'updateDashboardPreferences').mockImplementation(async value => {
      persisted = { ...persisted, ...value }
      return persisted
    })
    vi.spyOn(currencyApi, 'getCurrencyPreferences').mockResolvedValue({ mode: 'both', base: 'EUR' })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const user = userEvent.setup()
    render(<QueryClientProvider client={client}><UserSettingsPage /></QueryClientProvider>)

    for (const [key, title] of [
      ['accounts', 'Accounts'], ['spending', 'Spending by category'],
      ['income', 'Income by category'], ['recent', 'Recent activity'],
    ] as const) {
      const toggle = await screen.findByRole('switch', { name: title })
      expect(toggle).toBeChecked()
      await user.click(toggle)
      await waitFor(() => expect(toggle).not.toBeChecked())
      expect(update).toHaveBeenLastCalledWith({ [key]: false }, expect.anything())
    }
    expect(client.getQueryData(dashboardApi.dashboardPreferencesKey(1))).toEqual({
      accounts: false, spending: false, income: false, recent: false,
    })
    const income = screen.getByRole('switch', { name: 'Income by category' })
    await user.click(income)
    await waitFor(() => expect(income).toBeChecked())
    expect(client.getQueryData(dashboardApi.dashboardPreferencesKey(1))).toEqual({
      accounts: false, spending: false, income: true, recent: false,
    })
  })

  it('saves the default transaction page size and updates the per-user cache', async () => {
    vi.spyOn(dashboardApi, 'getDashboardPreferences').mockResolvedValue(dashboardApi.defaultDashboardPreferences)
    vi.spyOn(currencyApi, 'getCurrencyPreferences').mockResolvedValue({ mode: 'both', base: 'EUR' })
    const update = vi.spyOn(transactionApi, 'updateTransactionPreferences').mockImplementation(async value => value)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><UserSettingsPage /></QueryClientProvider>)
    const select = await screen.findByLabelText('Default transactions per page')
    expect(select).toHaveValue('20')
    await userEvent.setup().selectOptions(select, '100')
    await waitFor(() => expect(select).toHaveValue('100'))
    expect(update).toHaveBeenCalledWith({ page_size: 100 }, expect.anything())
    expect(client.getQueryData(transactionApi.transactionPreferencesKey(1))).toEqual({ page_size: 100 })
  })

})
