import { zongrenApiClient } from '../shared/apiClient'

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

export function fetchZongrenOverview(
  days = 14,
  signal?: AbortSignal,
): Promise<AdminOverviewDto> {
  return zongrenApiClient.get<AdminOverviewDto>('/overview', { days }, signal)
}
