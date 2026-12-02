import { apiFetch } from '../lib/apiClient'

export interface InterfacePreferences {
  language: string | null
  theme: string | null
}

export function getInterfacePreferences() {
  return apiFetch<InterfacePreferences>('/auth/me/interface-preferences')
}

export function updateInterfacePreferences(value: Partial<InterfacePreferences>) {
  return apiFetch<InterfacePreferences>('/auth/me/interface-preferences', {
    method: 'PUT',
    body: JSON.stringify(value),
  })
}
