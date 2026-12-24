import { createStellarApiClient } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { zongrenI18n } from '../../i18n'
import { ZONGREN_APP_CODE } from '../../permissions/codes'

export const zongrenApiClient = createStellarApiClient({
  defaultBasePath: import.meta.env.VITE_BASE_PATH || '/zongren/',
  apiPathPrefix: '/api/v1/zongren/admin',
  appCode: ZONGREN_APP_CODE,
  getLocale: () => zongrenI18n.getLocale(),
})
