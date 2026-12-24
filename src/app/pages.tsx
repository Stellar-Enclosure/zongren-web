import {
  AppstoreOutlined,
  DashboardOutlined,
  LaptopOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import {
  DashboardLoading,
  type StellarConsolePageDescriptor,
  type StellarConsolePublicRoute,
  type StellarConsoleRedirectDescriptor,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { Spin } from 'antd'
import { lazy, Suspense } from 'react'
import { ClientAppsPage } from '../features/client-apps/ClientAppsPage'
import { CustomersPage } from '../features/customers/CustomersPage'
import { SessionsPage } from '../features/sessions/SessionsPage'
import { ZONGREN_PAGE_CODES } from '../permissions/codes'

const OverviewPage = lazy(() =>
  import('../features/overview/OverviewPage').then((m) => ({ default: m.OverviewPage })),
)
const HostedAuthPage = lazy(() =>
  import('../features/hosted-auth/HostedAuthPage').then((m) => ({ default: m.HostedAuthPage })),
)

const dashboardFallback = (
  <DashboardLoading
    loading
    kpiCount={6}
    chartColumns={[16, 8]}
    tableColumns={[12, 12]}
  />
)

const hostedAuthFallback = (
  <div
    role="status"
    aria-live="polite"
    style={{
      flex: '1 1 0%',
      width: '100%',
      height: '100%',
      minHeight: 320,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      boxSizing: 'border-box',
    }}
  >
    <Spin size="large" />
  </div>
)

export const ZONGREN_CONSOLE_PAGES: readonly StellarConsolePageDescriptor[] = [
  {
    pageId: ZONGREN_PAGE_CODES.overview,
    pageCode: ZONGREN_PAGE_CODES.overview,
    path: '/workbench',
    navKey: 'overview',
    labelZh: '用户经营概览',
    labelEn: 'Consumer Overview',
    navLabelKey: 'navOverview',
    icon: <DashboardOutlined />,
    isDashboard: true,
    element: (
      <Suspense fallback={dashboardFallback}>
        <OverviewPage />
      </Suspense>
    ),
  },
  {
    pageId: ZONGREN_PAGE_CODES.customers,
    pageCode: ZONGREN_PAGE_CODES.customers,
    path: '/customers',
    navKey: 'customers',
    labelZh: 'C 端用户目录',
    labelEn: 'Customer Directory',
    navLabelKey: 'navCustomers',
    icon: <TeamOutlined />,
    queryKeys: ['keyword', 'status', 'appCode'],
    element: <CustomersPage />,
  },
  {
    pageId: ZONGREN_PAGE_CODES.clientApps,
    pageCode: ZONGREN_PAGE_CODES.clientApps,
    path: '/client-apps',
    navKey: 'client-apps',
    labelZh: '消费端应用接入',
    labelEn: 'Client Applications',
    navLabelKey: 'navClientApps',
    icon: <AppstoreOutlined />,
    element: <ClientAppsPage />,
  },
  {
    pageId: ZONGREN_PAGE_CODES.sessions,
    pageCode: ZONGREN_PAGE_CODES.sessions,
    path: '/sessions',
    navKey: 'sessions',
    labelZh: '在线设备与会话',
    labelEn: 'Device Sessions',
    navLabelKey: 'navSessions',
    icon: <LaptopOutlined />,
    queryKeys: ['email', 'appCode'],
    element: <SessionsPage />,
  },
]

export const ZONGREN_CONSOLE_REDIRECTS: readonly StellarConsoleRedirectDescriptor[] = []

export const ZONGREN_PUBLIC_ROUTES: readonly StellarConsolePublicRoute[] = [
  {
    path: '/auth/authorize',
    element: (
      <Suspense fallback={hostedAuthFallback}>
        <HostedAuthPage mode="authorize" />
      </Suspense>
    ),
  },
  {
    path: '/auth/login',
    element: (
      <Suspense fallback={hostedAuthFallback}>
        <HostedAuthPage mode="login" />
      </Suspense>
    ),
  },
  {
    path: '/auth/register',
    element: (
      <Suspense fallback={hostedAuthFallback}>
        <HostedAuthPage mode="register" />
      </Suspense>
    ),
  },
  {
    path: '/auth/reset-password',
    element: (
      <Suspense fallback={hostedAuthFallback}>
        <HostedAuthPage mode="reset" />
      </Suspense>
    ),
  },
]
