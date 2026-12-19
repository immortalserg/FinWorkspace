import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import { formatCurrency } from '../lib/format'
import * as accountsApi from '../accounts/accountsApi'
import * as budgetsApi from '../budgets/budgetsApi'
import * as goalsApi from '../goals/goalsApi'
import * as transactionsApi from '../transactions/transactionsApi'
import * as debtsApi from '../debts/debtsApi'
import * as recurringApi from '../recurring/recurringApi'
import * as reportsApi from './reportsApi'
import { BalanceVisibilityProvider } from '../ui/BalanceVisibilityContext'
import { DashboardPage } from './DashboardPage'
import * as preferencesApi from './dashboardPreferencesApi'
import * as currencyApi from './currencyPreferencesApi'

vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ user: { id: 1 } }) }))
vi.mock('./exchangeRates', () => ({
  exchangeRateOptions: () => ({
    queryKey: ['fx', 'test'],
    queryFn: async () => ({ rates: { EUR: 1, USD: 2 }, time_last_update_utc: '' }),
  }),
}))

vi.mock('echarts-for-react', () => ({
  default: ({ option }: { option: { series: { data: { value: number }[] }[] } }) => (
    <div data-testid="spending-chart-mock">{option.series[0].data.map(item => item.value).join(',')}</div>
  ),
}))

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const result = render(
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <BalanceVisibilityProvider>
          <DashboardPage />
        </BalanceVisibilityProvider>
      </BrowserRouter>
    </QueryClientProvider>,
  )
  return { ...result, queryClient }
}

describe('DashboardPage', () => {
  afterEach(() => vi.restoreAllMocks())

  it('shows total balance, chart, and budgets', async () => {
    vi.spyOn(accountsApi, 'listAccounts').mockResolvedValue([
      {
        id: 1,
        user_id: 1,
        name: 'Checking',
        type: 'checking',
        currency: 'EUR',
        balance: 1000,
        description: null,
        icon: null,
        is_active: true,
        is_linked: false,
        bank_connection_id: null,
        last_synced_at: null,
        sync_status: null,
        provider: null,
        created_at: '',
        updated_at: '',
      },
      {
        id: 2,
        user_id: 1,
        name: 'Savings',
        type: 'savings',
        currency: 'EUR',
        balance: 500,
        description: null,
        icon: null,
        is_active: true,
        is_linked: false,
        bank_connection_id: null,
        last_synced_at: null,
        sync_status: null,
        provider: null,
        created_at: '',
        updated_at: '',
      },
    ])

    vi.spyOn(budgetsApi, 'listBudgets').mockResolvedValue([
      {
        id: 1,
        user_id: 1,
        name: 'Food',
        amount: 300,
        currency: 'EUR',
        period: 'monthly',
        start_date: null,
        end_date: null,
        category_ids: [],
        is_active: true,
        created_at: '',
        spent: 90,
        remaining: 210,
        percentage: 30,
        period_start: null,
        period_end: null,
      },
    ])

    vi.spyOn(goalsApi, 'listGoals').mockResolvedValue([])

    vi.spyOn(transactionsApi, 'listTransactions').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      per_page: 100,
    })

    vi.spyOn(reportsApi, 'getCashflowReport').mockResolvedValue({
      labels: ['2026-10'],
      income: [2000],
      expenses: [750],
    })

    vi.spyOn(debtsApi, 'listUpcomingDebtPayments').mockResolvedValue([])

    vi.spyOn(recurringApi, 'listUpcomingRecurringPayments').mockResolvedValue([])

    vi.spyOn(preferencesApi, 'getDashboardPreferences').mockResolvedValue(preferencesApi.defaultDashboardPreferences)
    vi.spyOn(currencyApi, 'getCurrencyPreferences').mockResolvedValue({ mode: 'both', base: 'EUR' })
    vi.spyOn(reportsApi, 'getSpendingByCurrency').mockResolvedValue({
      categories: { '1': 'Groceries', '2': 'Transport' },
      currencies: { EUR: { '1': 120, '2': 80 } },
    })
    vi.spyOn(reportsApi, 'getIncomeByCurrency').mockResolvedValue({
      categories: { '3': 'Salary', '4': 'Freelance' },
      currencies: { EUR: { '3': 1000, '4': 500 }, USD: { '3': 200 } },
    })

    const { queryClient } = renderPage()

    // Wait for the balance to appear
    expect(await screen.findByText(formatCurrency(1500))).toBeInTheDocument()

    // Month totals come from the cashflow aggregate, not a paginated list
    expect(await screen.findByText(formatCurrency(2000))).toBeInTheDocument()
    expect(screen.getByText(formatCurrency(750))).toBeInTheDocument()

    // Check that at least one chart is rendered (could be multiple)
    const income = await screen.findByRole('heading', { name: 'Income by category' })
    expect(await within(income.closest('section')!).findByTestId('spending-chart-mock')).toHaveTextContent('1100,500')
    const spending = screen.getByRole('heading', { name: 'Spending by category' })
    expect(await within(spending.closest('section')!).findByTestId('spending-chart-mock')).toHaveTextContent('120,80')

    // Check for budget display
    expect(screen.getByText('Food')).toBeInTheDocument()
    expect(
      screen.getByText(`${formatCurrency(90)} / ${formatCurrency(300)}`),
    ).toBeInTheDocument()

    // Per-user cached visibility changes reflow the board without hiding the headline or budgets.
    for (const [key, title] of [
      ['accounts', 'Accounts'], ['spending', 'Spending by category'],
      ['income', 'Income by category'], ['recent', 'Recent activity'],
    ] as const) {
      queryClient.setQueryData(preferencesApi.dashboardPreferencesKey(1), {
        ...preferencesApi.defaultDashboardPreferences, [key]: false,
      })
      await waitFor(() => expect(screen.queryByRole('heading', { name: title })).not.toBeInTheDocument())
      expect(screen.getByRole('heading', { name: 'Budgets' })).toBeInTheDocument()
      expect(screen.getByText(formatCurrency(1500))).toBeInTheDocument()
    }
    queryClient.setQueryData(preferencesApi.dashboardPreferencesKey(1), {
      accounts: false, spending: false, income: false, recent: false,
    })
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Income by category' })).not.toBeInTheDocument())
    expect(screen.queryByRole('heading', { name: 'Accounts' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Spending by category' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Recent activity' })).not.toBeInTheDocument()

    // Re-enable income and exercise the independent currency selector.
    queryClient.setQueryData(['currency-preferences'], { mode: 'separate', base: 'EUR' })
    queryClient.setQueryData(preferencesApi.dashboardPreferencesKey(1), {
      accounts: false, spending: false, income: true, recent: false,
    })
    const selector = await screen.findByRole('combobox', { name: 'Chart currency' })
    await userEvent.setup().selectOptions(selector, 'USD')
    const incomeSection = screen.getByRole('heading', { name: 'Income by category' }).closest('section')!
    expect(await within(incomeSection).findByTestId('spending-chart-mock')).toHaveTextContent('200')
    expect(incomeSection).toHaveTextContent(formatCurrency(200, 'USD'))
  })
})
