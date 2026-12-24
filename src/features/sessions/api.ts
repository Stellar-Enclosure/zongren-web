import { zongrenApiClient } from '../shared/apiClient'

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

export function fetchZongrenSessions(
  params: {
    readonly email?: string
    readonly appCode?: string
    readonly activeOnly?: boolean
  },
  signal?: AbortSignal,
): Promise<readonly AdminSessionDto[]> {
  return zongrenApiClient.get<readonly AdminSessionDto[]>(
    '/sessions',
    {
      email: params.email?.trim(),
      appCode: params.appCode?.trim(),
      activeOnly: typeof params.activeOnly === 'boolean' ? params.activeOnly : undefined,
    },
    signal,
  )
}

export function revokeZongrenSession(sessionId: string): Promise<void> {
  return zongrenApiClient.post<void>(
    `/sessions/${encodeURIComponent(sessionId)}/revoke`,
    undefined,
    { allowEmptyResponse: true },
  )
}
