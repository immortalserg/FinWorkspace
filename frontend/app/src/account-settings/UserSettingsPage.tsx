import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { getCurrencyPreferences, updateCurrencyPreferences, type CurrencyPreferences } from '../dashboard/currencyPreferencesApi'
import { exchangeRateOptions } from '../dashboard/exchangeRates'
import { LanguageToggle } from '../components/LanguageToggle'
import { ThemeToggle } from '../components/ThemeToggle'

export function UserSettingsPage() {
  const { t, i18n } = useTranslation('nav')
  const ru = i18n.resolvedLanguage === 'ru'
  const client = useQueryClient()
  const preferences = useQuery({ queryKey: ['currency-preferences'], queryFn: getCurrencyPreferences })
  const save = useMutation({
    mutationFn: updateCurrencyPreferences,
    onSuccess: value => client.setQueryData(['currency-preferences'], value),
  })
  const value = preferences.data
  const rates = useQuery({ ...exchangeRateOptions(value?.base ?? 'EUR'), enabled: !!value })
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4">
      <h1 className="text-xl font-semibold">{ru ? 'Настройки пользователя' : 'User settings'}</h1>
      <section className="glass-panel space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">{ru ? 'Интерфейс' : 'Interface'}</h2>
        <div className="flex items-center justify-between"><span>{t('languageToggle.changeLanguage')}</span><LanguageToggle /></div>
        <div className="flex items-center justify-between"><span>{t('themeToggle.changeTheme')}</span><ThemeToggle /></div>
      </section>
      <section className="glass-panel space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">Dashboard</h2>
        {preferences.isPending && <p role="status">…</p>}
        {preferences.isError && <p role="alert">{ru ? 'Не удалось загрузить настройки' : 'Could not load preferences'}</p>}
        {value && <>
          <label className="block text-sm" htmlFor="currency-display-mode">{ru ? 'Отображение баланса' : 'Balance display'}</label>
          <select id="currency-display-mode" className="w-full rounded-md border bg-background p-2" disabled={save.isPending} value={value.mode} onChange={e => save.mutate({ ...value, mode: e.target.value as CurrencyPreferences['mode'] })}>
            <option value="converted">{ru ? 'В основной валюте' : 'Converted to base currency'}</option>
            <option value="separate">{ru ? 'Отдельно по валютам' : 'Separate by currency'}</option>
            <option value="both">{ru ? 'Общий баланс и разбивка' : 'Total and breakdown'}</option>
          </select>
          <label className="block text-sm" htmlFor="currency-display-base">{ru ? 'Основная валюта' : 'Base currency'}</label>
          <select id="currency-display-base" className="w-full rounded-md border bg-background p-2" disabled={save.isPending} value={value.base} onChange={e => save.mutate({ ...value, base: e.target.value })}>
            {Array.from(new Set([...Intl.supportedValuesOf('currency'), value.base])).sort().map(currency => <option key={currency} value={currency}>{currency}</option>)}
          </select>
          {save.isError && <p role="alert" className="text-destructive">{ru ? 'Не удалось сохранить настройки' : 'Could not save preferences'}</p>}
          <p className="text-xs text-muted-foreground">{ru ? 'Настройки валют сохраняются в профиле.' : 'Currency preferences are saved to your profile.'}</p>
        </>}
      </section>
      <section className="glass-panel space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">{ru ? 'Валюты' : 'Currencies'}</h2>
        <p className="text-sm">{ru ? 'Источник курсов' : 'Rate provider'}: <a className="underline" href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">ExchangeRate-API</a></p>
        <p className="text-sm">{ru ? 'Курсы проверяются при обращении; кэш — 1 час.' : 'Rates are checked on demand; cache lifetime is one hour.'}</p>
        <button type="button" className="rounded-md border px-3 py-2 text-sm" disabled={!value || rates.isFetching} onClick={() => void rates.refetch()}>{ru ? 'Обновить курсы' : 'Refresh rates'}</button>
        {rates.isError && <p role="alert">{ru ? 'Не удалось получить курсы' : 'Could not fetch rates'}</p>}
        {rates.data && value && <>
          <p className="text-xs text-muted-foreground">{ru ? 'Курс на' : 'Rates updated'}: {rates.data.time_last_update_utc}</p>
          <div className="max-h-72 overflow-auto"><table className="w-full text-sm"><thead><tr><th className="text-left">{ru ? 'Валюта' : 'Currency'}</th><th className="text-right">1 {value.base}</th></tr></thead><tbody>{Object.entries(rates.data.rates).sort(([a], [b]) => a.localeCompare(b)).map(([code, rate]) => <tr key={code}><td className="py-1">{code}</td><td className="text-right tabular-nums">{rate}</td></tr>)}</tbody></table></div>
        </>}
      </section>
    </div>
  )
}
