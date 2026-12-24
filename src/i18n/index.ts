import { createStellarAppI18n } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { ZONGREN_APP_CODE } from '../permissions/codes'
import { zongrenCatalogs } from './catalogs'

export const ZONGREN_RUNTIME_PAGE_CODES = [
  'common',
  'zongren.common',
  'zongren.overview',
  'zongren.customers',
  'zongren.clients',
  'zongren.sessions',
  'zongren.auth',
] as const

export const zongrenI18n = createStellarAppI18n({
  appCode: ZONGREN_APP_CODE,
  catalogs: zongrenCatalogs,
  runtimePageCodes: ZONGREN_RUNTIME_PAGE_CODES,
})

export { zongrenCatalogs }
