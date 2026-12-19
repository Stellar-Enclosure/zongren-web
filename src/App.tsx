import {
  DashboardLoading,
  EmbeddedWorkbench,
  useEmbeddedWorkbench,
  useT,
  type AppCatalogStatus,
  type BridgeResult,
  type Presentation,
  type RouteTarget,
  type WorkbenchHost,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { App as AntdApp, Button, ConfigProvider, Result, Spin } from 'antd'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  createBrowserRouter,
  createMemoryRouter,
  Navigate,
  RouterProvider,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import {
  getOAuthClient,
  LOGIN_CALLBACK,
  POPUP_CALLBACK,
  relayPopupCallback,
} from './auth/zongrenAuth'
import { useZongrenLocale } from './i18n/locale'
import { ZongrenLayout } from './layouts/ZongrenLayout'
import { ClientAppsPage } from './pages/ClientAppsPage'
import { CustomersPage } from './pages/CustomersPage'
import { SessionsPage } from './pages/SessionsPage'
import { buildZongrenCatalogPages, matchZongrenRoute } from './workbench/routes'

const OverviewPage = lazy(() =>
  import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage })),
)
const HostedAuthPage = lazy(() =>
  import('./pages/HostedAuthPage').then((m) => ({ default: m.HostedAuthPage })),
)

const centeredSpinStyle = {
  flex: '1 1 0%',
  width: '100%',
  height: '100%',
  minHeight: 320,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 24,
  boxSizing: 'border-box' as const,
}

const isDashboardPath = (pathname: string): boolean => {
  const normalized = pathname.replace(/\/+$/, '') || '/'
  return normalized === '/' || normalized === '/workbench' || normalized === '/dashboard' || normalized === '/overview'
}

const hostedAuthFallback = (
  <div role="status" aria-live="polite" style={centeredSpinStyle}>
    <Spin size="large" />
  </div>
)

const configuredBase: string = import.meta.env.VITE_BASE_PATH ?? import.meta.env.BASE_URL ?? '/'
const basePath = configuredBase === '/' ? '/' : configuredBase.replace(/\/?$/, '/')

function OidcCallbackView() {
  const navigate = useNavigate()
  const { isEn } = useZongrenLocale()
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    const client = getOAuthClient()
    if (!client) {
      void navigate('/overview', { replace: true })
      return
    }
    client
      .completeRedirect(window.location.href)
      .then((res) => {
        client.enableSilentRenewal()
        void navigate(res.returnTo || '/overview', { replace: true })
      })
      .catch((err: unknown) =>
        setErrorMsg(
          err instanceof Error ? err.message : isEn ? 'OIDC callback error' : 'OIDC 回调处理失败',
        ),
      )
  }, [navigate, isEn])

  if (errorMsg) {
    return (
      <Result
        status="error"
        title={isEn ? 'OIDC Sign-In Failed' : '登录回调失败'}
        subTitle={errorMsg}
        extra={
          <Button type="primary" onClick={() => void navigate('/overview', { replace: true })}>
            {isEn ? 'Back' : '返回工作台'}
          </Button>
        }
      />
    )
  }
  return (
    <div role="status" aria-live="polite" style={centeredSpinStyle}>
      <Spin size="large" description={isEn ? 'Completing sign-in...' : '正在完成身份认证...'} />
    </div>
  )
}

function OidcPopupView() {
  const { registrationId = '' } = useParams()
  const { isEn } = useZongrenLocale()
  useEffect(() => {
    relayPopupCallback(registrationId)
  }, [registrationId])
  return (
    <div role="status" aria-live="polite" style={centeredSpinStyle}>
      <Spin size="large" description={isEn ? 'Syncing authentication state...' : '正在同步认证状态...'} />
    </div>
  )
}

function RequireZongrenStaffAuth({ children }: { readonly children: ReactNode }) {
  const { loading, authorized, error, login } = useAuth()
  const t = useT('common')
  const { pathname } = useLocation()

  if (loading) {
    const description = t('loadingWorkbench')
    if (isDashboardPath(pathname)) {
      return (
        <div style={{ width: '100%', height: '100%', padding: 12, boxSizing: 'border-box', overflowY: 'auto' }}>
          <DashboardLoading
            loading
            description={description}
            kpiCount={6}
            chartColumns={[16, 8]}
            tableColumns={[12, 12]}
          />
        </div>
      )
    }
    return (
      <div role="status" aria-live="polite" style={centeredSpinStyle}>
        <Spin size="large" description={description} />
      </div>
    )
  }
  if (!authorized) {
    return (
      <Result
        status="info"
        title={t('platformTitle')}
        subTitle={error || t('authRequiredDesc')}
        extra={
          <Button type="primary" size="large" onClick={() => void login()}>
            {t('signInPortal')}
          </Button>
        }
      />
    )
  }
  return <>{children}</>
}

const businessRoutes = [
  {
    path: 'workbench',
    element: (
      <Suspense
        fallback={(
          <DashboardLoading
            loading
            kpiCount={6}
            chartColumns={[16, 8]}
            tableColumns={[12, 12]}
          />
        )}
      >
        <OverviewPage />
      </Suspense>
    ),
  },
  { path: 'overview', element: <Navigate to="/workbench" replace /> },
  { path: 'customers', element: <CustomersPage /> },
  { path: 'client-apps', element: <ClientAppsPage /> },
  { path: 'sessions', element: <SessionsPage /> },
]

const standaloneRoutes = [
  { path: LOGIN_CALLBACK, element: <OidcCallbackView /> },
  { path: POPUP_CALLBACK, element: <OidcPopupView /> },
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
  {
    path: '/',
    element: (
      <AuthProvider>
        <RequireZongrenStaffAuth>
          <ZongrenLayout />
        </RequireZongrenStaffAuth>
      </AuthProvider>
    ),
    children: [
      { index: true, element: <Navigate to="/workbench" replace /> },
      ...businessRoutes,
      { path: '*', element: <Navigate to="/workbench" replace /> },
    ],
  },
]

type NavRequestFn = (
  mode: 'push' | 'replace',
  target: { readonly path: string; readonly search?: string },
) => BridgeResult

function WorkbenchNavigationForwarder({
  navRef,
}: {
  readonly navRef: { current: NavRequestFn | null }
}) {
  const { requestNavigation } = useEmbeddedWorkbench()
  useEffect(() => {
    navRef.current = requestNavigation
    return () => {
      if (navRef.current === requestNavigation) {
        navRef.current = null
      }
    }
  }, [navRef, requestNavigation])
  return null
}

function ZongrenWorkbenchBridge({
  workbenchHost,
  onPresent,
  navRef,
  children,
}: {
  readonly workbenchHost: WorkbenchHost
  readonly onPresent: (
    presentation: Presentation,
    authorized: boolean,
  ) => Promise<BridgeResult> | BridgeResult
  readonly navRef: { current: NavRequestFn | null }
  readonly children: ReactNode
}) {
  const { loading, authorized, error } = useAuth()
  const { isEn } = useZongrenLocale()

  const status: AppCatalogStatus = loading
    ? 'authorizing'
    : error
      ? 'failed'
      : authorized
        ? 'ready'
        : 'denied'

  const pages = useMemo(() => {
    if (status !== 'ready') return []
    return buildZongrenCatalogPages(isEn)
  }, [isEn, status])

  const handlePresent = useCallback(
    (presentation: Presentation) => onPresent(presentation, authorized),
    [authorized, onPresent],
  )

  return (
    <EmbeddedWorkbench
      host={workbenchHost}
      status={status}
      pages={pages}
      onPresent={handlePresent}
    >
      <WorkbenchNavigationForwarder navRef={navRef} />
      {children}
    </EmbeddedWorkbench>
  )
}

export function App() {
  const { isEn } = useZongrenLocale()
  const [router, setRouter] = useState<
    ReturnType<typeof createBrowserRouter> | ReturnType<typeof createMemoryRouter> | null
  >(null)
  const hostNavDepthRef = useRef(0)
  const lastHostUrlRef = useRef('/__workbench/idle')
  const activeTabKeyRef = useRef<string | undefined>(undefined)
  const navRef = useRef<NavRequestFn | null>(null)

  useEffect(() => {
    let currentRouter:
      | ReturnType<typeof createBrowserRouter>
      | ReturnType<typeof createMemoryRouter>
      | undefined
    let unsubscribe: (() => void) | undefined
    let active = true

    queueMicrotask(() => {
      if (!active) return
      const workbenchHost = window.$wujie?.props?.workbenchHost
      if (!workbenchHost) {
        const currentPathname = window.location.pathname
        const trimmedConfigured = basePath === '/' ? '' : basePath.replace(/\/$/, '')
        const effectiveBase =
          trimmedConfigured && currentPathname.startsWith(trimmedConfigured)
            ? trimmedConfigured
            : currentPathname === '/zongren' || currentPathname.startsWith('/zongren/')
              ? '/zongren'
              : '/'
        currentRouter = createBrowserRouter(standaloneRoutes, { basename: effectiveBase })
        setRouter(currentRouter)
        return
      }

      const navigateFromHost = async (nextUrl: string) => {
        if (!currentRouter) return
        lastHostUrlRef.current = nextUrl
        hostNavDepthRef.current += 1
        try {
          await currentRouter.navigate(nextUrl, { replace: true })
        } finally {
          hostNavDepthRef.current = Math.max(0, hostNavDepthRef.current - 1)
        }
      }

      const memRouter = createMemoryRouter(
        [
          { path: LOGIN_CALLBACK, element: <OidcCallbackView /> },
          { path: POPUP_CALLBACK, element: <OidcPopupView /> },
          {
            path: '/',
            element: (
              <AuthProvider>
                <ZongrenWorkbenchBridge
                  workbenchHost={workbenchHost}
                  navRef={navRef}
                  onPresent={async (presentation, authorized): Promise<BridgeResult> => {
                    if (presentation.signal.aborted) {
                      return { ok: false, code: 'SUPERSEDED' }
                    }
                    if (presentation.mode === 'suspend') {
                      return { ok: true }
                    }
                    if (presentation.mode === 'close') {
                      if (activeTabKeyRef.current === presentation.tabKey) {
                        activeTabKeyRef.current = undefined
                        await navigateFromHost('/__workbench/idle')
                      }
                      return { ok: true }
                    }
                    const rawPath = presentation.target.path
                    const canonicalPath =
                      !rawPath || rawPath === '/' || rawPath === '/overview' || rawPath === '/workbench'
                        ? '/workbench'
                        : rawPath
                    const matched = matchZongrenRoute(canonicalPath)
                    if (!matched) {
                      return { ok: false, code: 'NOT_FOUND' }
                    }
                    if (!authorized) {
                      return { ok: false, code: 'DENIED' }
                    }
                    activeTabKeyRef.current = presentation.tabKey
                    await navigateFromHost(`${matched.pattern}${presentation.target.search}`)
                    return { ok: true }
                  }}
                >
                  <RequireZongrenStaffAuth>
                    <ZongrenLayout />
                  </RequireZongrenStaffAuth>
                </ZongrenWorkbenchBridge>
              </AuthProvider>
            ),
            children: [
              { path: '__workbench/idle', element: null },
              ...businessRoutes,
            ],
          },
        ],
        { initialEntries: ['/__workbench/idle'] },
      )

      unsubscribe = memRouter.subscribe((state) => {
        if (hostNavDepthRef.current > 0) return
        if (state.location.pathname === '/__workbench/idle') return
        if (!matchZongrenRoute(state.location.pathname)) return
        const mode = state.historyAction === 'REPLACE' ? 'replace' : 'push'
        const target: RouteTarget = {
          path: state.location.pathname,
          search: state.location.search,
        }
        hostNavDepthRef.current += 1
        void memRouter.navigate(lastHostUrlRef.current, { replace: true }).finally(() => {
          hostNavDepthRef.current = Math.max(0, hostNavDepthRef.current - 1)
          navRef.current?.(mode, target)
        })
      })

      currentRouter = memRouter
      setRouter(memRouter)
    })

    return () => {
      active = false
      unsubscribe?.()
      currentRouter?.dispose()
    }
  }, [])

  if (!router) return null
  return (
    <ConfigProvider locale={isEn ? enUS : zhCN}>
      <AntdApp
        style={{
          height: '100%',
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <RouterProvider router={router} />
      </AntdApp>
    </ConfigProvider>
  )
}

export default App
