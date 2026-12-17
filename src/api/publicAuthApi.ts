import { getActiveZongrenLocale } from '../i18n/locale'
import { readApiBaseUrl } from '../runtimeConfig'
import { ZongrenHttpError, type CustomerProfileDto, type ZongrenApiEnvelope } from './zongrenApi'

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

export interface PublicAuthTokenResponse {
  readonly accessToken: string
  readonly refreshToken: string
  readonly tokenType: string
  readonly expiresIn: number
  readonly refreshExpiresIn: number
  readonly sessionId: string
  readonly maxOnlineDevices: number
  readonly customer: CustomerProfileDto
}

export interface PkceAuthorizePayload {
  readonly clientId: string
  readonly redirectUri: string
  readonly codeChallenge: string
  readonly codeChallengeMethod: string
  readonly state?: string
  readonly scope?: string
  readonly channel?: string
  readonly deviceId?: string
  readonly deviceName?: string
}

export interface PkceAuthorizeResponse {
  readonly code: string
  readonly redirectUri: string
  readonly state?: string | null
  readonly expiresIn: number
}

async function requestPublicEnvelope<T>(
  path: string,
  options?: {
    readonly method?: 'GET' | 'POST'
    readonly body?: unknown
    readonly signal?: AbortSignal
  },
): Promise<T> {
  const locale = getActiveZongrenLocale()
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': locale,
  }
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  const base = readApiBaseUrl()
  const resp = await globalThis.fetch(`${base}${path}`, {
    method: options?.method ?? 'GET',
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options?.signal,
  })
  const rawText = await resp.text()
  let parsed: ZongrenApiEnvelope<T> | null = null
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as ZongrenApiEnvelope<T>
    } catch (err) {
      void err
      parsed = null
    }
  }
  if (!resp.ok || (parsed && !parsed.success)) {
    const status = resp.status || parsed?.code || 500
    throw new ZongrenHttpError(status, parsed?.message || `Request failed (${status})`)
  }
  if (!parsed) {
    throw new ZongrenHttpError(500, 'Empty response')
  }
  return parsed.data
}

export function fetchPublicClientMeta(
  clientId: string,
  signal?: AbortSignal,
): Promise<PublicClientMetaDto> {
  const qs = new URLSearchParams({ clientId })
  return requestPublicEnvelope<PublicClientMetaDto>(
    `/api/v1/zongren/app/auth/client-meta?${qs.toString()}`,
    { signal },
  )
}

export function sendPublicOtp(payload: PublicSendOtpPayload): Promise<PublicSendOtpResponse> {
  return requestPublicEnvelope<PublicSendOtpResponse>('/api/v1/zongren/app/auth/send-otp', {
    method: 'POST',
    body: payload,
  })
}

export function loginPublicOtp(payload: {
  readonly email?: string
  readonly phone?: string
  readonly otpCode: string
  readonly appCode?: string
  readonly channel?: string
  readonly deviceId?: string
}): Promise<PublicAuthTokenResponse> {
  return requestPublicEnvelope<PublicAuthTokenResponse>('/api/v1/zongren/app/auth/login-otp', {
    method: 'POST',
    body: payload,
  })
}

export function registerPublicAccount(payload: {
  readonly email?: string
  readonly phone?: string
  readonly otpCode: string
  readonly password?: string
  readonly nickname?: string
  readonly appCode?: string
  readonly channel?: string
  readonly deviceId?: string
  readonly locale?: string
}): Promise<PublicAuthTokenResponse> {
  return requestPublicEnvelope<PublicAuthTokenResponse>('/api/v1/zongren/app/auth/register', {
    method: 'POST',
    body: payload,
  })
}

export function loginPublicPassword(payload: {
  readonly identifier: string
  readonly password: string
  readonly appCode?: string
  readonly channel?: string
  readonly deviceId?: string
}): Promise<PublicAuthTokenResponse> {
  return requestPublicEnvelope<PublicAuthTokenResponse>('/api/v1/zongren/app/auth/login', {
    method: 'POST',
    body: payload,
  })
}

export function resetPublicPassword(payload: {
  readonly channel: 'EMAIL' | 'SMS'
  readonly email?: string
  readonly phone?: string
  readonly otpCode: string
  readonly newPassword: string
}): Promise<void> {
  return requestPublicEnvelope<void>('/api/v1/zongren/app/auth/reset-password', {
    method: 'POST',
    body: payload,
  })
}

export async function authorizePkceCode(
  accessToken: string,
  payload: PkceAuthorizePayload,
): Promise<PkceAuthorizeResponse> {
  const locale = getActiveZongrenLocale()
  const base = readApiBaseUrl()
  const resp = await globalThis.fetch(`${base}/oauth2/authorize`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-Language': locale,
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  })
  const rawText = await resp.text()
  let parsed: Record<string, unknown> | null = null
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>
    } catch (err) {
      void err
      parsed = null
    }
  }
  if (!resp.ok || !parsed || typeof parsed.code !== 'string') {
    const msg =
      typeof parsed?.message === 'string'
        ? parsed.message
        : typeof parsed?.error_description === 'string'
          ? parsed.error_description
          : `Authorize failed (${resp.status})`
    throw new ZongrenHttpError(resp.status || 500, msg)
  }
  return parsed as unknown as PkceAuthorizeResponse
}
