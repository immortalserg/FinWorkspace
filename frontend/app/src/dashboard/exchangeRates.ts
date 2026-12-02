export function exchangeRateOptions(base: string) {
  return {
    queryKey: ['fx', 'open-er-api', base],
    queryFn: async (): Promise<{ rates: Record<string, number>; time_last_update_utc: string }> => {
      const response = await fetch(`https://open.er-api.com/v6/latest/${base}`)
      if (!response.ok) throw new Error('Exchange rates unavailable')
      const result = await response.json()
      if (result.result !== 'success' || !result.rates) throw new Error('Invalid exchange rates')
      return result
    },
    staleTime: 60 * 60 * 1000,
    retry: 1,
  }
}
