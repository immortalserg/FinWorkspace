export function exchangeRateOptions(base: string, refreshMinutes = 60, provider: 'exchange-rate-api' | 'frankfurter' = 'exchange-rate-api') {
  return {
    queryKey: ['fx', provider, base],
    queryFn: async (): Promise<{ rates: Record<string, number>; time_last_update_utc: string }> => {
      if (provider === 'frankfurter') {
        const response = await fetch(`https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(base)}`)
        if (!response.ok) throw new Error('Exchange rates unavailable')
        const result = await response.json()
        if (!result.rates || result.base !== base || !result.date) throw new Error('Invalid exchange rates')
        return { rates: { ...result.rates, [base]: 1 }, time_last_update_utc: result.date }
      }
      const response = await fetch(`https://open.er-api.com/v6/latest/${base}`)
      if (!response.ok) throw new Error('Exchange rates unavailable')
      const result = await response.json()
      if (result.result !== 'success' || !result.rates) throw new Error('Invalid exchange rates')
      return result
    },
    staleTime: refreshMinutes * 60 * 1000,
    refetchInterval: refreshMinutes * 60 * 1000,
    retry: 1,
  }
}
