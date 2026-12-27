import {
  bridgeOk,
  buildStellarConsoleCatalogPages,
  resetTianquanSessionForTest,
  StellarApiError,
  TIANSHU_LOCALE_STORAGE_KEY,
  type AppCatalogUpdate,
  type StellarTianquanAuthBridge,
  type StellarWindowRuntimeConfig,
  type TianshuLocaleHost,
  type WorkbenchHost,
  type WorkbenchPort,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchZongrenOverview } from '../features/overview/api'
import { zongrenApiClient } from '../features/shared/apiClient'
import { zongrenI18n } from '../i18n'
import { ZONGREN_ACTION_CODES, ZONGREN_PAGE_CODES } from '../permissions/codes'
import App from './App'
import { ZONGREN_CONSOLE_PAGES } from './pages'

vi.mock('@ant-design/charts', () => {
  const makeChartMock = (chartName: string) =>
    function MockAntdChart({ data }: { readonly data?: readonly unknown[] }) {
      return (
        <div
          data-testid={`antd-chart-${chartName}`}
          data-count={Array.isArray(data) ? data.length : 0}
        />
      )
    }
  return {
    Area: makeChartMock('area'),
    Pie: makeChartMock('pie'),
    Column: makeChartMock('column'),
    Bar: makeChartMock('bar'),
  }
})

interface TestWujieWindow extends Window {
  __STELLAR_TIANQUAN_AUTH__?: StellarTianquanAuthBridge
  __STELLAR_CONFIG__?: StellarWindowRuntimeConfig
  __POWERED_BY_WUJIE__?: boolean
  $wujie?: {
    props?: {
      embedded?: boolean
      workbenchHost?: WorkbenchHost
      tianshuLocaleHost?: TianshuLocaleHost
    }
  }
}

interface RecordedCall {
  readonly url: string
  readonly method: string
  readonly acceptLanguage: string | null
  readonly csrfHeader: string | null
  readonly credentials?: RequestCredentials
  readonly body: unknown
}

function createFetchMock(recorded: RecordedCall[]) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const method = (init?.method ?? 'GET').toUpperCase()
    const headers = new Headers(init?.headers)
    const acceptLanguage = headers.get('Accept-Language')
    const csrfHeader = headers.get('X-CSRF')
    const rawBody: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    recorded.push({
      url,
      method,
      acceptLanguage,
      csrfHeader,
      credentials: init?.credentials,
      body: rawBody,
    })

    const jsonResp = (data: unknown) =>
      new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })

    if (url.endsWith('/bff/auth/me')) {
      return jsonResp({
        tenantId: 1,
        tenantCode: 'control',
        superAdmin: true,
        username: 'zongren-ops',
        realName: '宗人运营管理员',
        subscribedApps: ['zongren'],
        pageCodes: Object.values(ZONGREN_PAGE_CODES),
        actionCodes: Object.values(ZONGREN_ACTION_CODES),
      })
    }

    if (url.includes('/tianshu/api/v1/tianshu/i18n/runtime/pages')) {
      const parsed = new URL(url, 'http://localhost')
      const reqLocale = parsed.searchParams.get('locale') || 'zh-CN'
      return jsonResp({
        locale: reqLocale,
        defaultLocale: 'zh-CN',
        pages: {},
        elements: {},
      })
    }
    if (url.includes('/api/v1/zongren/admin/overview')) {
      const parsedUrl = new URL(url, 'http://localhost')
      const days = Number(parsedUrl.searchParams.get('days') || '14')
      return jsonResp({
        totalCustomers: 128,
        activeCustomers: 124,
        suspendedCustomers: 4,
        eduVerifiedCustomers: 56,
        passwordConfiguredCustomers: 42,
        todayNewCustomers: 9,
        active7dCustomers: 73,
        onlineDeviceSessions: 87,
        activeClientApps: 2,
        windowDays: days,
        dailyTrends: [
          { date: '2026-12-15', newCustomers: 4, newEduCustomers: 2, activeUsers: 31 },
          { date: '2026-12-16', newCustomers: 6, newEduCustomers: 3, activeUsers: 45 },
          { date: '2026-12-17', newCustomers: 9, newEduCustomers: 5, activeUsers: 52 },
        ],
        appBreakdown: [
          {
            appCode: 'smart-reader',
            appNameZh: 'Smart Reader 智能学术阅读器',
            appNameEn: 'Smart Reader AI PDF Research Reader',
            totalCustomers: 112,
            eduCustomers: 51,
            onlineSessions: 78,
          },
        ],
        channelBreakdown: [
          { code: 'desktop', count: 55 },
          { code: 'web', count: 22 },
          { code: 'mobile', count: 10 },
        ],
        platformBreakdown: [
          { code: 'macOS', count: 44 },
          { code: 'Windows', count: 31 },
          { code: 'Linux', count: 12 },
        ],
        registerSourceBreakdown: [
          { code: 'EMAIL_OTP', count: 96 },
          { code: 'EMAIL_PASSWORD', count: 32 },
        ],
        topEduDomains: [
          { code: 'tsinghua.edu.cn', count: 24 },
          { code: 'mit.edu', count: 15 },
        ],
      })
    }
    if (url.match(/\/api\/v1\/zongren\/admin\/customers\/100001\/status/)) {
      return jsonResp({
        id: 100001,
        tenantId: 1,
        customerNo: 'ZR88001122',
        email: 'lin@tsinghua.edu.cn',
        nickname: 'Dr. Lin',
        avatarUrl: '',
        locale: 'zh-CN',
        eduVerified: true,
        eduDomain: 'tsinghua.edu.cn',
        passwordConfigured: true,
        registerAppCode: 'smart-reader',
        registerSource: 'EMAIL_OTP',
        status: 'SUSPENDED',
        createdAt: '2026-12-15T06:00:00Z',
      })
    }
    if (url.match(/\/api\/v1\/zongren\/admin\/customers\/100001$/)) {
      return jsonResp({
        customer: {
          id: 100001,
          tenantId: 1,
          customerNo: 'ZR88001122',
          email: 'lin@tsinghua.edu.cn',
          nickname: 'Dr. Lin',
          avatarUrl: '',
          locale: 'zh-CN',
          eduVerified: true,
          eduDomain: 'tsinghua.edu.cn',
          passwordConfigured: true,
          registerAppCode: 'smart-reader',
          registerSource: 'EMAIL_OTP',
          status: 'ACTIVE',
          createdAt: '2026-12-15T06:00:00Z',
        },
        identities: [
          {
            id: 1,
            identityType: 'EMAIL',
            identifier: 'lin@tsinghua.edu.cn',
            verified: true,
            verifiedAt: '2026-12-15T06:00:00Z',
            createdAt: '2026-12-15T06:00:00Z',
          },
          {
            id: 2,
            identityType: 'EDU_EMAIL',
            identifier: 'lin@tsinghua.edu.cn',
            verified: true,
            verifiedAt: '2026-12-15T06:00:00Z',
            createdAt: '2026-12-15T06:00:00Z',
          },
        ],
        devices: [
          {
            sessionId: 'sess-mac-01',
            appCode: 'smart-reader',
            channel: 'desktop',
            deviceId: 'macbook-pro-m4',
            deviceName: 'MacBook Pro M4',
            platform: 'macOS',
            ipAddress: '10.0.0.8',
            currentDevice: false,
            online: true,
            loginAt: '2026-12-15T06:00:00Z',
            lastActiveAt: '2026-12-15T07:00:00Z',
            expiresAt: '2027-01-14T06:00:00Z',
            revoked: false,
            revokedReason: '',
          },
        ],
      })
    }
    if (url.includes('/api/v1/zongren/admin/customers')) {
      return jsonResp({
        records: [
          {
            id: 100001,
            tenantId: 1,
            customerNo: 'ZR88001122',
            email: 'lin@tsinghua.edu.cn',
            nickname: 'Dr. Lin',
            avatarUrl: '',
            locale: 'zh-CN',
            eduVerified: true,
            eduDomain: 'tsinghua.edu.cn',
            passwordConfigured: true,
            registerAppCode: 'smart-reader',
            registerSource: 'EMAIL_OTP',
            status: 'ACTIVE',
            createdAt: '2026-12-15T06:00:00Z',
          },
        ],
        total: 1,
        pageNo: 1,
        pageSize: 50,
      })
    }
    if (url.includes('/api/v1/zongren/admin/client-apps')) {
      if (method === 'POST') {
        return jsonResp({
          id: 100002,
          tenantId: 1,
          ...(rawBody as Record<string, unknown>),
          createdAt: '2026-12-15T08:00:00Z',
          updatedAt: '2026-12-15T08:00:00Z',
        })
      }
      return jsonResp([
        {
          id: 1,
          tenantId: 1,
          appCode: 'smart-reader',
          clientId: 'smart-reader-desktop',
          appNameZh: 'Smart Reader 智能学术阅读器',
          appNameEn: 'Smart Reader AI PDF Research Reader',
          clientType: 'PUBLIC_PKCE',
          redirectUris: 'http://127.0.0.1,http://localhost,smartreader://auth/callback',
          allowedChannels: 'desktop,web,mobile',
          defaultMaxDevices: 2,
          accessTtlSec: 1800,
          refreshTtlSec: 2592000,
          status: 'ACTIVE',
          createdAt: '2026-12-15T00:00:00Z',
          updatedAt: '2026-12-15T00:00:00Z',
        },
      ])
    }
    if (url.includes('/api/v1/zongren/admin/sessions')) {
      if (method === 'POST') {
        return jsonResp(null)
      }
      return jsonResp([
        {
          sessionId: 'sess-mac-01',
          tenantId: 1,
          customerId: 100001,
          email: 'lin@tsinghua.edu.cn',
          appCode: 'smart-reader',
          channel: 'desktop',
          deviceId: 'macbook-pro-m4',
          deviceName: 'MacBook Pro M4',
          platform: 'macOS',
          ipAddress: '10.0.0.8',
          online: true,
          loginAt: '2026-12-15T06:00:00Z',
          lastActiveAt: '2026-12-15T07:00:00Z',
          expiresAt: '2027-01-14T06:00:00Z',
          revoked: false,
          revokedReason: '',
        },
      ])
    }
    return new Response('Not Found', { status: 404 })
  })
}

function renderZongrenApp(initialPath = '/zongren/overview', workbenchHost?: WorkbenchHost) {
  window.history.replaceState({}, '', initialPath)
  return render(<App workbenchHost={workbenchHost} queryRetry={false} />)
}

function assertUnifiedWorkspaceListRegions(container: HTMLElement) {
  expect(container.querySelector('.se-tl-page')).not.toBeNull()
  expect(container.querySelector('[data-region="query"]')).not.toBeNull()
  expect(container.querySelector('[data-region="toolbar"]')).not.toBeNull()
  expect(container.querySelector('[data-region="pagination"]')).not.toBeNull()
  expect(container.querySelector('[data-region="table"]')).not.toBeNull()
  expect(container.querySelector('[data-workspace-table="true"]')).not.toBeNull()
}

describe('Zongren Unified Console Shell, Hosted Auth Public Routes, and Admin Workbench', () => {
  let recordedCalls: RecordedCall[] = []

  beforeEach(async () => {
    recordedCalls = []
    window.localStorage.clear()
    window.localStorage.setItem(TIANSHU_LOCALE_STORAGE_KEY, 'zh-CN')
    delete (window as TestWujieWindow).$wujie
    delete (window as TestWujieWindow).__STELLAR_TIANQUAN_AUTH__
    delete (window as TestWujieWindow).__STELLAR_CONFIG__
    delete (window as TestWujieWindow).__POWERED_BY_WUJIE__
    resetTianquanSessionForTest()
    zongrenI18n.resetForTest()
    vi.stubGlobal('fetch', createFetchMock(recordedCalls))
    await zongrenI18n.ensureInitialized()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    delete (window as TestWujieWindow).$wujie
    delete (window as TestWujieWindow).__STELLAR_TIANQUAN_AUTH__
    delete (window as TestWujieWindow).__STELLAR_CONFIG__
    delete (window as TestWujieWindow).__POWERED_BY_WUJIE__
  })

  it('publishes all 4 localized workbench catalog pages for zongren', () => {
    const zhPages = buildStellarConsoleCatalogPages(ZONGREN_CONSOLE_PAGES, { isEn: false })
    const enPages = buildStellarConsoleCatalogPages(ZONGREN_CONSOLE_PAGES, { isEn: true })

    expect(zhPages.map((p) => p.pattern)).toEqual([
      '/workbench',
      '/customers',
      '/client-apps',
      '/sessions',
    ])
    expect(zhPages[0]?.label).toBe('用户经营概览')
    expect(enPages[0]?.label).toBe('Consumer Overview')
    expect(zhPages[1]?.queryKeys).toEqual(['keyword', 'status', 'appCode'])
    expect(zhPages[3]?.queryKeys).toEqual(['email', 'appCode'])
  })

  it('renders public HostedAuthPage routes (/auth/login, /auth/authorize) outside admin auth guard', async () => {
    // Force unauthenticated staff state (embedded flag disables localDevFallbackProfile + /bff/auth/me returns 401)
    ;(window as TestWujieWindow).__POWERED_BY_WUJIE__ = true
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString()
        if (url.endsWith('/bff/auth/me')) {
          return new Response('', { status: 401 })
        }
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            data: { locale: 'zh-CN', defaultLocale: 'zh-CN', pages: {}, elements: {} },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }),
    )
    renderZongrenApp('/zongren/auth/login')

    expect(await screen.findByTestId('zongren-hosted-auth')).toBeInTheDocument()
    expect(screen.getByText('登录账号')).toBeInTheDocument()
    expect(screen.queryByText('前往工作台登录')).not.toBeInTheDocument()
  })

  it('renders Consumer Overview analytics charts, standalone lang-toggle, and switches locale via tianshuLocaleHost', async () => {
    let bridgeChangeLocale: ((locale: string) => Promise<boolean>) | undefined
    const localeHost: TianshuLocaleHost = {
      getPreferredLocale: () => 'zh-CN',
      connect: (opts) => {
        bridgeChangeLocale = opts.changeLocale
        return () => {}
      },
    }
    ;(window as TestWujieWindow).$wujie = { props: { tianshuLocaleHost: localeHost } }

    const { container } = renderZongrenApp('/zongren/overview')

    await waitFor(() => {
      expect(screen.getByTestId('zongren-overview-report')).toBeInTheDocument()
      expect(container.querySelector('[data-workbench-app-id="zongren"]')).toBeInTheDocument()
      expect(screen.getByTestId('zongren-lang-toggle')).toBeInTheDocument()
      expect(screen.getByTestId('antd-chart-area')).toHaveAttribute('data-count', '9')
      expect(screen.getByTestId('antd-chart-pie')).toHaveAttribute('data-count', '2')
      expect(screen.getByTestId('antd-chart-column')).toHaveAttribute('data-count', '3')
      expect(screen.getByTestId('antd-chart-bar')).toHaveAttribute('data-count', '3')
      expect(screen.getByText('tsinghua.edu.cn')).toBeInTheDocument()
    })

    expect(screen.queryByText(/zongren\.stellar\.internal/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/jwks\.json/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/stellar:zr:sess/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/sub_type=CUSTOMER/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/smart-reader-desktop/i)).not.toBeInTheDocument()

    const overviewZhCall = recordedCalls.find((c) =>
      c.url.includes('/api/v1/zongren/admin/overview?days=14'),
    )
    expect(overviewZhCall?.acceptLanguage).toBe('zh-CN')

    fireEvent.click(screen.getByText('近 30 天'))
    await waitFor(() => {
      expect(
        recordedCalls.some((c) => c.url.includes('/api/v1/zongren/admin/overview?days=30')),
      ).toBe(true)
    })

    expect(bridgeChangeLocale).toBeDefined()
    await act(async () => {
      await bridgeChangeLocale?.('en-US')
    })

    await waitFor(() => {
      expect(screen.getByText('Growth & Activity Trend')).toBeInTheDocument()
      expect(screen.getByText('.edu Scholars')).toBeInTheDocument()
    })

    const overviewEnCall = recordedCalls.find(
      (c) => c.url.includes('/api/v1/zongren/admin/overview') && c.acceptLanguage === 'en-US',
    )
    expect(overviewEnCall).toBeDefined()

    const runtimeI18nEnCall = recordedCalls.find(
      (c) =>
        c.url.includes('/tianshu/api/v1/tianshu/i18n/runtime/pages?') &&
        c.url.includes('locale=en-US') &&
        c.url.includes('appCode=zongren'),
    )
    expect(runtimeI18nEnCall).toBeDefined()
  })

  it('registers catalog and navigates across /workbench, /customers, /client-apps, and /sessions in Wujie EmbeddedWorkbench mode', async () => {
    let attachedPort: WorkbenchPort | undefined
    const catalogUpdates: AppCatalogUpdate[] = []

    const workbenchHost: WorkbenchHost = {
      attach: (port) => {
        attachedPort = port
        return bridgeOk()
      },
      reportCatalog: (update) => {
        catalogUpdates.push(update)
        return bridgeOk()
      },
      requestNavigation: () => bridgeOk(),
    }

    ;(window as TestWujieWindow).__STELLAR_TIANQUAN_AUTH__ = {
      getTenantCode: () => 'control',
    }
    ;(window as TestWujieWindow).$wujie = {
      props: { embedded: true, workbenchHost },
    }

    const { container } = renderZongrenApp('/zongren/')

    await waitFor(() => {
      const readyCatalog = catalogUpdates.find((u) => u.status === 'ready')
      expect(readyCatalog).toBeDefined()
      expect(readyCatalog?.pages.map((p) => p.pattern)).toEqual([
        '/workbench',
        '/customers',
        '/client-apps',
        '/sessions',
      ])
    })

    expect(attachedPort).toBeDefined()
    expect(screen.queryByTestId('zongren-lang-toggle')).toBeNull()

    // Present /customers -> verify WorkspaceList + 360 drawer + freeze action
    await act(async () => {
      const res = await attachedPort!.present({
        mode: 'show',
        navigationId: 1,
        tabKey: 'tab-customers',
        target: { path: '/customers', search: '' },
        signal: new AbortController().signal,
      })
      expect(res).toEqual({ ok: true })
    })

    await waitFor(() => {
      assertUnifiedWorkspaceListRegions(container)
      expect(screen.getByText('lin@tsinghua.edu.cn')).toBeInTheDocument()
      expect(screen.getByText('ZR88001122')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('customer-detail-100001'))
    await waitFor(() => {
      expect(screen.getByText('客户 360 档案')).toBeInTheDocument()
      expect(screen.getByText('EDU_EMAIL')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('customer-toggle-status-100001'))
    await waitFor(() => {
      const patchCall = recordedCalls.find(
        (c) =>
          c.method === 'PATCH' &&
          c.url.includes('/api/v1/zongren/admin/customers/100001/status'),
      )
      expect(patchCall).toBeDefined()
      expect(patchCall?.body).toMatchObject({ status: 'SUSPENDED' })
    })

    // Present /client-apps -> verify WorkspaceList + create modal
    await act(async () => {
      const res = await attachedPort!.present({
        mode: 'show',
        navigationId: 2,
        tabKey: 'tab-clients',
        target: { path: '/client-apps', search: '' },
        signal: new AbortController().signal,
      })
      expect(res).toEqual({ ok: true })
    })

    await waitFor(() => {
      assertUnifiedWorkspaceListRegions(container)
      expect(screen.getAllByText('Smart Reader 智能学术阅读器').length).toBeGreaterThan(0)
      expect(screen.getAllByText('smart-reader-desktop').length).toBeGreaterThan(0)
    })

    fireEvent.click(screen.getByTestId('create-client-app-btn'))
    await waitFor(() => {
      expect(screen.getAllByText('新建应用').length).toBeGreaterThan(0)
    })

    // Present /sessions -> verify WorkspaceList + force revoke
    await act(async () => {
      const res = await attachedPort!.present({
        mode: 'show',
        navigationId: 3,
        tabKey: 'tab-sessions',
        target: { path: '/sessions', search: '' },
        signal: new AbortController().signal,
      })
      expect(res).toEqual({ ok: true })
    })

    await waitFor(() => {
      assertUnifiedWorkspaceListRegions(container)
      expect(screen.getByText('macbook-pro-m4')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('revoke-session-sess-mac-01'))
    await waitFor(() => {
      const revokeCall = recordedCalls.find(
        (c) =>
          c.method === 'POST' &&
          c.url.includes('/api/v1/zongren/admin/sessions/sess-mac-01/revoke'),
      )
      expect(revokeCall).toBeDefined()
    })

    const notFound = await attachedPort!.present({
      mode: 'show',
      navigationId: 4,
      tabKey: 'tab-missing',
      target: { path: '/non-existent-route', search: '' },
      signal: new AbortController().signal,
    })
    expect(notFound).toEqual({ ok: false, code: 'NOT_FOUND' })
  })

  it('unwraps zongrenApiClient envelope and throws StellarApiError on failures', async () => {
    expect(zongrenApiClient.buildUrl('/overview', { days: 14, empty: '' })).toBe(
      '/zongren/api/v1/zongren/admin/overview?days=14',
    )
    ;(window as TestWujieWindow).__STELLAR_CONFIG__ = { apiBaseUrl: '/custom-zongren/' }
    expect(zongrenApiClient.buildUrl('/client-apps')).toBe(
      '/custom-zongren/api/v1/zongren/admin/client-apps',
    )
    delete (window as TestWujieWindow).__STELLAR_CONFIG__

    const overview = await fetchZongrenOverview(14)
    expect(overview.totalCustomers).toBe(128)
    expect(
      recordedCalls.some(
        (c) =>
          c.url.includes('/api/v1/zongren/admin/overview') &&
          c.csrfHeader === '1' &&
          c.credentials === 'same-origin',
      ),
    ).toBe(true)

    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 403 })))
    await expect(zongrenApiClient.get('/client-apps')).rejects.toBeInstanceOf(StellarApiError)
  })
})
