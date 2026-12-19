import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { formatCurrency } from '../lib/format'
import * as accountsApi from '../accounts/accountsApi'
import * as categoriesApi from '../categories/categoriesApi'
import * as transactionsApi from './transactionsApi'
import { TransactionsPage } from './TransactionsPage'
import * as preferencesApi from './transactionPreferencesApi'

vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ user: { id: 1 } }) }))

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <TransactionsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const sampleTransaction: transactionsApi.Transaction = {
  id: 1,
  user_id: 1,
  account_id: 1,
  destination_account_id: null,
  category_id: 2,
  amount: 42.5,
  type: 'expense',
  description: 'Groceries run',
  date: '2026-07-01T12:00:00',
  notes: null,
  is_imported: false,
  is_pending: false,
  is_bank_synced: false,
  import_batch_id: null,
  source_file: null,
  created_at: '',
  updated_at: '',
  account_name: 'Checking',
  category_name: 'Groceries',
  reimbursed_amount: 0,
  effective_amount: 42.5,
  reimbursements: [],
}

describe('TransactionsPage', () => {
  beforeEach(() => {
    vi.spyOn(preferencesApi, 'getTransactionPreferences').mockResolvedValue({ page_size: 20 })
  })
  afterEach(() => vi.restoreAllMocks())

  it('lists transactions with description and account name', async () => {
    vi.spyOn(accountsApi, 'listAccounts').mockResolvedValue([
      {
        id: 1,
        user_id: 1,
        name: 'Checking',
        type: 'checking',
        currency: 'EUR',
        balance: 100,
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
    vi.spyOn(categoriesApi, 'listCategories').mockResolvedValue([
      {
        id: 2,
        user_id: 1,
        name: 'Groceries',
        type: 'expense',
        color: '#000',
        icon: null,
        parent_id: null,
        is_system: false,
        created_at: '',
      },
    ])
    vi.spyOn(transactionsApi, 'listTransactions').mockResolvedValue({
      items: [sampleTransaction],
      total: 1,
      page: 1,
      per_page: 50,
    })

    renderPage()

    expect(await screen.findByText('Groceries run')).toBeInTheDocument()
    const table = within(screen.getByRole('table'))
    expect(table.getByText('Checking')).toBeInTheDocument()
    expect(table.getByText(`−${formatCurrency(42.5)}`)).toBeInTheDocument()
  })

  it('uses a compact category header on mobile without losing its label or sorting', async () => {
    vi.spyOn(accountsApi, 'listAccounts').mockResolvedValue([])
    vi.spyOn(categoriesApi, 'listCategories').mockResolvedValue([])
    vi.spyOn(transactionsApi, 'listTransactions').mockResolvedValue({
      items: [
        sampleTransaction,
        { ...sampleTransaction, id: 2, description: 'Bus ride', category_name: 'Transport' },
        { ...sampleTransaction, id: 3, description: 'Transfer', type: 'transfer', category_name: null },
      ],
      total: 3,
      page: 1,
      per_page: 20,
    })
    renderPage()

    await screen.findByText('Groceries run')
    const table = within(screen.getByRole('table'))
    const header = table.getByRole('columnheader', { name: 'Category' })
    const button = within(header).getByRole('button', { name: 'Category' })
    expect(header).toHaveClass('max-sm:w-10')
    expect(button).toHaveClass('max-sm:w-8')
    expect(within(button).getByText('Category')).toHaveClass('sr-only', 'sm:not-sr-only')
    expect(Array.from(button.querySelectorAll('svg')).some(icon => icon.classList.contains('sm:hidden'))).toBe(true)
    expect(button).toHaveAttribute('title', 'Category')
    const transfer = table.getByTitle('Between accounts')
    expect(within(transfer).getByText('Between accounts')).toHaveClass('sr-only', 'sm:not-sr-only')

    fireEvent.click(button)
    const descriptions = table.getAllByRole('row').map(row => row.textContent ?? '')
    expect(descriptions.findIndex(row => row.includes('Groceries run')))
      .toBeLessThan(descriptions.findIndex(row => row.includes('Bus ride')))
    fireEvent.click(button)
    const reversed = table.getAllByRole('row').map(row => row.textContent ?? '')
    expect(reversed.findIndex(row => row.includes('Bus ride')))
      .toBeLessThan(reversed.findIndex(row => row.includes('Groceries run')))
  })

  it('summarises what is on the current page', async () => {
    vi.spyOn(accountsApi, 'listAccounts').mockResolvedValue([])
    vi.spyOn(categoriesApi, 'listCategories').mockResolvedValue([])
    vi.spyOn(transactionsApi, 'listTransactions').mockResolvedValue({
      items: [
        sampleTransaction,
        { ...sampleTransaction, id: 2, type: 'income', amount: 100, effective_amount: 100, description: 'Salary' },
      ],
      total: 2,
      page: 1,
      per_page: 50,
    })

    renderPage()

    expect(await screen.findByText('On this page')).toBeInTheDocument()
    // 100 in, 42.50 out — the net figure only appears in the summary strip.
    expect(screen.getByText(`+${formatCurrency(57.5)}`)).toBeInTheDocument()
  })

  function mockOneExpense() {
    vi.spyOn(accountsApi, 'listAccounts').mockResolvedValue([])
    vi.spyOn(categoriesApi, 'listCategories').mockResolvedValue([])
    vi.spyOn(transactionsApi, 'getReimbursementCandidates').mockResolvedValue([])
    vi.spyOn(transactionsApi, 'listTransactions').mockResolvedValue({
      items: [sampleTransaction],
      total: 1,
      page: 1,
      per_page: 50,
    })
  }

  it('offers the row actions on right-click, without also opening the details', async () => {
    mockOneExpense()
    renderPage()

    fireEvent.contextMenu(await screen.findByText('Groceries run'))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Link repayment…' }))

    expect(screen.getByRole('heading', { name: 'Link repayments' })).toBeInTheDocument()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
  })

  it('links a repayment from the details dialog of an unlinked transaction', async () => {
    mockOneExpense()
    renderPage()

    await userEvent.click(await screen.findByText('Groceries run'))
    await userEvent.click(await screen.findByRole('button', { name: 'Link a repayment' }))

    expect(await screen.findByRole('heading', { name: 'Link repayments' })).toBeInTheDocument()
  })

  it('opens with the saved page size, offers 100 rows, and uses the saved default on a new visit', async () => {
    vi.mocked(preferencesApi.getTransactionPreferences).mockResolvedValue({ page_size: 50 })
    vi.spyOn(accountsApi, 'listAccounts').mockResolvedValue([])
    vi.spyOn(categoriesApi, 'listCategories').mockResolvedValue([])
    const list = vi.spyOn(transactionsApi, 'listTransactions').mockImplementation(async filters => ({
      items: [sampleTransaction], total: 250, page: filters?.page ?? 1, per_page: filters?.per_page ?? 20,
    }))
    const page = renderPage()
    const user = userEvent.setup()
    const picker = await screen.findByRole('combobox', { name: 'Rows per page' })
    expect(picker).toHaveTextContent('50')
    expect(list.mock.calls[0][0]).toMatchObject({ per_page: 50, page: 1 })
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ per_page: 50, page: 2 })))
    await user.click(await screen.findByRole('combobox', { name: 'Rows per page' }))
    await user.click(await screen.findByRole('option', { name: '100' }))
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ per_page: 100, page: 1 })))
    expect(await screen.findByRole('combobox', { name: 'Rows per page' })).toHaveTextContent('100')
    page.unmount()
    renderPage()
    expect(await screen.findByRole('combobox', { name: 'Rows per page' })).toHaveTextContent('50')
  })

  it('opens the add-transaction dialog', async () => {
    vi.spyOn(accountsApi, 'listAccounts').mockResolvedValue([])
    vi.spyOn(categoriesApi, 'listCategories').mockResolvedValue([])
    vi.spyOn(transactionsApi, 'listTransactions').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      per_page: 50,
    })

    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /add transaction/i }))
    expect(screen.getByRole('heading', { name: /add transaction/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/^description$/i)).toBeInTheDocument()
  })
})
