import { DEFAULT_WORKSPACE_PAGE_SIZE } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { buildZongrenAuthHeaders } from '../auth/zongrenAuth'
import { getActiveZongrenLocale } from '../i18n/locale'
import { readApiBaseUrl } from '../runtimeConfig'

export interface ZongrenApiEnvelope<T> {
  readonly success: boolean
  readonly code: number
  readonly message: string
  readonly data: T
}

export interface ZongrenPageResult<T> {
  readonly records: readonly T[]
  readonly total: number
  readonly pageNo: number
  readonly pageSize: number
}

export interface DailyTrendItemDto {
  readonly date: string
  readonly newCustomers: number
  readonly newEduCustomers: number
  readonly activeUsers: number
}

export interface AppOverviewItemDto {
  readonly appCode: string
  readonly appNameZh: string
  readonly appNameEn: string
  readonly totalCustomers: number
  readonly eduCustomers: number
  readonly onlineSessions: number
}

export interface MetricCountItemDto {
  readonly code: string
  readonly count: number
}

export interface AdminOverviewDto {
  readonly totalCustomers: number
  readonly activeCustomers: number
  readonly suspendedCustomers: number
  readonly eduVerifiedCustomers: number
  readonly passwordConfiguredCustomers: number
  readonly todayNewCustomers: number
  readonly active7dCustomers: number
  readonly onlineDeviceSessions: number
  readonly activeClientApps: number
  readonly windowDays: number
  readonly dailyTrends: readonly DailyTrendItemDto[]
  readonly appBreakdown: readonly AppOverviewItemDto[]
  readonly channelBreakdown: readonly MetricCountItemDto[]
  readonly platformBreakdown: readonly MetricCountItemDto[]
  readonly registerSourceBreakdown: readonly MetricCountItemDto[]
  readonly topEduDomains: readonly MetricCountItemDto[]
}

export interface CustomerProfileDto {
  readonly id: number
  readonly tenantId: number
  readonly customerNo: string
  readonly email?: string | null
  readonly phoneE164?: string | null
  readonly phoneVerified?: boolean
  readonly nickname: string
  readonly avatarUrl: string
  readonly locale: string
  readonly eduVerified: boolean
  readonly eduDomain: string
  readonly passwordConfigured: boolean
  readonly registerAppCode: string
  readonly registerSource: string
  readonly status: 'ACTIVE' | 'SUSPENDED' | string
  readonly lastLoginAt?: string | null
  readonly createdAt: string
}

export interface CustomerIdentityDto {
  readonly id: number
  readonly identityType: string
  readonly identifier: string
  readonly verified: boolean
  readonly verifiedAt?: string | null
  readonly createdAt: string
}

export interface CustomerDeviceDto {
  readonly sessionId: string
  readonly appCode: string
  readonly channel: string
  readonly deviceId: string
  readonly deviceName: string
  readonly platform: string
  readonly ipAddress: string
  readonly currentDevice: boolean
  readonly online: boolean
  readonly loginAt: string
  readonly lastActiveAt: string
  readonly expiresAt: string
  readonly revoked: boolean
  readonly revokedReason: string
  readonly revokedAt?: string | null
}

export interface AdminCustomerDetailDto {
  readonly customer: CustomerProfileDto
  readonly identities: readonly CustomerIdentityDto[]
  readonly devices: readonly CustomerDeviceDto[]
}

export interface ClientAppDto {
  readonly id: number
  readonly tenantId: number
  readonly appCode: string
  readonly clientId: string
  readonly appNameZh: string
  readonly appNameEn: string
  readonly clientType: string
  readonly redirectUris: string
  readonly allowedChannels: string
  readonly defaultMaxDevices: number
  readonly accessTtlSec: number
  readonly refreshTtlSec: number
  readonly status: string
  readonly createdAt: string
  readonly updatedAt: string
}

export interface SaveClientAppPayload {
  readonly appCode: string
  readonly clientId: string
  readonly appNameZh: string
  readonly appNameEn: string
  readonly clientType: string
  readonly redirectUris: string
  readonly allowedChannels: string
  readonly defaultMaxDevices: number
  readonly accessTtlSec: number
  readonly refreshTtlSec: number
  readonly status: string
}

export interface AdminSessionDto {
  readonly sessionId: string
  readonly tenantId: number
  readonly customerId: number
  readonly email: string
  readonly appCode: string
  readonly channel: string
  readonly deviceId: string
  readonly deviceName: string
  readonly platform: string
  readonly ipAddress: string
  readonly online: boolean
  readonly loginAt: string
  readonly lastActiveAt: string
  readonly expiresAt: string
  readonly revoked: boolean
  readonly revokedReason: string
  readonly revokedAt?: string | null
}

export class ZongrenHttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ZongrenHttpError'
    this.status = status
  }
}

async function requestAdminApi<T>(
  subPath: string,
  options?: {
    readonly method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
    readonly body?: unknown
    readonly signal?: AbortSignal
  },
): Promise<T> {
  const locale = getActiveZongrenLocale()
  const authHeaders = await buildZongrenAuthHeaders(options?.signal)
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': locale,
    ...authHeaders,
  }
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  const base = readApiBaseUrl()
  const url = `${base}/api/v1/zongren/admin${subPath}`
  const resp = await globalThis.fetch(url, {
    method: options?.method ?? 'GET',
    headers,
    credentials: 'same-origin',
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
    const fallback =
      status === 401
        ? locale === 'en-US'
          ? 'Session expired or unauthorized (401)'
          : '登录已过期或无有效天权职员令牌 (401)'
        : status === 403
          ? locale === 'en-US'
            ? 'Permission denied (403)'
            : '当前账号无权执行该操作 (403)'
          : locale === 'en-US'
            ? `Request failed (${status})`
            : `请求失败 (${status})`
    throw new ZongrenHttpError(status, parsed?.message || fallback)
  }

  if (!parsed) {
    throw new ZongrenHttpError(500, 'Empty API response')
  }
  return parsed.data
}

export function fetchAdminOverview(days = 14, signal?: AbortSignal): Promise<AdminOverviewDto> {
  const qs = new URLSearchParams({ days: String(days) })
  return requestAdminApi<AdminOverviewDto>(`/overview?${qs.toString()}`, { signal })
}

export function fetchAdminCustomers(
  params: {
    readonly keyword?: string
    readonly status?: string
    readonly eduVerified?: boolean
    readonly appCode?: string
    readonly pageNo?: number
    readonly pageSize?: number
  },
  signal?: AbortSignal,
): Promise<ZongrenPageResult<CustomerProfileDto>> {
  const qs = new URLSearchParams()
  if (params.keyword?.trim()) qs.set('keyword', params.keyword.trim())
  if (params.status?.trim()) qs.set('status', params.status.trim())
  if (typeof params.eduVerified === 'boolean') qs.set('eduVerified', String(params.eduVerified))
  if (params.appCode?.trim()) qs.set('appCode', params.appCode.trim())
  qs.set('pageNo', String(params.pageNo ?? 1))
  qs.set('pageSize', String(params.pageSize ?? DEFAULT_WORKSPACE_PAGE_SIZE))
  return requestAdminApi<ZongrenPageResult<CustomerProfileDto>>(`/customers?${qs.toString()}`, {
    signal,
  })
}

export function fetchAdminCustomerDetail(
  customerId: number,
  signal?: AbortSignal,
): Promise<AdminCustomerDetailDto> {
  return requestAdminApi<AdminCustomerDetailDto>(`/customers/${customerId}`, { signal })
}

export function updateAdminCustomerStatus(
  customerId: number,
  status: 'ACTIVE' | 'SUSPENDED',
  reason?: string,
): Promise<CustomerProfileDto> {
  return requestAdminApi<CustomerProfileDto>(`/customers/${customerId}/status`, {
    method: 'PATCH',
    body: { status, reason },
  })
}

export function fetchAdminClientApps(signal?: AbortSignal): Promise<readonly ClientAppDto[]> {
  return requestAdminApi<readonly ClientAppDto[]>('/client-apps', { signal })
}

export function createAdminClientApp(payload: SaveClientAppPayload): Promise<ClientAppDto> {
  return requestAdminApi<ClientAppDto>('/client-apps', {
    method: 'POST',
    body: payload,
  })
}

export function updateAdminClientApp(
  id: number,
  payload: SaveClientAppPayload,
): Promise<ClientAppDto> {
  return requestAdminApi<ClientAppDto>(`/client-apps/${id}`, {
    method: 'PUT',
    body: payload,
  })
}

export function fetchAdminSessions(
  params: {
    readonly email?: string
    readonly appCode?: string
    readonly activeOnly?: boolean
  },
  signal?: AbortSignal,
): Promise<readonly AdminSessionDto[]> {
  const qs = new URLSearchParams()
  if (params.email?.trim()) qs.set('email', params.email.trim())
  if (params.appCode?.trim()) qs.set('appCode', params.appCode.trim())
  if (typeof params.activeOnly === 'boolean') qs.set('activeOnly', String(params.activeOnly))
  return requestAdminApi<readonly AdminSessionDto[]>(`/sessions?${qs.toString()}`, { signal })
}

export function revokeAdminSession(sessionId: string): Promise<void> {
  return requestAdminApi<void>(`/sessions/${encodeURIComponent(sessionId)}/revoke`, {
    method: 'POST',
  })
}
