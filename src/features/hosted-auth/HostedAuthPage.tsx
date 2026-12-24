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
  fetchPublicClientMeta,
  loginPublicOtp,
  loginPublicPassword,
  registerPublicAccount,
  resetPublicPassword,
  sendPublicOtp,
  type PublicClientMetaDto,
  type PublicCustomerAuthResponse,
} from './publicAuthApi'

export type HostedAuthMode = 'authorize' | 'login' | 'register' | 'reset'
type LoginMethod = 'emailOtp' | 'smsOtp' | 'password'
type ContactChannel = 'EMAIL' | 'SMS'

export interface HostedAuthPageProps {
  readonly mode: HostedAuthMode
  readonly onRedirect?: (targetUrl: string) => void
}

const TIANQUAN_OAUTH2_AUTHORIZE_PATH = '/tianquan/oauth2/authorize'
const INTERNAL_PARSE_ORIGIN = 'https://stellar.internal'

function hasUnsafeRedirectChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f || value[i] === '\\') {
      return true
    }
  }
  return false
}

export interface ResolvedOAuth2AuthorizeContext {
  readonly targetAuthorizeUrl: string | null
  readonly hasInvalidAuthorizeRedirect: boolean
  readonly clientId: string
  readonly channel: string
  readonly deviceId: string
  readonly requestedLocale: string
  readonly appCodeParam: string
}

export function resolveOAuth2AuthorizeContext(
  searchParams: URLSearchParams,
): ResolvedOAuth2AuthorizeContext {
  const rawOauth2Authorize = searchParams.get('oauth2_authorize')
  if (rawOauth2Authorize !== null && rawOauth2Authorize.trim() !== '') {
    const trimmed = rawOauth2Authorize.trim()
    const boundaryChar = trimmed[TIANQUAN_OAUTH2_AUTHORIZE_PATH.length]
    if (
      hasUnsafeRedirectChars(trimmed) ||
      !trimmed.startsWith(TIANQUAN_OAUTH2_AUTHORIZE_PATH) ||
      (boundaryChar !== undefined && boundaryChar !== '?')
    ) {
      return {
        targetAuthorizeUrl: null,
        hasInvalidAuthorizeRedirect: true,
        clientId: '',
        channel: 'web',
        deviceId: '',
        requestedLocale: '',
        appCodeParam: '',
      }
    }

    let parsed: URL
    try {
      parsed = new URL(trimmed, INTERNAL_PARSE_ORIGIN)
    } catch {
      return {
        targetAuthorizeUrl: null,
        hasInvalidAuthorizeRedirect: true,
        clientId: '',
        channel: 'web',
        deviceId: '',
        requestedLocale: '',
        appCodeParam: '',
      }
    }

    if (
      parsed.origin !== INTERNAL_PARSE_ORIGIN ||
      parsed.pathname !== TIANQUAN_OAUTH2_AUTHORIZE_PATH
    ) {
      return {
        targetAuthorizeUrl: null,
        hasInvalidAuthorizeRedirect: true,
        clientId: '',
        channel: 'web',
        deviceId: '',
        requestedLocale: '',
        appCodeParam: '',
      }
    }

    const embeddedParams = parsed.searchParams
    const clientId =
      searchParams.get('client_id')?.trim() || embeddedParams.get('client_id')?.trim() || ''
    const channel =
      searchParams.get('channel')?.trim() || embeddedParams.get('channel')?.trim() || 'web'
    const deviceId =
      searchParams.get('device_id')?.trim() || embeddedParams.get('device_id')?.trim() || ''
    const requestedLocale =
      searchParams.get('locale')?.trim() || embeddedParams.get('locale')?.trim() || ''
    const appCodeParam =
      searchParams.get('app_code')?.trim() ||
      searchParams.get('appCode')?.trim() ||
      embeddedParams.get('app_code')?.trim() ||
      embeddedParams.get('appCode')?.trim() ||
      ''

    return {
      targetAuthorizeUrl: clientId ? `${parsed.pathname}${parsed.search}` : null,
      hasInvalidAuthorizeRedirect: false,
      clientId,
      channel,
      deviceId,
      requestedLocale,
      appCodeParam,
    }
  }

  const clientId = searchParams.get('client_id')?.trim() ?? ''
  const redirectUri = searchParams.get('redirect_uri')?.trim() ?? ''
  const codeChallenge = searchParams.get('code_challenge')?.trim() ?? ''
  const channel = searchParams.get('channel')?.trim() || 'web'
  const deviceId = searchParams.get('device_id')?.trim() ?? ''
  const requestedLocale = searchParams.get('locale')?.trim() ?? ''
  const appCodeParam =
    searchParams.get('app_code')?.trim() || searchParams.get('appCode')?.trim() || ''

  if (clientId && redirectUri && codeChallenge) {
    const params = new URLSearchParams()
    searchParams.forEach((value, key) => {
      if (key !== 'oauth2_authorize' && value.trim() !== '') {
        params.append(key, value)
      }
    })
    if (!params.get('response_type')?.trim()) {
      params.set('response_type', 'code')
    }
    if (!params.get('code_challenge_method')?.trim()) {
      params.set('code_challenge_method', 'S256')
    }
    return {
      targetAuthorizeUrl: `${TIANQUAN_OAUTH2_AUTHORIZE_PATH}?${params.toString()}`,
      hasInvalidAuthorizeRedirect: false,
      clientId,
      channel,
      deviceId,
      requestedLocale,
      appCodeParam,
    }
  }

  return {
    targetAuthorizeUrl: null,
    hasInvalidAuthorizeRedirect: false,
    clientId,
    channel,
    deviceId,
    requestedLocale,
    appCodeParam,
  }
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

function defaultViewForMode(mode: HostedAuthMode): 'login' | 'register' | 'reset' {
  if (mode === 'register') return 'register'
  if (mode === 'reset') return 'reset'
  return 'login'
}

export function HostedAuthPage({ mode, onRedirect }: HostedAuthPageProps) {
  const t = useT('zongren.auth')
  const { isEn, locale, toggleLocale } = usePlatformLocale()
  const { message } = AntdApp.useApp()
  const [searchParams] = useSearchParams()

  const authzContext = useMemo(
    () => resolveOAuth2AuthorizeContext(searchParams),
    [searchParams],
  )
  const {
    targetAuthorizeUrl,
    hasInvalidAuthorizeRedirect,
    clientId,
    channel: channelParam,
    deviceId: deviceIdParam,
    requestedLocale,
    appCodeParam,
  } = authzContext

  const [viewState, setViewState] = useState<{
    readonly mode: HostedAuthMode
    readonly view: 'login' | 'register' | 'reset'
  }>({ mode, view: defaultViewForMode(mode) })
  const view = viewState.mode === mode ? viewState.view : defaultViewForMode(mode)

  const [loginMethod, setLoginMethod] = useState<LoginMethod>('emailOtp')
  const [contactChannel, setContactChannel] = useState<ContactChannel>('EMAIL')
  const [fetchedClientState, setFetchedClientState] = useState<{
    readonly clientId: string
    readonly meta: PublicClientMetaDto | null
    readonly error: string
  } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sendingOtp, setSendingOtp] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [otpHint, setOtpHint] = useState<string>('')
  const [completedAuth, setCompletedAuth] = useState<PublicCustomerAuthResponse | null>(null)
  const [resetDone, setResetDone] = useState(false)
  const [errorBanner, setErrorBanner] = useState<string>('')
  const [form] = Form.useForm<Record<string, string>>()

  const activeClientId = hasInvalidAuthorizeRedirect ? '' : clientId
  const clientMeta =
    activeClientId && fetchedClientState?.clientId === activeClientId
      ? fetchedClientState.meta
      : null
  const clientError =
    activeClientId && fetchedClientState?.clientId === activeClientId
      ? fetchedClientState.error
      : ''

  useEffect(() => {
    if (requestedLocale && normalizePlatformLocale(requestedLocale) !== locale) {
      void zongrenI18n.setLocale(requestedLocale)
    }
  }, [locale, requestedLocale])

  useEffect(() => {
    if (!activeClientId) {
      return
    }
    const controller = new AbortController()
    fetchPublicClientMeta(activeClientId, controller.signal)
      .then((meta) => {
        setFetchedClientState({ clientId: activeClientId, meta, error: '' })
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setFetchedClientState({
          clientId: activeClientId,
          meta: null,
          error: err instanceof Error ? err.message : t('invalidClient'),
        })
      })
    return () => controller.abort()
  }, [activeClientId, t])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const appCode = clientMeta?.appCode || appCodeParam || undefined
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

  const finishAuthSuccess = (authResp: PublicCustomerAuthResponse) => {
    if (targetAuthorizeUrl) {
      ;(onRedirect ?? ((url: string) => window.location.assign(url)))(targetAuthorizeUrl)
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
        finishAuthSuccess(res)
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
        finishAuthSuccess(res)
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
      finishAuthSuccess(res)
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : t('requestFailed'))
    } finally {
      setSubmitting(false)
    }
  }

  const switchView = (nextView: 'login' | 'register' | 'reset') => {
    setViewState({ mode, view: nextView })
    setErrorBanner('')
    setOtpHint('')
    setResetDone(false)
    form.resetFields(['otpCode', 'password', 'newPassword'])
  }

  if (hasInvalidAuthorizeRedirect || (mode === 'authorize' && !targetAuthorizeUrl)) {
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
        <Result
          status="warning"
          title={t(
            hasInvalidAuthorizeRedirect ? 'invalidAuthorizeRedirect' : 'invalidAuthorizeParams',
          )}
        />
      </div>
    )
  }

  if (completedAuth) {
    const primaryName = completedAuth.nickname?.trim() ?? ''
    const contactText = completedAuth.email?.trim() || completedAuth.phone?.trim() || ''
    const showDistinctContact = Boolean(contactText && contactText !== primaryName)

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
              <Space orientation="vertical" size={6} align="center">
                {primaryName ? <Typography.Text strong>{primaryName}</Typography.Text> : null}
                {showDistinctContact || !primaryName ? (
                  <Typography.Text type="secondary">{contactText}</Typography.Text>
                ) : null}
                {completedAuth.eduVerified ? (
                  <Tag color="purple" data-testid="hosted-auth-edu-badge" style={{ margin: 0 }}>
                    {t('eduVerifiedBadge')}
                  </Tag>
                ) : null}
              </Space>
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
