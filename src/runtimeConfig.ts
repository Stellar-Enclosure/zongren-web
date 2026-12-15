import type {
  PublicOAuthRegistration,
  WorkbenchHost,
} from '@stellar-enclosure/stellar-enclosure-web-shared'

export interface TianshuLocaleHost {
  readonly getPreferredLocale: () => string | undefined
  readonly connect: (options: {
    readonly locale: string
    readonly locales: readonly string[]
    readonly changeLocale: (locale: string) => Promise<boolean>
  }) => () => void
}

export interface ZongrenRegistration extends PublicOAuthRegistration {
  readonly embeddedPopupRedirectUri?: string
}

export interface ZongrenOAuthConfig {
  readonly webOrigin: string
  readonly embeddedOrigin?: string
  readonly resource: string
  readonly apiBaseUrl: string
  readonly activeResource: string
  readonly registrations: readonly ZongrenRegistration[]
}

declare global {
  interface Window {
    __STELLAR_CONFIG__?: {
      readonly oauthConfig?: ZongrenOAuthConfig | string
      readonly apiBaseUrl?: string
    }
    __POWERED_BY_WUJIE__?: boolean
    __WUJIE_MOUNT?: () => void
    __WUJIE_UNMOUNT?: () => void
    __WUJIE?: { mount?: () => void }
    $wujie?: {
      props?: {
        readonly embedded?: boolean
        readonly workbenchHost?: WorkbenchHost
        readonly tianshuLocaleHost?: TianshuLocaleHost
      }
    }
  }
}

export function readRuntimeOAuthConfig(): ZongrenOAuthConfig | undefined {
  const configured = window.__STELLAR_CONFIG__?.oauthConfig
  if (!configured) return undefined
  if (typeof configured === 'string') {
    const trimmed = configured.trim()
    if (!trimmed) return undefined
    return JSON.parse(trimmed) as ZongrenOAuthConfig
  }
  return configured
}

export function readApiBaseUrl(): string {
  const oauth = readRuntimeOAuthConfig()
  if (oauth?.apiBaseUrl) {
    return oauth.apiBaseUrl.replace(/\/$/, '')
  }
  const explicit = window.__STELLAR_CONFIG__?.apiBaseUrl
  if (explicit) {
    return explicit.replace(/\/$/, '')
  }
  const base = (import.meta.env.BASE_URL || '/zongren/').replace(/\/$/, '')
  return base || '/zongren'
}
