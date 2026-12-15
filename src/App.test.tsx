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

    if (url.includes('/tianshu/api/v1/tianshu/i18n/public/bundle')) {
      return jsonResp({ pageCode: 'common', messages: {} })
    }
    if (url.includes('/api/v1/zongren/admin/overview')) {
      return jsonResp({
        totalCustomers: 128,
        activeCustomers: 124,
        suspendedCustomers: 4,
        eduVerifiedCustomers: 56,
        todayNewCustomers: 9,
        onlineDeviceSessions: 87,
        activeClientApps: 2,
        issuer: 'https://zongren.stellar.internal',
        jwksUri: '/zongren/.well-known/jwks.json',
        defaultClientId: 'smart-reader-desktop',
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
        pageSize: 20,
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

  it('renders Consumer Overview KPIs and switches zh-CN / en-US via Tianshu locale bridge', async () => {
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
      expect(screen.getAllByText('用户经营概览').length).toBeGreaterThan(0)
      expect(screen.getByText('smart-reader-desktop')).toBeInTheDocument()
      expect(screen.getByText('https://zongren.stellar.internal')).toBeInTheDocument()
    })

    const overviewZhCall = recordedCalls.find((c) => c.url.includes('/api/v1/zongren/admin/overview'))
    expect(overviewZhCall?.acceptLanguage).toBe('zh-CN')

    expect(bridgeChangeLocale).toBeDefined()
    await act(async () => {
      await bridgeChangeLocale?.('en-US')
    })

    await waitFor(() => {
      expect(screen.getByText('Consumer Identity Overview')).toBeInTheDocument()
      expect(screen.getByText('.edu Verified Scholars')).toBeInTheDocument()
    })

    const overviewEnCall = recordedCalls.find(
      (c) => c.url.includes('/api/v1/zongren/admin/overview') && c.acceptLanguage === 'en-US',
    )
    expect(overviewEnCall).toBeDefined()
  })

  it('renders Customer Directory, opens 360 identity drawer, and freezes a customer account', async () => {
    window.history.replaceState({}, '', '/zongren/customers')
    renderWorkbenchApp()

    await waitFor(() => {
      expect(screen.getByText('lin@tsinghua.edu.cn')).toBeInTheDocument()
      expect(screen.getByText('ZR88001122')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('customer-detail-100001'))

    await waitFor(() => {
      expect(screen.getByText('C 端客户 360 档案详情')).toBeInTheDocument()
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

  it('renders PKCE Client Applications and Device Sessions with force revocation', async () => {
    window.history.replaceState({}, '', '/zongren/client-apps')
    const view = renderWorkbenchApp()

    await waitFor(() => {
      expect(screen.getAllByText('Smart Reader 智能学术阅读器').length).toBeGreaterThan(0)
      expect(screen.getAllByText('smart-reader-desktop').length).toBeGreaterThan(0)
    })

    fireEvent.click(screen.getByTestId('create-client-app-btn'))
    await waitFor(() => {
      expect(screen.getAllByText('注册新消费端应用').length).toBeGreaterThan(0)
    })

    view.unmount()
    cleanup()

    window.history.replaceState({}, '', '/zongren/sessions')
    renderWorkbenchApp()

    await waitFor(() => {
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
