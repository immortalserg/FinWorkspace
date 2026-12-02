import { useAuth } from '../auth/AuthContext'
import { updateInterfacePreferences } from '../account-settings/interfacePreferences'
import { toast } from 'sonner'
import { useTheme } from 'next-themes'
import { useTranslation } from 'react-i18next'
import { HugeiconsIcon } from '@hugeicons/react'
import { ComputerIcon, Moon02Icon, Sun03Icon } from '@hugeicons/core-free-icons'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function ThemeToggle() {
  const { user } = useAuth()
  const { t } = useTranslation('nav')
  const { setTheme, theme, resolvedTheme } = useTheme()
  const isDark = (resolvedTheme ?? theme) === 'dark'

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('themeToggle.changeTheme')}>
          <HugeiconsIcon icon={isDark ? Moon02Icon : Sun03Icon} strokeWidth={2} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t('themeToggle.changeTheme')}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme ?? 'system'} onValueChange={value => {
            setTheme(value)
            if (user) void updateInterfacePreferences({ theme: value }).catch(() => toast.error(t('userSettings.saveError')))
          }}>
            <DropdownMenuRadioItem value="light">
              <HugeiconsIcon icon={Sun03Icon} strokeWidth={2} />
              {t('common:theme.light')}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">
              <HugeiconsIcon icon={Moon02Icon} strokeWidth={2} />
              {t('common:theme.dark')}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system">
              <HugeiconsIcon icon={ComputerIcon} strokeWidth={2} />
              {t('common:theme.system')}
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
