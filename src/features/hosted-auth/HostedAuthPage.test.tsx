import {
  I18nProvider,
  TIANQUAN_TOKEN_KEY,
  TIANSHU_LOCALE_STORAGE_KEY,
  type StellarWindowRuntimeConfig,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { zongrenI18n } from '../../i18n'
import { HostedAuthPage, type HostedAuthMode } from './HostedAuthPage'

interface TestWindowWithConfig extends Window {
  __STELLAR_CONFIG__?: StellarWindowRuntimeConfig
}

const SMART_READER_META = {
  clientId: 'smart-reader-desktop',
  appCode: 'smart-reader',
  appNameZh: 'Smart Reader 智能学术阅读器',
  appNameEn: 'Smart Reader',
  allowedChannels: 'desktop,web,mobile',
  defaultMaxDevices: 2,
}

function jsonEnvelope(data: unknown, status = 200) {
  return new Response(
    JSON.stringify({
      success: true,
      code: status,
      message: 'OK',
      data,
    }),
    { status, headers: { 'Content-Type': 'application/json' } },
  )
}

function renderHostedAuth(
  initialEntry: string,
  routePath: string,
  mode: HostedAuthMode,
  onRedirect?: (targetUrl: string) => void,
) {
  return render(
    <I18nProvider>
      <AntdApp>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route
              path={routePath}
              element={<HostedAuthPage mode={mode} onRedirect={onRedirect} />}
            />
          </Routes>
        </MemoryRouter>
      </AntdApp>
    </I18nProvider>,
  )
}

describe('HostedAuthPage (Tianquan OAuth 2.1 PKCE redirect flow)', () => {
  beforeEach(async () => {
    window.localStorage.clear()
    window.localStorage.setItem(TIANSHU_LOCALE_STORAGE_KEY, 'zh-CN')
    // Even if a staff token and Zongren runtime apiBaseUrl exist, ToC auth MUST target /tianquan/oauth2/customer without leaking staff credentials!
    window.localStorage.setItem(TIANQUAN_TOKEN_KEY, 'staff-token-must-not-leak')
    ;(window as TestWindowWithConfig).__STELLAR_CONFIG__ = { apiBaseUrl: '/zongren/' }
    zongrenI18n.resetForTest()
    await zongrenI18n.ensureInitialized()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    delete (window as TestWindowWithConfig).__STELLAR_CONFIG__
  })

  it('completes SAS ?oauth2_authorize=/tianquan/oauth2/authorize?... flow by extracting embedded params, authenticating at /tianquan/oauth2/customer, and redirecting back to SAS', async () => {
    const redirected: string[] = []
    const sasAuthorizeUrl =
      '/tianquan/oauth2/authorize?response_type=code&client_id=smart-reader-desktop&redirect_uri=http%3A%2F%2F127.0.0.1%3A43110%2Fcallback&code_challenge=pkce-s256-challenge&code_challenge_method=S256&state=st-99&channel=desktop&device_id=macbook-pro-01'

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      const headers = new Headers(init?.headers)
      const body =
        typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {}

      if (url.includes('/tianshu/api/v1/tianshu/i18n/runtime/pages')) {
        return jsonEnvelope({ locale: 'zh-CN', defaultLocale: 'zh-CN', pages: {}, elements: {} })
      }

      expect(headers.get('Authorization')).toBeNull()
      expect(init?.credentials).toBe('same-origin')
      expect(headers.get('Accept-Language')).toBe('zh-CN')

      if (url === '/tianquan/oauth2/customer/client-meta?clientId=smart-reader-desktop') {
        return jsonEnvelope(SMART_READER_META)
      }
      if (url === '/tianquan/oauth2/customer/send-otp') {
        expect(body).toMatchObject({
          channel: 'EMAIL',
          email: 'reader@tsinghua.edu.cn',
          purpose: 'LOGIN',
          appCode: 'smart-reader',
          locale: 'zh-CN',
        })
        return jsonEnvelope({
          channel: 'EMAIL',
          destination: 'reader@tsinghua.edu.cn',
          email: 'reader@tsinghua.edu.cn',
          purpose: 'LOGIN',
          expiresIn: 300,
          cooldownSec: 60,
          isEduEmail: true,
          eduDomain: 'tsinghua.edu.cn',
          deliveryStatus: 'SANDBOXED',
          sandboxed: true,
          debugOtpCode: null,
        })
      }
      if (url === '/tianquan/oauth2/customer/login-otp') {
        expect(body).toEqual({
          email: 'reader@tsinghua.edu.cn',
          otpCode: '123456',
          appCode: 'smart-reader',
          channel: 'desktop',
          deviceId: 'macbook-pro-01',
        })
        return jsonEnvelope({
          authenticated: true,
          customerId: 1001,
          email: 'reader@tsinghua.edu.cn',
          phone: null,
          nickname: 'Prof. Lin',
          eduVerified: true,
          appCode: 'smart-reader',
        })
      }
      return new Response('Unexpected URL: ' + url, { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    renderHostedAuth(
      `/auth/login?oauth2_authorize=${encodeURIComponent(sasAuthorizeUrl)}`,
      '/auth/login',
      'login',
      (target) => redirected.push(target),
    )

    await waitFor(() => {
      expect(screen.getByText('Smart Reader 智能学术阅读器')).toBeInTheDocument()
    })

    fireEvent.change(screen.getByPlaceholderText('name@example.com'), {
      target: { value: 'reader@tsinghua.edu.cn' },
    })
    fireEvent.click(screen.getByTestId('hosted-send-otp-btn'))

    await waitFor(() => {
      expect(screen.getByText('验证码已投递至传舍消息沙箱')).toBeInTheDocument()
    })

    fireEvent.change(screen.getByPlaceholderText('6 位数字验证码'), {
      target: { value: '123456' },
    })
    fireEvent.click(screen.getByTestId('hosted-auth-submit-btn'))

    await waitFor(() => {
      expect(redirected).toEqual([sasAuthorizeUrl])
    })
    expect(
      fetchMock.mock.calls.some(([u]) => String(u).includes('/zongren/oauth2/authorize')),
    ).toBe(false)
  })

  it('constructs and redirects to /tianquan/oauth2/authorize?... when entered with direct PKCE query params', async () => {
    const redirected: string[] = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      const headers = new Headers(init?.headers)
      const body =
        typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {}

      if (url.includes('/tianshu/api/v1/tianshu/i18n/runtime/pages')) {
        return jsonEnvelope({ locale: 'zh-CN', defaultLocale: 'zh-CN', pages: {}, elements: {} })
      }

      expect(headers.get('Authorization')).toBeNull()
      expect(init?.credentials).toBe('same-origin')

      if (url === '/tianquan/oauth2/customer/client-meta?clientId=smart-reader-desktop') {
        return jsonEnvelope(SMART_READER_META)
      }
      if (url === '/tianquan/oauth2/customer/send-otp') {
        expect(body.channel).toBe('SMS')
        expect(body.phone).toBe('13800138001')
        return jsonEnvelope({
          channel: 'SMS',
          destination: '+8613800138001',
          email: null,
          purpose: 'LOGIN',
          expiresIn: 300,
          cooldownSec: 60,
          isEduEmail: false,
          eduDomain: '',
          deliveryStatus: 'SANDBOXED',
          sandboxed: true,
        })
      }
      if (url === '/tianquan/oauth2/customer/login-otp') {
        expect(body.phone).toBe('13800138001')
        expect(body.otpCode).toBe('654321')
        expect(body.appCode).toBe('smart-reader')
        return jsonEnvelope({
          authenticated: true,
          customerId: 1002,
          email: null,
          phone: '+8613800138001',
          nickname: '用户8001',
          eduVerified: false,
          appCode: 'smart-reader',
        })
      }
      return new Response('Not Found', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    renderHostedAuth(
      '/auth/authorize?client_id=smart-reader-desktop&redirect_uri=http%3A%2F%2F127.0.0.1%3A43110%2Fcallback&code_challenge=pkce-challenge-xyz&state=st-42',
      '/auth/authorize',
      'authorize',
      (target) => redirected.push(target),
    )

    await waitFor(() => {
      expect(screen.getByText('Smart Reader 智能学术阅读器')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('tab', { name: '手机验证码' }))

    const phoneInput = await screen.findByPlaceholderText('+86 13800138000')
    fireEvent.change(phoneInput, { target: { value: '13800138001' } })

    fireEvent.click(screen.getByTestId('hosted-send-otp-btn'))
    await waitFor(() => {
      expect(screen.getByText('验证码已投递至传舍消息沙箱')).toBeInTheDocument()
    })

    fireEvent.change(screen.getByPlaceholderText('6 位数字验证码'), {
      target: { value: '654321' },
    })
    fireEvent.click(screen.getByTestId('hosted-auth-submit-btn'))

    await waitFor(() => {
      expect(redirected).toHaveLength(1)
    })

    const parsedRedirect = new URL(redirected[0]!, 'https://stellar.internal')
    expect(parsedRedirect.origin).toBe('https://stellar.internal')
    expect(parsedRedirect.pathname).toBe('/tianquan/oauth2/authorize')
    expect(parsedRedirect.searchParams.get('response_type')).toBe('code')
    expect(parsedRedirect.searchParams.get('client_id')).toBe('smart-reader-desktop')
    expect(parsedRedirect.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:43110/callback')
    expect(parsedRedirect.searchParams.get('code_challenge')).toBe('pkce-challenge-xyz')
    expect(parsedRedirect.searchParams.get('code_challenge_method')).toBe('S256')
    expect(parsedRedirect.searchParams.get('state')).toBe('st-42')
  })

  it('blocks open-redirect attempts in oauth2_authorize across external, protocol-relative, and path-traversal URLs', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url.includes('/tianshu/api/v1/tianshu/i18n/runtime/pages')) {
        return jsonEnvelope({ locale: 'zh-CN', defaultLocale: 'zh-CN', pages: {}, elements: {} })
      }
      return new Response('Not Found', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const maliciousTargets = [
      'https://evil.example.com/tianquan/oauth2/authorize?client_id=smart-reader-desktop',
      '//evil.example.com/tianquan/oauth2/authorize?client_id=smart-reader-desktop',
      '/tianquan/oauth2/authorize/../../evil?client_id=smart-reader-desktop',
      '/tianquan/oauth2/authorize.evil.com?client_id=smart-reader-desktop',
    ]

    for (const evilTarget of maliciousTargets) {
      for (const [routePath, mode] of [
        ['/auth/login', 'login'],
        ['/auth/authorize', 'authorize'],
      ] as const) {
        const redirected: string[] = []
        const { unmount } = renderHostedAuth(
          `${routePath}?oauth2_authorize=${encodeURIComponent(evilTarget)}`,
          routePath,
          mode,
          (target) => redirected.push(target),
        )

        expect(screen.getByText('非法的 OAuth2 授权跳转地址')).toBeInTheDocument()
        expect(screen.queryByTestId('hosted-auth-submit-btn')).toBeNull()
        expect(redirected).toEqual([])
        expect(
          fetchMock.mock.calls.some(([u]) => String(u).includes('/tianquan/oauth2/customer')),
        ).toBe(false)
        unmount()
      }
    }

    const { unmount } = renderHostedAuth('/auth/authorize', '/auth/authorize', 'authorize')
    expect(screen.getByText('缺少有效的 OAuth2 PKCE 授权参数')).toBeInTheDocument()
    unmount()
  })

  it('supports standalone registration with .edu academic verification badge confirmation state', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      const body =
        typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {}

      if (url === '/tianquan/oauth2/customer/send-otp') {
        expect(body).toMatchObject({
          channel: 'EMAIL',
          email: 'scholar@mit.edu',
          purpose: 'REGISTER',
          locale: 'zh-CN',
        })
        return jsonEnvelope({
          channel: 'EMAIL',
          destination: 'scholar@mit.edu',
          email: 'scholar@mit.edu',
          purpose: 'REGISTER',
          expiresIn: 300,
          cooldownSec: 60,
          isEduEmail: true,
          eduDomain: 'mit.edu',
          deliveryStatus: 'DELIVERED',
          sandboxed: false,
          debugOtpCode: '889900',
        })
      }
      if (url === '/tianquan/oauth2/customer/register') {
        expect(body).toMatchObject({
          email: 'scholar@mit.edu',
          otpCode: '889900',
          nickname: 'Dr. Chen',
          password: 'StrongPassword123',
          channel: 'web',
          locale: 'zh-CN',
        })
        return jsonEnvelope({
          authenticated: true,
          customerId: 2001,
          email: 'scholar@mit.edu',
          phone: null,
          nickname: 'Dr. Chen',
          eduVerified: true,
          appCode: 'smart-reader',
        })
      }
      return new Response('Not Found', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    renderHostedAuth('/auth/register', '/auth/register', 'register')

    fireEvent.change(screen.getByPlaceholderText('name@example.com'), {
      target: { value: 'scholar@mit.edu' },
    })
    fireEvent.click(screen.getByTestId('hosted-send-otp-btn'))

    await waitFor(() => {
      expect(screen.getByText('调试验证码： 889900')).toBeInTheDocument()
    })

    fireEvent.change(screen.getByPlaceholderText('6 位数字验证码'), {
      target: { value: '889900' },
    })
    fireEvent.change(screen.getByPlaceholderText('显示名称'), {
      target: { value: 'Dr. Chen' },
    })
    fireEvent.change(screen.getByPlaceholderText('至少 8 位字符'), {
      target: { value: 'StrongPassword123' },
    })
    fireEvent.click(screen.getByTestId('hosted-auth-submit-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('zongren-hosted-auth-done')).toBeInTheDocument()
    })
    expect(screen.getByText('Dr. Chen')).toBeInTheDocument()
    expect(screen.getByText('scholar@mit.edu')).toBeInTheDocument()
    expect(screen.getByTestId('hosted-auth-edu-badge')).toHaveTextContent('.edu')
  })

  it('supports password reset and subsequent password login while preserving OAuth 2.1 redirect target', async () => {
    const redirected: string[] = []
    const sasAuthorizeUrl =
      '/tianquan/oauth2/authorize?response_type=code&client_id=smart-reader-desktop&redirect_uri=smartreader%3A%2F%2Fauth%2Fcallback&code_challenge=pkce-native-123&code_challenge_method=S256&state=native-st-1'

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      const body =
        typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {}

      if (url === '/tianquan/oauth2/customer/client-meta?clientId=smart-reader-desktop') {
        return jsonEnvelope(SMART_READER_META)
      }
      if (url === '/tianquan/oauth2/customer/send-otp') {
        expect(body).toMatchObject({
          channel: 'EMAIL',
          email: 'user@example.com',
          purpose: 'RESET_PASSWORD',
          appCode: 'smart-reader',
        })
        return jsonEnvelope({
          channel: 'EMAIL',
          destination: 'user@example.com',
          email: 'user@example.com',
          purpose: 'RESET_PASSWORD',
          expiresIn: 300,
          cooldownSec: 60,
          isEduEmail: false,
          eduDomain: '',
          deliveryStatus: 'SANDBOXED',
          sandboxed: true,
        })
      }
      if (url === '/tianquan/oauth2/customer/reset-password') {
        expect(body).toEqual({
          channel: 'EMAIL',
          email: 'user@example.com',
          otpCode: '334455',
          newPassword: 'UpdatedPassword!9',
        })
        return jsonEnvelope(null)
      }
      if (url === '/tianquan/oauth2/customer/login') {
        expect(body).toMatchObject({
          identifier: 'user@example.com',
          password: 'UpdatedPassword!9',
          appCode: 'smart-reader',
          channel: 'web',
        })
        return jsonEnvelope({
          authenticated: true,
          customerId: 3001,
          email: 'user@example.com',
          phone: null,
          nickname: 'Reader User',
          eduVerified: false,
          appCode: 'smart-reader',
        })
      }
      return new Response('Not Found', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    renderHostedAuth(
      `/auth/login?oauth2_authorize=${encodeURIComponent(sasAuthorizeUrl)}`,
      '/auth/login',
      'login',
      (target) => redirected.push(target),
    )

    await waitFor(() => {
      expect(screen.getByText('Smart Reader 智能学术阅读器')).toBeInTheDocument()
    })

    // Switch to Reset Password view
    fireEvent.click(screen.getByRole('button', { name: '忘记密码' }))

    fireEvent.change(screen.getByPlaceholderText('name@example.com'), {
      target: { value: 'user@example.com' },
    })
    fireEvent.click(screen.getByTestId('hosted-send-otp-btn'))

    await waitFor(() => {
      expect(screen.getByText('验证码已投递至传舍消息沙箱')).toBeInTheDocument()
    })

    fireEvent.change(screen.getByPlaceholderText('6 位数字验证码'), {
      target: { value: '334455' },
    })
    fireEvent.change(screen.getByPlaceholderText('至少 8 位字符'), {
      target: { value: 'UpdatedPassword!9' },
    })
    fireEvent.click(screen.getByTestId('hosted-auth-submit-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('zongren-hosted-auth-reset-done')).toBeInTheDocument()
    })

    // Return to sign-in view and log in with the new password
    fireEvent.click(screen.getByRole('button', { name: '返回登录' }))
    fireEvent.click(screen.getByRole('tab', { name: '密码登录' }))

    const identifierInput = await screen.findByPlaceholderText('输入已绑定邮箱或手机号')
    fireEvent.change(identifierInput, { target: { value: 'user@example.com' } })
    fireEvent.change(screen.getByPlaceholderText('请输入密码'), {
      target: { value: 'UpdatedPassword!9' },
    })
    fireEvent.click(screen.getByTestId('hosted-auth-submit-btn'))

    await waitFor(() => {
      expect(redirected).toEqual([sasAuthorizeUrl])
    })
  })
})
