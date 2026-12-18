import {
  validateRelativeRoutePath,
  type AppPageDescriptor,
} from '@stellar-enclosure/stellar-enclosure-web-shared'

export interface ZongrenRouteDefinition {
  readonly pageId: string
  readonly pattern: string
  readonly labelZh: string
  readonly labelEn: string
  readonly queryKeys?: readonly string[]
}

export const zongrenWorkbenchRoutes: readonly ZongrenRouteDefinition[] = [
  {
    pageId: 'zongren.page.overview',
    pattern: '/workbench',
    labelZh: '用户经营概览',
    labelEn: 'Consumer Overview',
  },
  {
    pageId: 'zongren.page.customers',
    pattern: '/customers',
    labelZh: 'C 端用户目录',
    labelEn: 'Customer Directory',
    queryKeys: ['keyword', 'status', 'appCode'],
  },
  {
    pageId: 'zongren.page.clientApps',
    pattern: '/client-apps',
    labelZh: '消费端应用接入',
    labelEn: 'Client Applications',
  },
  {
    pageId: 'zongren.page.sessions',
    pattern: '/sessions',
    labelZh: '在线设备与会话',
    labelEn: 'Device Sessions',
    queryKeys: ['email', 'appCode'],
  },
]

export function matchZongrenRoute(rawPath: string): ZongrenRouteDefinition | null {
  if (!validateRelativeRoutePath(rawPath)) return null
  const normalized = rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath
  const canonical =
    normalized === '/' || normalized === '/overview' ? '/workbench' : normalized
  return zongrenWorkbenchRoutes.find((r) => r.pattern === canonical) ?? null
}

export function buildZongrenCatalogPages(isEn = false): readonly AppPageDescriptor[] {
  return zongrenWorkbenchRoutes.map((route) => ({
    pageId: route.pageId,
    pattern: route.pattern,
    label: isEn ? route.labelEn : route.labelZh,
    identityParams: [],
    queryKeys: route.queryKeys ?? [],
  }))
}
