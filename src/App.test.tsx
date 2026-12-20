import { I18nProvider } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { resetZongrenAuthForTests } from './auth/zongrenAuth'
import {
  bootstrapZongrenI18n,
  LOCALE_STORAGE_KEY,
  resetRemoteBundleCacheForTests,
} from './i18n/locale'
import type { TianshuLocaleHost } from './runtimeConfig'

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

interface RecordedCall {
  readonly url: string
  readonly method: string
  readonly acceptLanguage: string | null
  readonly body: unknown
}

function createFetchMock(recorded: RecordedCall[]) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const method = (init?.method ?? 'GET').toUpperCase()
    const headers = new Headers(init?.headers)
    const acceptLanguage = headers.get('Accept-Language')
    const rawBody = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    recorded.push({ url, method, acceptLanguage, body: rawBody })

    const jsonResp = (data: unknown) =>
      new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })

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

function renderWorkbenchApp() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <I18nProvider>
      <QueryClientProvider client={qc}>
        <App />
      </QueryClientProvider>
    </I18nProvider>,
  )
}

function assertUnifiedWorkspaceListRegions(container: HTMLElement) {
  expect(container.querySelector('.se-tl-page')).not.toBeNull()
  expect(container.querySelector('[data-region="query"]')).not.toBeNull()
  expect(container.querySelector('[data-region="toolbar"]')).not.toBeNull()
  expect(container.querySelector('[data-region="pagination"]')).not.toBeNull()
  expect(container.querySelector('[data-region="table"]')).not.toBeNull()
  expect(container.querySelector('[data-workspace-table="true"]')).not.toBeNull()
}

describe('Zongren Admin Workbench', () => {
  let recordedCalls: RecordedCall[] = []

  beforeEach(() => {
    recordedCalls = []
    window.localStorage.clear()
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'zh-CN')
    delete window.$wujie
    resetZongrenAuthForTests()
    resetRemoteBundleCacheForTests()
    bootstrapZongrenI18n()
    vi.stubGlobal('fetch', createFetchMock(recordedCalls))
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    delete window.$wujie
  })

  it('renders Consumer Overview analytics charts without exposing internal integration details and switches locale', async () => {
    window.history.replaceState({}, '', '/zongren/overview')
    let bridgeChangeLocale: ((locale: string) => Promise<boolean>) | undefined
    const localeHost: TianshuLocaleHost = {
      getPreferredLocale: () => 'zh-CN',
      connect: (opts) => {
        bridgeChangeLocale = opts.changeLocale
        return () => {}
      },
    }
    window.$wujie = { props: { tianshuLocaleHost: localeHost } }

    renderWorkbenchApp()

    await waitFor(() => {
      expect(screen.getByTestId('zongren-overview-report')).toBeInTheDocument()
      expect(screen.getByTestId('antd-chart-area')).toHaveAttribute('data-count', '9')
      expect(screen.getByTestId('antd-chart-pie')).toHaveAttribute('data-count', '2')
      expect(screen.getByTestId('antd-chart-column')).toHaveAttribute('data-count', '3')
      expect(screen.getByTestId('antd-chart-bar')).toHaveAttribute('data-count', '3')
      expect(screen.getByText('tsinghua.edu.cn')).toBeInTheDocument()
    })

    // Ensure zero sensitive internal integration / protocol cheat-sheet text is leaked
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

  it('renders Customer Directory via unified WorkspaceList + WorkspaceTable, opens 360 drawer, and freezes customer', async () => {
    window.history.replaceState({}, '', '/zongren/customers')
    const { container } = renderWorkbenchApp()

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
  })

  it('renders Client Applications and Device Sessions via unified WorkspaceList + WorkspaceTable with actions', async () => {
    window.history.replaceState({}, '', '/zongren/client-apps')
    const view = renderWorkbenchApp()

    await waitFor(() => {
      assertUnifiedWorkspaceListRegions(view.container)
      expect(screen.getAllByText('Smart Reader 智能学术阅读器').length).toBeGreaterThan(0)
      expect(screen.getAllByText('smart-reader-desktop').length).toBeGreaterThan(0)
    })

    fireEvent.click(screen.getByTestId('create-client-app-btn'))
    await waitFor(() => {
      expect(screen.getAllByText('新建应用').length).toBeGreaterThan(0)
    })

    view.unmount()
    cleanup()

    window.history.replaceState({}, '', '/zongren/sessions')
    const sessionsView = renderWorkbenchApp()

    await waitFor(() => {
      assertUnifiedWorkspaceListRegions(sessionsView.container)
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
  })
})
