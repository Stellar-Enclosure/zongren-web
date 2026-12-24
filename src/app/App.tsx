import {
  StellarConsoleApp,
  type StellarConsoleConfig,
  type TianquanLocalDevFallbackProfile,
  type WorkbenchHost,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import type { QueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { zongrenI18n } from '../i18n'
import {
  ZONGREN_ACTION_CODES,
  ZONGREN_APP_CODE,
  ZONGREN_PAGE_CODES,
} from '../permissions/codes'
import {
  ZONGREN_CONSOLE_PAGES,
  ZONGREN_CONSOLE_REDIRECTS,
  ZONGREN_PUBLIC_ROUTES,
} from './pages'

export const ZONGREN_LOCAL_DEV_FALLBACK_PROFILE: TianquanLocalDevFallbackProfile = {
  tenantId: '1',
  tenantCode: 'control',
  superAdmin: true,
  username: 'zongren-ops',
  displayName: '宗人运营管理员',
  subscribedApps: [ZONGREN_APP_CODE],
  pageCodes: Object.values(ZONGREN_PAGE_CODES),
  actionCodes: Object.values(ZONGREN_ACTION_CODES),
  permissions: Object.values(ZONGREN_ACTION_CODES),
}

export interface ZongrenAppProps {
  readonly workbenchHost?: WorkbenchHost
  readonly queryClient?: QueryClient
  readonly queryRetry?: number | boolean
}

export function App({ workbenchHost, queryClient, queryRetry }: ZongrenAppProps = {}) {
  const config = useMemo<StellarConsoleConfig>(
    () => ({
      appCode: ZONGREN_APP_CODE,
      basePath: import.meta.env.VITE_BASE_PATH || '/zongren/',
      defaultPath: '/workbench',
      titleZh: '宗人',
      titleEn: 'Zongren',
      shortNameZh: '宗人',
      shortNameEn: 'Zongren',
      version: '0.0.1',
      tenantTagColor: 'blue',
      langToggleTestId: 'zongren-lang-toggle',
      pages: ZONGREN_CONSOLE_PAGES,
      redirects: ZONGREN_CONSOLE_REDIRECTS,
      publicRoutes: ZONGREN_PUBLIC_ROUTES,
      i18n: zongrenI18n,
      i18nNamespace: 'common',
      localDevFallbackProfile: ZONGREN_LOCAL_DEV_FALLBACK_PROFILE,
      dashboardSkeleton: {
        kpiCount: 6,
        chartColumns: [16, 8],
        tableColumns: [12, 12],
      },
      ...(workbenchHost ? { workbenchHost } : {}),
      ...(queryClient ? { queryClient } : {}),
      ...(queryRetry !== undefined ? { queryRetry } : {}),
    }),
    [queryClient, queryRetry, workbenchHost],
  )

  return <StellarConsoleApp config={config} />
}

export default App
