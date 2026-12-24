import {
  normalizePlatformLocale,
  StellarApiError,
  type StellarApiEnvelope,
  type StellarQueryParams,
  type StellarRequestOptions,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { zongrenI18n } from '../../i18n'

export const TIANQUAN_CUSTOMER_AUTH_PREFIX = '/tianquan/oauth2/customer'

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function defaultHttpErrorMessage(status: number, locale: string): string {
  const isEn = locale.toLowerCase().startsWith('en')
  if (status === 401) {
    return isEn ? 'Authentication failed (401)' : '认证失败 (401)'
  }
  if (status === 403) {
    return isEn ? 'Access denied (403)' : '拒绝访问 (403)'
  }
  return `HTTP ${status}`
}

function buildCustomerAuthUrl(path: string, params?: StellarQueryParams): string {
  const [rawPathname = '', rawQuery = ''] = path.split('?', 2)
  const normalizedPath =
    !rawPathname || rawPathname === '/'
      ? ''
      : rawPathname.startsWith('/')
        ? rawPathname
        : `/${rawPathname}`
  const baseUrl = `${TIANQUAN_CUSTOMER_AUTH_PREFIX}${normalizedPath}`
  const search = new URLSearchParams(rawQuery)

  if (params) {
    for (const [key, val] of Object.entries(params)) {
      if (val !== null && val !== undefined && val !== '') {
        if (Array.isArray(val)) {
          search.delete(key)
          for (const item of val) {
            if (item !== null && item !== undefined && item !== '') {
              search.append(key, String(item))
            }
          }
        } else {
          search.set(key, String(val))
        }
      }
    }
  }

  const queryString = search.toString()
  return queryString ? `${baseUrl}?${queryString}` : baseUrl
}

async function requestCustomerAuth<T>(
  path: string,
  options: StellarRequestOptions = {},
): Promise<T> {
  const method = options.method ?? 'GET'
  const locale = normalizePlatformLocale(zongrenI18n.getLocale())
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': locale,
  }

  let requestBody: BodyInit | undefined
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    requestBody = JSON.stringify(options.body)
  }
  if (options.headers) {
    Object.assign(headers, options.headers)
  }

  const url = buildCustomerAuthUrl(path, options.params)
  const resp = await globalThis.fetch(url, {
    method,
    credentials: 'same-origin',
    headers,
    body: requestBody,
    signal: options.signal,
  })

  if (resp.status === 204 && resp.ok) {
    return undefined as T
  }

  const rawText = await resp.text()
  let parsed: unknown
  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText)
    } catch {
      parsed = undefined
    }
  }

  const envelope = isPlainRecord(parsed)
    ? (parsed as Partial<StellarApiEnvelope<T>> & Record<string, unknown>)
    : undefined
  const traceId =
    (typeof envelope?.traceId === 'string' && envelope.traceId.trim()) ||
    resp.headers.get('X-Trace-Id') ||
    undefined
  const errorCode =
    typeof envelope?.errorCode === 'string' && envelope.errorCode.trim()
      ? envelope.errorCode.trim()
      : undefined
  const code =
    typeof envelope?.code === 'number' || typeof envelope?.code === 'string'
      ? envelope.code
      : undefined

  if (!resp.ok || (envelope && envelope.success === false)) {
    const status = resp.ok
      ? typeof envelope?.code === 'number' && envelope.code >= 400 && envelope.code < 600
        ? envelope.code
        : 422
      : resp.status
    const message =
      (typeof envelope?.message === 'string' && envelope.message.trim()) ||
      defaultHttpErrorMessage(status, locale)
    throw new StellarApiError(status, message, {
      code,
      errorCode,
      traceId,
    })
  }

  if (parsed === undefined) {
    if (options.allowEmptyResponse) {
      return undefined as T
    }
    throw new StellarApiError(
      500,
      locale.toLowerCase().startsWith('en') ? 'Empty API response payload' : '接口响应数据为空',
    )
  }

  if (envelope && 'success' in envelope) {
    return envelope.data as T
  }

  return parsed as T
}

export const zongrenPublicAuthClient = {
  buildUrl: buildCustomerAuthUrl,
  request: requestCustomerAuth,
  get: <T>(path: string, params?: StellarQueryParams, signal?: AbortSignal): Promise<T> =>
    requestCustomerAuth<T>(path, { method: 'GET', params, signal }),
  post: <T>(
    path: string,
    body?: unknown,
    options?: Omit<StellarRequestOptions, 'method' | 'body'>,
  ): Promise<T> => requestCustomerAuth<T>(path, { ...options, method: 'POST', body }),
}

export interface PublicClientMetaDto {
  readonly clientId: string
  readonly appCode: string
  readonly appNameZh: string
  readonly appNameEn: string
  readonly allowedChannels: string
  readonly defaultMaxDevices: number
}

export interface PublicSendOtpPayload {
  readonly channel: 'EMAIL' | 'SMS'
  readonly email?: string
  readonly phone?: string
  readonly purpose?: string
  readonly appCode?: string
  readonly locale?: string
}

export interface PublicSendOtpResponse {
  readonly channel: string
  readonly destination: string
  readonly email?: string | null
  readonly purpose: string
  readonly expiresIn: number
  readonly cooldownSec: number
  readonly isEduEmail: boolean
  readonly eduDomain: string
  readonly deliveryStatus: string
  readonly sandboxed: boolean
  readonly debugOtpCode?: string | null
}

export interface PublicCustomerAuthResponse {
  readonly authenticated: boolean
  readonly customerId: number | string
  readonly email?: string | null
  readonly phone?: string | null
  readonly nickname?: string | null
  readonly eduVerified: boolean
  readonly appCode?: string | null
}

export interface PublicLoginOtpPayload {
  readonly email?: string
  readonly phone?: string
  readonly otpCode: string
  readonly appCode?: string
  readonly channel?: string
  readonly deviceId?: string
}

export interface PublicRegisterPayload {
  readonly email?: string
  readonly phone?: string
  readonly otpCode: string
  readonly password?: string
  readonly nickname?: string
  readonly appCode?: string
  readonly channel?: string
  readonly deviceId?: string
  readonly locale?: string
}

export interface PublicPasswordLoginPayload {
  readonly identifier: string
  readonly password: string
  readonly appCode?: string
  readonly channel?: string
  readonly deviceId?: string
}

export interface PublicResetPasswordPayload {
  readonly channel: 'EMAIL' | 'SMS'
  readonly email?: string
  readonly phone?: string
  readonly otpCode: string
  readonly newPassword: string
}

export function fetchPublicClientMeta(
  clientId: string,
  signal?: AbortSignal,
): Promise<PublicClientMetaDto> {
  return zongrenPublicAuthClient.get<PublicClientMetaDto>('/client-meta', { clientId }, signal)
}

export function sendPublicOtp(payload: PublicSendOtpPayload): Promise<PublicSendOtpResponse> {
  return zongrenPublicAuthClient.post<PublicSendOtpResponse>('/send-otp', payload)
}

export function loginPublicOtp(
  payload: PublicLoginOtpPayload,
): Promise<PublicCustomerAuthResponse> {
  return zongrenPublicAuthClient.post<PublicCustomerAuthResponse>('/login-otp', payload)
}

export function registerPublicAccount(
  payload: PublicRegisterPayload,
): Promise<PublicCustomerAuthResponse> {
  return zongrenPublicAuthClient.post<PublicCustomerAuthResponse>('/register', payload)
}

export function loginPublicPassword(
  payload: PublicPasswordLoginPayload,
): Promise<PublicCustomerAuthResponse> {
  return zongrenPublicAuthClient.post<PublicCustomerAuthResponse>('/login', payload)
}

export function resetPublicPassword(payload: PublicResetPasswordPayload): Promise<void> {
  return zongrenPublicAuthClient.post<void>('/reset-password', payload, {
    allowEmptyResponse: true,
  })
}
