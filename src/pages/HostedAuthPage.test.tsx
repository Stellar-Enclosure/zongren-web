import { I18nProvider } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { App as AntdApp } from 'antd'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  bootstrapZongrenI18n,
  LOCALE_STORAGE_KEY,
  resetRemoteBundleCacheForTests,
} from '../i18n/locale'
import { HostedAuthPage } from './HostedAuthPage'

describe('HostedAuthPage', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'zh-CN')
    resetRemoteBundleCacheForTests()
    bootstrapZongrenI18n()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('completes OAuth 2.1 PKCE authorize flow via SMS OTP and redirects with code + state', async () => {
    const redirected: string[] = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {}

      if (url.includes('/api/v1/zongren/app/auth/client-meta')) {
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            message: 'OK',
            data: {
              clientId: 'smart-reader-desktop',
              appCode: 'smart-reader',
              appNameZh: 'Smart Reader 智能学术阅读器',
              appNameEn: 'Smart Reader',
              allowedChannels: 'desktop,web,mobile',
              defaultMaxDevices: 2,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/api/v1/zongren/app/auth/send-otp')) {
        expect(body.channel).toBe('SMS')
        expect(body.phone).toBe('13800138001')
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            message: '短信验证码已提交发送',
            data: {
              channel: 'SMS',
              destination: '+8613800138001',
              purpose: 'LOGIN',
              expiresIn: 300,
              cooldownSec: 60,
              isEduEmail: false,
              eduDomain: '',
              deliveryStatus: 'SANDBOXED',
              sandboxed: true,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/api/v1/zongren/app/auth/login-otp')) {
        expect(body.phone).toBe('13800138001')
        expect(body.otpCode).toBe('654321')
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            message: '登录成功',
            data: {
              accessToken: 'cust-jwt-token',
              refreshToken: 'cust-refresh-token',
              tokenType: 'Bearer',
              expiresIn: 1800,
              refreshExpiresIn: 2592000,
              sessionId: 'sess-1',
              maxOnlineDevices: 2,
              customer: {
                id: 1001,
                tenantId: 1,
                customerNo: 'ZR001',
                phoneE164: '+8613800138001',
                phoneVerified: true,
                nickname: '用户8001',
                avatarUrl: '',
                locale: 'zh-CN',
                eduVerified: false,
                eduDomain: '',
                passwordConfigured: false,
                registerAppCode: 'smart-reader',
                registerSource: 'MOBILE_OTP',
                status: 'ACTIVE',
                createdAt: '2026-12-17T00:00:00Z',
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/oauth2/authorize')) {
        const headers = new Headers(init?.headers)
        expect(headers.get('Authorization')).toBe('Bearer cust-jwt-token')
        expect(body.clientId).toBe('smart-reader-desktop')
        expect(body.codeChallenge).toBe('pkce-challenge-xyz')
        return new Response(
          JSON.stringify({
            code: 'zrc_test_code_123',
            redirectUri: 'http://127.0.0.1:41234/cb',
            state: 'st-42',
            expiresIn: 300,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response('Not Found', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <I18nProvider>
        <AntdApp>
          <MemoryRouter
            initialEntries={[
              '/auth/authorize?client_id=smart-reader-desktop&redirect_uri=http%3A%2F%2F127.0.0.1%3A41234%2Fcb&code_challenge=pkce-challenge-xyz&code_challenge_method=S256&state=st-42',
            ]}
          >
            <Routes>
              <Route
                path="/auth/authorize"
                element={<HostedAuthPage mode="authorize" onRedirect={(u) => redirected.push(u)} />}
              />
            </Routes>
          </MemoryRouter>
        </AntdApp>
      </I18nProvider>,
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

    const codeInput = screen.getByPlaceholderText('6 位数字验证码')
    fireEvent.change(codeInput, { target: { value: '654321' } })
    fireEvent.click(screen.getByTestId('hosted-auth-submit-btn'))

    await waitFor(() => {
      expect(redirected).toEqual(['http://127.0.0.1:41234/cb?code=zrc_test_code_123&state=st-42'])
    })
  })
})
