import { apiFetch } from '../lib/apiClient'

export interface DashboardPreferences {
  accounts: boolean
  spending: boolean
  income: boolean
  recent: boolean
}

export const defaultDashboardPreferences: DashboardPreferences = {
  accounts: true,
  spending: true,
  income: true,
  recent: true,
}

export const dashboardPreferencesKey = (userId?: number) => ['dashboard-preferences', userId] as const

export function getDashboardPreferences(): Promise<DashboardPreferences> {
  return apiFetch<DashboardPreferences>('/auth/me/dashboard-preferences')
}

export function updateDashboardPreferences(value: Partial<DashboardPreferences>): Promise<DashboardPreferences> {
  return apiFetch<DashboardPreferences>('/auth/me/dashboard-preferences', {
    method: 'PUT',
    body: JSON.stringify(value),
  })
}
