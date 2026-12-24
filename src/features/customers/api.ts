import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  type StellarRecordsPageResult,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { zongrenApiClient } from '../shared/apiClient'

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

export function fetchZongrenCustomers(
  params: {
    readonly keyword?: string
    readonly status?: string
    readonly eduVerified?: boolean
    readonly appCode?: string
    readonly pageNo?: number
    readonly pageSize?: number
  },
  signal?: AbortSignal,
): Promise<StellarRecordsPageResult<CustomerProfileDto>> {
  return zongrenApiClient.get<StellarRecordsPageResult<CustomerProfileDto>>(
    '/customers',
    {
      keyword: params.keyword?.trim(),
      status: params.status?.trim(),
      eduVerified: typeof params.eduVerified === 'boolean' ? params.eduVerified : undefined,
      appCode: params.appCode?.trim(),
      pageNo: params.pageNo ?? 1,
      pageSize: params.pageSize ?? DEFAULT_WORKSPACE_PAGE_SIZE,
    },
    signal,
  )
}

export function fetchZongrenCustomerDetail(
  customerId: number,
  signal?: AbortSignal,
): Promise<AdminCustomerDetailDto> {
  return zongrenApiClient.get<AdminCustomerDetailDto>(`/customers/${customerId}`, undefined, signal)
}

export function updateZongrenCustomerStatus(
  customerId: number,
  status: 'ACTIVE' | 'SUSPENDED',
  reason?: string,
): Promise<CustomerProfileDto> {
  return zongrenApiClient.patch<CustomerProfileDto>(`/customers/${customerId}/status`, {
    status,
    reason,
  })
}
