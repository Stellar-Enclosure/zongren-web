import {
  createStellarApiClient,
  readRuntimeApiPrefix,
  StellarApiError,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { zongrenI18n } from '../../i18n'
import type { CustomerProfileDto } from '../customers/api'

const DEFAULT_ZONGREN_BASE_PATH = import.meta.env.VITE_BASE_PATH || '/zongren/'

export const zongrenPublicAuthClient = createStellarApiClient({
  defaultBasePath: DEFAULT_ZONGREN_BASE_PATH,
  apiPathPrefix: '/api/v1/zongren/app/auth',
  getLocale: () => zongrenI18n.getLocale(),
  getAuthHeaders: async () => ({}),
  refreshToken: async () => null,
})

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

export function fetchPublicClientMeta(
  clientId: string,
  signal?: AbortSignal,
): Promise<PublicClientMetaDto> {
  return zongrenPublicAuthClient.get<PublicClientMetaDto>('/client-meta', { clientId }, signal)
}

export function sendPublicOtp(payload: PublicSendOtpPayload): Promise<PublicSendOtpResponse> {
  return zongrenPublicAuthClient.post<PublicSendOtpResponse>('/send-otp', payload)
}

export function loginPublicOtp(payload: {
  readonly email?: string
  readonly phone?: string
  readonly otpCode: string
  readonly appCode?: string
  readonly channel?: string
  readonly deviceId?: string
}): Promise<PublicAuthTokenResponse> {
  return zongrenPublicAuthClient.post<PublicAuthTokenResponse>('/login-otp', payload)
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
  return zongrenPublicAuthClient.post<PublicAuthTokenResponse>('/register', payload)
}

export function loginPublicPassword(payload: {
  readonly identifier: string
  readonly password: string
  readonly appCode?: string
  readonly channel?: string
  readonly deviceId?: string
}): Promise<PublicAuthTokenResponse> {
  return zongrenPublicAuthClient.post<PublicAuthTokenResponse>('/login', payload)
}

export function resetPublicPassword(payload: {
  readonly channel: 'EMAIL' | 'SMS'
  readonly email?: string
  readonly phone?: string
  readonly otpCode: string
  readonly newPassword: string
}): Promise<void> {
  return zongrenPublicAuthClient.post<void>('/reset-password', payload, {
    allowEmptyResponse: true,
  })
}

export async function authorizePkceCode(
  accessToken: string,
  payload: PkceAuthorizePayload,
): Promise<PkceAuthorizeResponse> {
  const locale = zongrenI18n.getLocale()
  const base = readRuntimeApiPrefix(DEFAULT_ZONGREN_BASE_PATH)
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
    } catch {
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
    throw new StellarApiError(resp.status || 500, msg)
  }
  return parsed as unknown as PkceAuthorizeResponse
}
