import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { getCurrencyPreferences, updateCurrencyPreferences, type CurrencyPreferences } from '../dashboard/currencyPreferencesApi'
import { exchangeRateOptions } from '../dashboard/exchangeRates'
import { LanguageToggle } from '../components/LanguageToggle'
import { ThemeToggle } from '../components/ThemeToggle'
import { useAuth } from '../auth/useAuth'
import { getTransactionPreferences, updateTransactionPreferences, transactionPreferencesKey, transactionPageSizes, type TransactionPageSize } from '../transactions/transactionPreferencesApi'
import { Switch } from '@/components/ui/switch'
import { dashboardPreferencesKey, getDashboardPreferences, updateDashboardPreferences, type DashboardPreferences } from '../dashboard/dashboardPreferencesApi'

const dashboardBlocks = ['accounts', 'spending', 'income', 'recent'] as const satisfies readonly (keyof DashboardPreferences)[]

export function UserSettingsPage() {
  const { t } = useTranslation(['nav', 'dashboard'])
  const client = useQueryClient()
  const { user } = useAuth()
  const panelKey = dashboardPreferencesKey(user?.id)
  const preferences = useQuery({ queryKey: ['currency-preferences'], queryFn: getCurrencyPreferences })
  const save = useMutation({
    mutationFn: updateCurrencyPreferences,
    onSuccess: value => client.setQueryData(['currency-preferences'], value),
  })
  const dashboard = useQuery({ queryKey: panelKey, queryFn: getDashboardPreferences })
  const saveDashboard = useMutation({
    mutationFn: updateDashboardPreferences,
    onSuccess: value => client.setQueryData(panelKey, value),
  })
  const transactionKey = transactionPreferencesKey(user?.id)
  const transactions = useQuery({ queryKey: transactionKey, queryFn: getTransactionPreferences })
  const saveTransactions = useMutation({
    mutationFn: updateTransactionPreferences,
    onSuccess: value => client.setQueryData(transactionKey, value),
  })
  const value = preferences.data
  const rates = useQuery({ ...exchangeRateOptions(value?.base ?? 'EUR', value?.refresh_minutes, value?.provider), enabled: !!value })
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4">
      <h1 className="text-xl font-semibold">{t('userSettings.title')}</h1>
      <section className="glass-panel space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">{t('userSettings.interface')}</h2>
        <div className="flex items-center justify-between"><span>{t('languageToggle.changeLanguage')}</span><LanguageToggle /></div>
        <div className="flex items-center justify-between"><span>{t('themeToggle.changeTheme')}</span><ThemeToggle /></div>
      </section>
      <section className="glass-panel space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">{t('items.dashboard')}</h2>
        <div className="space-y-3 border-b pb-3">
          <h3 className="text-sm font-medium">{t('userSettings.dashboardBlocks')}</h3>
          {dashboard.isPending && <p role="status">…</p>}
          {dashboard.isError && <p role="alert">{t('userSettings.loadError')}</p>}
          {dashboard.data && dashboardBlocks.map(block => (
            <div key={block} className="flex items-center justify-between gap-3">
              <label className="text-sm" htmlFor={`dashboard-block-${block}`}>
                {t(`${block}.title`, { ns: 'dashboard' })}
              </label>
              <Switch
                id={`dashboard-block-${block}`}
                checked={dashboard.data[block]}
                disabled={saveDashboard.isPending}
                onCheckedChange={checked => saveDashboard.mutate({ [block]: checked })}
              />
            </div>
          ))}
          {saveDashboard.isError && <p role="alert" className="text-destructive">{t('userSettings.saveError')}</p>}
        </div>
        {preferences.isPending && <p role="status">…</p>}
        {preferences.isError && <p role="alert">{t('userSettings.loadError')}</p>}
        {value && <>
          <label className="block text-sm" htmlFor="currency-display-mode">{t('userSettings.balance')}</label>
          <select id="currency-display-mode" className="w-full rounded-md border bg-background p-2" disabled={save.isPending} value={value.mode} onChange={e => save.mutate({ ...value, mode: e.target.value as CurrencyPreferences['mode'] })}>
            <option value="converted">{t('userSettings.converted')}</option>
            <option value="separate">{t('userSettings.separate')}</option>
            <option value="both">{t('userSettings.both')}</option>
          </select>
          <label className="block text-sm" htmlFor="currency-display-base">{t('userSettings.base')}</label>
          <select id="currency-display-base" className="w-full rounded-md border bg-background p-2" disabled={save.isPending} value={value.base} onChange={e => save.mutate({ ...value, base: e.target.value })}>
            {Array.from(new Set([...Intl.supportedValuesOf('currency'), value.base])).sort().map(currency => <option key={currency} value={currency}>{currency}</option>)}
          </select>
          {save.isError && <p role="alert" className="text-destructive">{t('userSettings.saveError')}</p>}
          <p className="text-xs text-muted-foreground">{t('userSettings.saved')}</p>
        </>}
      </section>
      <section className="glass-panel space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">{t('items.transactions')}</h2>
        {transactions.isPending && <p role="status">…</p>}
        {transactions.isError && <p role="alert">{t('userSettings.loadError')}</p>}
        {transactions.data && (
          <>
            <label className="block text-sm" htmlFor="transaction-page-size">{t('userSettings.transactionsPageSize')}</label>
            <select
              id="transaction-page-size"
              className="w-full rounded-md border bg-background p-2"
              disabled={saveTransactions.isPending}
              value={transactions.data.page_size}
              onChange={event => saveTransactions.mutate({ page_size: Number(event.target.value) as TransactionPageSize })}
            >
              {transactionPageSizes.map(size => <option key={size} value={size}>{size}</option>)}
            </select>
          </>
        )}
        {saveTransactions.isError && <p role="alert" className="text-destructive">{t('userSettings.saveError')}</p>}
      </section>
      <section className="glass-panel space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">{t('userSettings.currencies')}</h2>
        {value && <>
          <label className="block text-sm" htmlFor="rate-provider">{t('userSettings.provider')}</label>
          <select id="rate-provider" className="w-full rounded-md border bg-background p-2" disabled={save.isPending} value={value.provider ?? 'exchange-rate-api'} onChange={e => save.mutate({ ...value, provider: e.target.value as CurrencyPreferences['provider'] })}>
            <option value="exchange-rate-api">ExchangeRate-API</option>
            <option value="frankfurter">Frankfurter (ECB)</option>
          </select>
          <a className="text-xs underline" href={value.provider === 'frankfurter' ? 'https://frankfurter.dev' : 'https://www.exchangerate-api.com'} target="_blank" rel="noreferrer">{value.provider === 'frankfurter' ? 'Frankfurter' : 'ExchangeRate-API'}</a>
        </>}
        {value && <>
          <label className="block text-sm" htmlFor="rate-refresh">{t('userSettings.refreshInterval')}</label>
          <select id="rate-refresh" className="w-full rounded-md border bg-background p-2" disabled={save.isPending} value={value.refresh_minutes ?? 60} onChange={e => save.mutate({ ...value, refresh_minutes: Number(e.target.value) })}>
            {Array.from(new Set([15, 30, 60, 360, 720, 1440, value.refresh_minutes ?? 60])).sort((a,b) => a-b).map(minutes => <option key={minutes} value={minutes}>{minutes} min</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.show_rate_date ?? true} disabled={save.isPending} onChange={e => save.mutate({ ...value, show_rate_date: e.target.checked })} />{t('userSettings.showRateDate')}</label>
          {save.isError && <p role="alert">{t('userSettings.saveError')}</p>}
        </>}
        <button type="button" className="rounded-md border px-3 py-2 text-sm" disabled={!value || rates.isFetching} onClick={() => void rates.refetch()}>{t('userSettings.refresh')}</button>
        {rates.isError && <p role="alert">{t('userSettings.rateError')}</p>}
        {rates.data && value && <>
          <p className="text-xs text-muted-foreground">{t('userSettings.updated')}: {rates.data.time_last_update_utc}</p>
          <div className="max-h-72 overflow-auto"><table className="w-full text-sm"><thead><tr><th className="text-left">{t('userSettings.currency')}</th><th className="text-right">1 {value.base}</th></tr></thead><tbody>{Object.entries(rates.data.rates).sort(([a], [b]) => a.localeCompare(b)).map(([code, rate]) => <tr key={code}><td className="py-1">{code}</td><td className="text-right tabular-nums">{rate}</td></tr>)}</tbody></table></div>
        </>}
      </section>
    </div>
  )
}
