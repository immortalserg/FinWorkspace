import type { ColumnDef } from '@tanstack/react-table'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowDownLeft01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  Exchange01Icon,
  MoreVerticalIcon,
  Tag01Icon,
} from '@hugeicons/core-free-icons'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header'
import { Amount, CategoryChip, flowOfType, flowSurface } from '../ui/money'
import { cn } from '@/lib/utils'
import { formatCurrency } from '../lib/format'
import type { Transaction } from './transactionsApi'
import { CategoryIcon } from '../categories/categoryIcons'
import { TransactionMenuItems, type TransactionRowHandlers } from './TransactionMenuItems'

type Translate = (key: string, options?: Record<string, unknown>) => string

const FLOW_ICON = {
  in: ArrowDownLeft01Icon,
  out: ArrowUpRight01Icon,
  move: Exchange01Icon,
} as const

function splitDate(iso: string, language: string) {
  const locale = language === 'lu' ? 'lb-LU' : language
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return { day: iso, weekday: '' }
  return {
    day: new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short' }).format(date),
    weekday: new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date),
  }
}

export function createColumns(
  handlers: TransactionRowHandlers,
  t: Translate,
  language = 'en',
  showAllCategories = false,
  categoryColors: Record<number, string | null> = {},
  categoryIcons: Record<number, string | null> = {},
): ColumnDef<Transaction>[] {
  const FLOW_LABEL = {
    in: t('columns.flowLabel.in'),
    out: t('columns.flowLabel.out'),
    move: t('columns.flowLabel.move'),
  } as const

  return [
    {
      accessorKey: 'date',
      header: ({ column }) => <DataTableColumnHeader column={column} title={t('columns.date')} />,
      cell: ({ row }) => {
        const { day, weekday } = splitDate(row.original.date, language)
        return (
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-medium tabular-nums">{day}</span>
            <span className="text-[0.7rem] text-muted-foreground">{weekday}</span>
          </div>
        )
      },
      enableSorting: true,
      meta: {
        cellClassName: 'hidden sm:table-cell w-24 ps-4',
        headerClassName: 'hidden sm:table-cell',
      },
    },
    {
      accessorKey: 'description',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('columns.description')} />
      ),
      cell: ({ row }) => {
        const {
          description,
          notes,
          type,
          is_pending,
          debt_name,
          recurring_expense_name,
        } = row.original
        const flow = flowOfType(type)
        return (
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <span
              title={FLOW_LABEL[flow]}
              aria-label={FLOW_LABEL[flow]}
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-md border sm:size-7',
                flowSurface[flow],
              )}
            >
              <HugeiconsIcon icon={FLOW_ICON[flow]} strokeWidth={2} className="size-3 sm:size-3.5" />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-sm font-medium">{description}</span>
                {/* Pending entries are replaced wholesale on every sync — flag
                    them so a figure that later changes is not a surprise. */}
                {is_pending && (
                  <span
                    title={t('columns.pendingHint')}
                    className="shrink-0 rounded-full bg-warning/20 px-1.5 py-0.5 text-[0.6rem] font-medium uppercase tracking-wide text-warning"
                  >
                    {t('columns.pending')}
                  </span>
                )}
              </div>
              {(notes || debt_name || recurring_expense_name) && (
                <span className="truncate text-xs text-muted-foreground">
                  {[
                    debt_name && t('columns.debtPrefix', { name: debt_name }),
                    recurring_expense_name &&
                      t('columns.recurringPrefix', { name: recurring_expense_name }),
                    notes,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              )}
            </div>
          </div>
        )
      },
      meta: { cellClassName: 'max-w-[9.5rem] sm:max-w-[22rem]' },
    },
    {
      accessorKey: 'category_name',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('columns.category')} compactIcon={Tag01Icon} className="max-sm:justify-center" />
      ),
      cell: ({ row }) => {
        const { category_name, category_color, category_id, type } = row.original
        const allocations = row.original.allocations ?? []
        if (type === 'transfer') {
          return (
            <span className="flex items-center text-xs text-muted-foreground max-sm:justify-center" title={t('columns.betweenAccounts')}>
              <HugeiconsIcon icon={Exchange01Icon} strokeWidth={2} className="size-4 sm:hidden" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">{t('columns.betweenAccounts')}</span>
            </span>
          )
        }
        const categoryEntries = [
          { id: category_id, name: category_name, color: category_color },
          ...(showAllCategories ? allocations.map(a => ({
            id: a.category_id,
            name: a.category_name ?? `#${a.category_id}`,
            color: categoryColors[a.category_id],
          })) : []),
        ]
        return (
          <div className="flex flex-wrap items-center gap-1.5 max-sm:justify-center">
            {categoryEntries.map((entry, index) => (
              <span key={entry.id ?? `primary-${index}`} title={entry.name ?? undefined} className="inline-flex items-center">
                <CategoryIcon
                  icon={entry.id == null ? null : categoryIcons[entry.id]}
                  color={entry.color || '#64748b'}
                  className="size-7 sm:size-6"
                  size={15}
                />
                <span className="sr-only sm:not-sr-only sm:ms-1.5">
                  <CategoryChip name={entry.name} color={entry.color} />
                </span>
              </span>
            ))}
          </div>
        )
      },
      meta: {
        cellClassName: 'max-w-[5rem] max-sm:w-10 max-sm:px-1 sm:min-w-[6rem] sm:max-w-[18rem]',
        headerClassName: 'max-sm:w-10 max-sm:px-1',
      },
    },
    {
      id: 'imported',
      accessorFn: (transaction) => transaction.is_imported,
      header: ({ column }) => <DataTableColumnHeader column={column} title={t('columns.imported')} />,
      cell: ({ row }) => <span className="text-xs text-muted-foreground">{row.original.is_imported ? t('columns.imported') : '—'}</span>,
      meta: { cellClassName: 'hidden sm:table-cell', headerClassName: 'hidden sm:table-cell' },
    },
    {
      accessorKey: 'account_name',
      header: ({ column }) => <DataTableColumnHeader column={column} title={t('columns.account')} />,
      cell: ({ row }) => {
        const { account_name, destination_account_name, type } = row.original
        if (type === 'transfer' && destination_account_name) {
          return (
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <span className="truncate">{account_name}</span>
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                strokeWidth={2}
                className="size-3.5 shrink-0 text-flow-move"
              />
              <span className="truncate text-foreground">{destination_account_name}</span>
            </div>
          )
        }
        return <span className="truncate text-sm text-muted-foreground">{account_name}</span>
      },
      meta: { cellClassName: 'hidden sm:table-cell', headerClassName: 'hidden sm:table-cell' },
    },
    {
      accessorKey: 'amount',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('columns.amount')} className="justify-end" />
      ),
      cell: ({ row }) => {
        const { amount, effective_amount, reimbursed_amount, reimbursements, type, date } =
          row.original
        const { day } = splitDate(date, language)
        const flow = flowOfType(type)
        const reimbursed = reimbursed_amount > 0
        // An income that was entirely used to pay someone back no longer counts as income.
        const fullyAllocated = reimbursed && effective_amount < 0.005
        return (
          <div className="flex flex-col items-end gap-0.5">
            {reimbursed ? (
              <div
                className="flex flex-col items-end"
                title={t(`reimbursement.columns.${type === 'income' ? 'incomeHint' : 'expenseHint'}`, {
                  amount: formatCurrency(reimbursed_amount),
                  count: reimbursements.length,
                })}
              >
                <Amount
                  value={effective_amount}
                  flow={flow}
                  muted={fullyAllocated}
                  className="text-sm font-semibold"
                />
                <span className="text-[0.7rem] tabular-nums text-muted-foreground line-through">
                  {formatCurrency(amount)}
                </span>
                {fullyAllocated && (
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[0.6rem] font-medium uppercase tracking-wide text-muted-foreground">
                    {t('reimbursement.columns.badge')}
                  </span>
                )}
              </div>
            ) : (
              <Amount value={amount} flow={flow} className="text-sm font-semibold" />
            )}
            {/* Mobile only — the date column is hidden below `sm`, so it rides
                along here instead of disappearing. */}
            <span className="text-[0.7rem] tabular-nums text-muted-foreground sm:hidden">
              {day}
            </span>
          </div>
        )
      },
      enableSorting: true,
      meta: { cellClassName: 'text-end pe-3 sm:pe-4', headerClassName: 'text-end' },
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">{t('columns.actions')}</span>,
      cell: ({ row }) => {
        const transaction = row.original
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-8 opacity-100 transition-opacity md:opacity-0 md:group-hover/row:opacity-100 md:focus-visible:opacity-100 md:aria-expanded:opacity-100"
                onClick={(e) => e.stopPropagation()}
              >
                <HugeiconsIcon icon={MoreVerticalIcon} strokeWidth={2} />
                <span className="sr-only">
                  {t('columns.actionsFor', { description: transaction.description })}
                </span>
              </Button>
            </DropdownMenuTrigger>
            {/* The menu is portalled, but React still bubbles its clicks to the
                row, whose onClick would open the detail dialog as well. */}
            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
              <DropdownMenuGroup>
                <TransactionMenuItems
                  transaction={transaction}
                  handlers={handlers}
                  t={t}
                  Item={DropdownMenuItem}
                />
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )
      },
      meta: {
        cellClassName: 'hidden w-12 pe-3 sm:table-cell',
        headerClassName: 'hidden sm:table-cell',
      },
    },
  ]
}
