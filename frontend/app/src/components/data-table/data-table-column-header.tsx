import { type Column } from '@tanstack/react-table'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { ArrowUp01Icon, ArrowDown01Icon, UnfoldMoreIcon } from '@hugeicons/core-free-icons'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

interface DataTableColumnHeaderProps<TData, TValue> extends React.HTMLAttributes<HTMLDivElement> {
  column: Column<TData, TValue>
  title: string
  /** Optional icon-only label on narrow screens. */
  compactIcon?: IconSvgElement
}

export function DataTableColumnHeader<TData, TValue>({
  column,
  title,
  className,
  compactIcon,
}: DataTableColumnHeaderProps<TData, TValue>) {
  const label = compactIcon ? (
    <>
      <HugeiconsIcon icon={compactIcon} strokeWidth={2} className="size-4 sm:hidden" aria-hidden="true" />
      <span className="sr-only sm:not-sr-only">{title}</span>
    </>
  ) : (
    <span>{title}</span>
  )

  if (!column.getCanSort()) {
    return <div className={cn(className)} title={compactIcon ? title : undefined}>{label}</div>
  }

  const sorted = column.getIsSorted()
  const sortIcon = sorted === 'desc' ? ArrowDown01Icon : sorted === 'asc' ? ArrowUp01Icon : UnfoldMoreIcon

  return (
    <div className={cn('flex items-center gap-1', className)}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={cn('-ms-2 h-8', compactIcon && 'relative max-sm:m-0 max-sm:w-8 max-sm:p-0')}
        title={compactIcon ? title : undefined}
        onClick={() => column.toggleSorting(sorted === 'asc')}
      >
        {label}
        <HugeiconsIcon
          icon={sortIcon}
          strokeWidth={2}
          data-icon="inline-end"
          aria-hidden="true"
          className={compactIcon
            ? sorted
              ? 'max-sm:absolute max-sm:bottom-0 max-sm:end-0 size-2.5 sm:size-4'
              : 'hidden sm:block'
            : undefined}
        />
      </Button>
    </div>
  )
}
