import { zongrenApiClient } from '../shared/apiClient'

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

export function fetchZongrenClientApps(signal?: AbortSignal): Promise<readonly ClientAppDto[]> {
  return zongrenApiClient.get<readonly ClientAppDto[]>('/client-apps', undefined, signal)
}

export function createZongrenClientApp(payload: SaveClientAppPayload): Promise<ClientAppDto> {
  return zongrenApiClient.post<ClientAppDto>('/client-apps', payload)
}

export function updateZongrenClientApp(
  id: number,
  payload: SaveClientAppPayload,
): Promise<ClientAppDto> {
  return zongrenApiClient.put<ClientAppDto>(`/client-apps/${id}`, payload)
}
