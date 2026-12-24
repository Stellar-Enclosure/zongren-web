export const ZONGREN_APP_CODE = 'zongren'

export const ZONGREN_PAGE_CODES = {
  overview: 'zongren.page.overview',
  customers: 'zongren.page.customers',
  clientApps: 'zongren.page.clientApps',
  sessions: 'zongren.page.sessions',
} as const

export const ZONGREN_ACTION_CODES = {
  customerStatus: 'zongren:customer:status',
  clientWrite: 'zongren:client:write',
  sessionRevoke: 'zongren:session:revoke',
} as const

export type ZongrenPageCode = (typeof ZONGREN_PAGE_CODES)[keyof typeof ZONGREN_PAGE_CODES]
export type ZongrenActionCode = (typeof ZONGREN_ACTION_CODES)[keyof typeof ZONGREN_ACTION_CODES]
