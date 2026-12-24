import {
  LockOutlined,
  MailOutlined,
  MobileOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons'
import {
  normalizePlatformLocale,
  usePlatformLocale,
  useT,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Divider,
  Form,
  Input,
  Result,
  Segmented,
  Space,
  Tabs,
  Tag,
  Typography,
} from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { zongrenI18n } from '../../i18n'
import {
  authorizePkceCode,
  fetchPublicClientMeta,
  loginPublicOtp,
  loginPublicPassword,
  registerPublicAccount,
  resetPublicPassword,
  sendPublicOtp,
  type PublicAuthTokenResponse,
  type PublicClientMetaDto,
} from './publicAuthApi'

export type HostedAuthMode = 'authorize' | 'login' | 'register' | 'reset'
type LoginMethod = 'emailOtp' | 'smsOtp' | 'password'
type ContactChannel = 'EMAIL' | 'SMS'

export interface HostedAuthPageProps {
  readonly mode: HostedAuthMode
  readonly onRedirect?: (targetUrl: string) => void
}

function getOrCreateBrowserDeviceId(): string {
  const storageKey = 'stellar.zongren.web.device_id'
  try {
    const existing = window.localStorage.getItem(storageKey)
    if (existing && existing.trim()) return existing.trim()
    const created = `web-${Math.random().toString(36).slice(2, 10)}`
    window.localStorage.setItem(storageKey, created)
    return created
  } catch {
    return 'web-browser'
  }
}

function buildCallbackUrl(redirectUri: string, code: string, state?: string | null): string {
  const sep = redirectUri.includes('?') ? '&' : '?'
  const params = new URLSearchParams({ code })
  if (state) params.set('state', state)
  return `${redirectUri}${sep}${params.toString()}`
}

export function HostedAuthPage({ mode, onRedirect }: HostedAuthPageProps) {
  const t = useT('zongren.auth')
  const { isEn, locale, toggleLocale } = usePlatformLocale()
  const { message } = AntdApp.useApp()
  const [searchParams] = useSearchParams()

  const clientId = searchParams.get('client_id') ?? ''
  const redirectUri = searchParams.get('redirect_uri') ?? ''
  const codeChallenge = searchParams.get('code_challenge') ?? ''
  const codeChallengeMethod = searchParams.get('code_challenge_method') ?? 'S256'
  const state = searchParams.get('state') ?? ''
  const scope = searchParams.get('scope') ?? 'openid profile email phone'
  const channelParam = searchParams.get('channel') ?? 'web'
  const deviceIdParam = searchParams.get('device_id') ?? ''
  const isPkceFlow = mode === 'authorize' && Boolean(clientId && redirectUri && codeChallenge)

  const [view, setView] = useState<'login' | 'register' | 'reset'>(
    mode === 'register' ? 'register' : mode === 'reset' ? 'reset' : 'login',
  )
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('emailOtp')
  const [contactChannel, setContactChannel] = useState<ContactChannel>('EMAIL')
  const [clientMeta, setClientMeta] = useState<PublicClientMetaDto | null>(null)
  const [clientError, setClientError] = useState<string>('')
  const [submitting, setSubmitting] = useState(false)
  const [sendingOtp, setSendingOtp] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [otpHint, setOtpHint] = useState<string>('')
  const [completedAuth, setCompletedAuth] = useState<PublicAuthTokenResponse | null>(null)
  const [resetDone, setResetDone] = useState(false)
  const [errorBanner, setErrorBanner] = useState<string>('')
  const [form] = Form.useForm<Record<string, string>>()

  useEffect(() => {
    const requestedLocale = searchParams.get('locale')
    if (requestedLocale && normalizePlatformLocale(requestedLocale) !== locale) {
      void zongrenI18n.setLocale(requestedLocale)
    }
  }, [locale, searchParams])

  useEffect(() => {
    if (!clientId) return
    const controller = new AbortController()
    fetchPublicClientMeta(clientId, controller.signal)
      .then((meta) => {
        setClientMeta(meta)
        setClientError('')
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setClientMeta(null)
        setClientError(err instanceof Error ? err.message : t('invalidClient'))
      })
    return () => controller.abort()
  }, [clientId, t])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const appCode = clientMeta?.appCode ?? 'smart-reader'
  const appDisplayName = useMemo(() => {
    if (!clientMeta) return ''
    return isEn ? clientMeta.appNameEn || clientMeta.appNameZh : clientMeta.appNameZh
  }, [clientMeta, isEn])

  const activeOtpChannel: ContactChannel =
    view === 'login' ? (loginMethod === 'smsOtp' ? 'SMS' : 'EMAIL') : contactChannel

  const handleSendOtp = async () => {
    setErrorBanner('')
    setOtpHint('')
    const targetField = activeOtpChannel === 'SMS' ? 'phone' : 'email'
    const rawValue = (form.getFieldValue(targetField) as string | undefined)?.trim() ?? ''
    if (!rawValue) {
      setErrorBanner(activeOtpChannel === 'SMS' ? t('phoneRequired') : t('emailRequired'))
      return
    }
    setSendingOtp(true)
    try {
      const purpose =
        view === 'register' ? 'REGISTER' : view === 'reset' ? 'RESET_PASSWORD' : 'LOGIN'
      const res = await sendPublicOtp({
        channel: activeOtpChannel,
        email: activeOtpChannel === 'EMAIL' ? rawValue : undefined,
        phone: activeOtpChannel === 'SMS' ? rawValue : undefined,
        purpose,
        appCode,
        locale,
      })
      setCooldown(res.cooldownSec > 0 ? res.cooldownSec : 60)
      if (res.debugOtpCode) {
        setOtpHint(`${t('devCodePrefix')} ${res.debugOtpCode}`)
      } else if (res.sandboxed) {
        setOtpHint(t('sandboxOtpNotice'))
      } else {
        setOtpHint(activeOtpChannel === 'SMS' ? t('smsOtpSent') : t('emailOtpSent'))
      }
      void message.success(activeOtpChannel === 'SMS' ? t('smsOtpSent') : t('emailOtpSent'))
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : t('requestFailed'))
    } finally {
      setSendingOtp(false)
    }
  }

  const finishAuthSuccess = async (authResp: PublicAuthTokenResponse) => {
    if (isPkceFlow) {
      const authz = await authorizePkceCode(authResp.accessToken, {
        clientId,
        redirectUri,
        codeChallenge,
        codeChallengeMethod,
        state: state || undefined,
        scope,
        channel: channelParam,
        deviceId: deviceIdParam || getOrCreateBrowserDeviceId(),
      })
      const targetUrl = buildCallbackUrl(authz.redirectUri, authz.code, authz.state)
      if (onRedirect) {
        onRedirect(targetUrl)
      } else {
        window.location.assign(targetUrl)
      }
      return
    }
    setCompletedAuth(authResp)
  }

  const handleSubmit = async (values: Record<string, string>) => {
    setErrorBanner('')
    setSubmitting(true)
    const deviceId = deviceIdParam || getOrCreateBrowserDeviceId()
    try {
      if (view === 'reset') {
        await resetPublicPassword({
          channel: contactChannel,
          email: contactChannel === 'EMAIL' ? values.email?.trim() : undefined,
          phone: contactChannel === 'SMS' ? values.phone?.trim() : undefined,
          otpCode: values.otpCode?.trim() ?? '',
          newPassword: values.newPassword ?? '',
        })
        setResetDone(true)
        void message.success(t('resetSuccess'))
        return
      }
      if (view === 'register') {
        const res = await registerPublicAccount({
          email: contactChannel === 'EMAIL' ? values.email?.trim() : undefined,
          phone: contactChannel === 'SMS' ? values.phone?.trim() : undefined,
          otpCode: values.otpCode?.trim() ?? '',
          password: values.password?.trim() || undefined,
          nickname: values.nickname?.trim() || undefined,
          appCode,
          channel: channelParam,
          deviceId,
          locale,
        })
        await finishAuthSuccess(res)
        return
      }
      if (loginMethod === 'password') {
        const res = await loginPublicPassword({
          identifier: values.identifier?.trim() ?? '',
          password: values.password ?? '',
          appCode,
          channel: channelParam,
          deviceId,
        })
        await finishAuthSuccess(res)
        return
      }
      const res = await loginPublicOtp({
        email: loginMethod === 'emailOtp' ? values.email?.trim() : undefined,
        phone: loginMethod === 'smsOtp' ? values.phone?.trim() : undefined,
        otpCode: values.otpCode?.trim() ?? '',
        appCode,
        channel: channelParam,
        deviceId,
      })
      await finishAuthSuccess(res)
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : t('requestFailed'))
    } finally {
      setSubmitting(false)
    }
  }

  const switchView = (nextView: 'login' | 'register' | 'reset') => {
    setView(nextView)
    setErrorBanner('')
    setOtpHint('')
    setResetDone(false)
    form.resetFields(['otpCode', 'password', 'newPassword'])
  }

  if (mode === 'authorize' && (!clientId || !redirectUri || !codeChallenge)) {
    return (
      <div
        data-testid="zongren-hosted-auth"
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          background: '#f5f7fa',
        }}
      >
        <Result status="warning" title={t('invalidAuthorizeParams')} />
      </div>
    )
  }

  if (completedAuth) {
    return (
      <div
        data-testid="zongren-hosted-auth-done"
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          background: '#f5f7fa',
        }}
      >
        <Card style={{ width: '100%', maxWidth: 440 }}>
          <Result
            status="success"
            title={t('signedInTitle')}
            subTitle={
              completedAuth.customer.email ||
              completedAuth.customer.phoneE164 ||
              completedAuth.customer.nickname
            }
          />
        </Card>
      </div>
    )
  }

  if (resetDone) {
    return (
      <div
        data-testid="zongren-hosted-auth-reset-done"
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          background: '#f5f7fa',
        }}
      >
        <Card style={{ width: '100%', maxWidth: 440 }}>
          <Result
            status="success"
            title={t('resetSuccess')}
            extra={
              <Button type="primary" onClick={() => switchView('login')}>
                {t('backToSignIn')}
              </Button>
            }
          />
        </Card>
      </div>
    )
  }

  return (
    <div
      data-testid="zongren-hosted-auth"
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        background: 'linear-gradient(180deg, #f5f7fa 0%, #eef2f8 100%)',
      }}
    >
      <Card
        style={{ width: '100%', maxWidth: 440, boxShadow: '0 8px 28px rgba(15, 23, 42, 0.08)' }}
        title={
          <Space size={8}>
            <Typography.Text strong style={{ fontSize: 16 }}>
              {view === 'register'
                ? t('registerTitle')
                : view === 'reset'
                  ? t('resetTitle')
                  : t('signInTitle')}
            </Typography.Text>
            {appDisplayName ? <Tag color="geekblue">{appDisplayName}</Tag> : null}
          </Space>
        }
        extra={
          <Button type="text" size="small" onClick={toggleLocale}>
            {isEn ? '中文' : 'EN'}
          </Button>
        }
      >
        {clientError ? (
          <Alert type="error" showIcon title={clientError} style={{ marginBottom: 16 }} />
        ) : null}
        {errorBanner ? (
          <Alert type="error" showIcon title={errorBanner} style={{ marginBottom: 16 }} />
        ) : null}
        {otpHint ? (
          <Alert type="info" showIcon title={otpHint} style={{ marginBottom: 16 }} />
        ) : null}

        {view === 'login' ? (
          <Tabs
            activeKey={loginMethod}
            onChange={(key) => {
              setLoginMethod(key as LoginMethod)
              setErrorBanner('')
              setOtpHint('')
            }}
            items={[
              { key: 'emailOtp', label: t('tabEmailOtp') },
              { key: 'smsOtp', label: t('tabSmsOtp') },
              { key: 'password', label: t('tabPassword') },
            ]}
          />
        ) : (
          <div style={{ marginBottom: 16 }}>
            <Segmented
              block
              value={contactChannel}
              onChange={(val) => {
                setContactChannel(val as ContactChannel)
                setErrorBanner('')
                setOtpHint('')
              }}
              options={[
                { label: t('channelEmail'), value: 'EMAIL' },
                { label: t('channelSms'), value: 'SMS' },
              ]}
            />
          </div>
        )}

        <Form form={form} layout="vertical" onFinish={(vals) => void handleSubmit(vals)}>
          {view === 'login' && loginMethod === 'password' ? (
            <>
              <Form.Item
                name="identifier"
                label={t('identifierLabel')}
                rules={[{ required: true, message: t('identifierRequired') }]}
              >
                <Input
                  prefix={<MailOutlined />}
                  placeholder={t('identifierPlaceholder')}
                  autoComplete="username"
                />
              </Form.Item>
              <Form.Item
                name="password"
                label={t('passwordLabel')}
                rules={[{ required: true, message: t('passwordRequired') }]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder={t('passwordPlaceholder')}
                  autoComplete="current-password"
                />
              </Form.Item>
            </>
          ) : (
            <>
              {activeOtpChannel === 'SMS' ? (
                <Form.Item
                  name="phone"
                  label={t('phoneLabel')}
                  rules={[{ required: true, message: t('phoneRequired') }]}
                >
                  <Input
                    prefix={<MobileOutlined />}
                    placeholder={t('phonePlaceholder')}
                    autoComplete="tel"
                  />
                </Form.Item>
              ) : (
                <Form.Item
                  name="email"
                  label={t('emailLabel')}
                  rules={[{ required: true, message: t('emailRequired') }]}
                >
                  <Input
                    prefix={<MailOutlined />}
                    placeholder={t('emailPlaceholder')}
                    autoComplete="email"
                  />
                </Form.Item>
              )}

              <Form.Item
                name="otpCode"
                label={t('otpCodeLabel')}
                rules={[{ required: true, message: t('otpCodeRequired') }]}
              >
                <Space.Compact style={{ width: '100%' }}>
                  <Input
                    prefix={<SafetyCertificateOutlined />}
                    placeholder={t('otpCodePlaceholder')}
                    maxLength={6}
                    autoComplete="one-time-code"
                  />
                  <Button
                    data-testid="hosted-send-otp-btn"
                    loading={sendingOtp}
                    disabled={cooldown > 0}
                    onClick={() => void handleSendOtp()}
                  >
                    {cooldown > 0 ? `${cooldown}s` : t('sendOtp')}
                  </Button>
                </Space.Compact>
              </Form.Item>

              {view === 'register' ? (
                <>
                  <Form.Item name="nickname" label={t('nicknameLabel')}>
                    <Input placeholder={t('nicknamePlaceholder')} />
                  </Form.Item>
                  <Form.Item
                    name="password"
                    label={t('optionalPasswordLabel')}
                    rules={[{ min: 8, message: t('passwordMinLen') }]}
                  >
                    <Input.Password
                      prefix={<LockOutlined />}
                      placeholder={t('passwordMinLen')}
                      autoComplete="new-password"
                    />
                  </Form.Item>
                </>
              ) : null}

              {view === 'reset' ? (
                <Form.Item
                  name="newPassword"
                  label={t('newPasswordLabel')}
                  rules={[
                    { required: true, message: t('passwordRequired') },
                    { min: 8, message: t('passwordMinLen') },
                  ]}
                >
                  <Input.Password
                    prefix={<LockOutlined />}
                    placeholder={t('passwordMinLen')}
                    autoComplete="new-password"
                  />
                </Form.Item>
              ) : null}
            </>
          )}

          <Form.Item style={{ marginBottom: 8 }}>
            <Button
              type="primary"
              htmlType="submit"
              block
              size="large"
              data-testid="hosted-auth-submit-btn"
              loading={submitting}
              disabled={Boolean(clientError)}
            >
              {view === 'register'
                ? t('submitRegister')
                : view === 'reset'
                  ? t('submitReset')
                  : t('submitSignIn')}
            </Button>
          </Form.Item>
        </Form>

        <Divider style={{ margin: '12px 0' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          {view !== 'register' ? (
            <Button type="link" size="small" onClick={() => switchView('register')}>
              {t('goToRegister')}
            </Button>
          ) : (
            <Button type="link" size="small" onClick={() => switchView('login')}>
              {t('backToSignIn')}
            </Button>
          )}
          {view !== 'reset' ? (
            <Button type="link" size="small" onClick={() => switchView('reset')}>
              {t('forgotPassword')}
            </Button>
          ) : (
            <Button type="link" size="small" onClick={() => switchView('login')}>
              {t('backToSignIn')}
            </Button>
          )}
        </div>
      </Card>
    </div>
  )
}
