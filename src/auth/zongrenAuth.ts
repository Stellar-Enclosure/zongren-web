import {
  createPublicOAuthClient,
  relayPublicOAuthPopupCode,
  type PublicOAuthClient,
  type PublicOAuthIdentity,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { readRuntimeOAuthConfig } from '../runtimeConfig'

const PLATFORM_KEY = 'zongren'
export const TIANQUAN_TOKEN_KEY = 'stellar.tianquan.access_token'
const TIANQUAN_SESSION_HINT_KEY = 'stellar.tianquan.session_active'
const CSRF_HEADER = 'X-Tianquan-Requested-By'
const CSRF_HEADER_VALUE = 'stellar-web'

interface StellarTianquanAuthBridge {
  readonly getAccessToken: () => string | null
  readonly ensureFreshAccessToken: (signal?: AbortSignal) => Promise<string | null>
  readonly getTenantCode: () => string
}

interface HostAwareWindow extends Window {
  __STELLAR_TIANQUAN_AUTH__?: StellarTianquanAuthBridge
  __WUJIE_RAW_WINDOW__?: HostAwareWindow
}

export const LOGIN_CALLBACK = '/auth/oidc/callback/:registrationId'
export const POPUP_CALLBACK = '/auth/oidc/popup/:registrationId'

export interface ZongrenStaffSessionProfile {
  readonly tenantId: string
  readonly tenantCode: string
  readonly superAdmin: boolean
  readonly username: string
  readonly displayName: string
  readonly subscribedApps: readonly string[]
  readonly permissions: readonly string[]
}

let cachedOAuthClient: PublicOAuthClient | null | undefined
let standaloneToken: string | null = null
let standaloneExpiresAtMs: number | null = null

export function isEmbeddedInPortal(): boolean {
  return window.__POWERED_BY_WUJIE__ === true || window.$wujie?.props?.embedded === true
}

function decodeJwtExpMs(token: string): number | null {
  const segments = token.split('.')
  if (segments.length !== 3) return null
  try {
    const normalized = segments[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
    const claims = JSON.parse(atob(padded)) as { readonly exp?: unknown }
    return typeof claims.exp === 'number' && Number.isFinite(claims.exp) ? claims.exp * 1000 : null
  } catch (err) {
    void err
    return null
  }
}

function locateHostAuthBridge(): StellarTianquanAuthBridge | null {
  if (typeof window === 'undefined') return null
  const win = window as HostAwareWindow
  if (win.__STELLAR_TIANQUAN_AUTH__) return win.__STELLAR_TIANQUAN_AUTH__
  try {
    if (win.parent && win.parent !== window) {
      const parentBridge = (win.parent as HostAwareWindow).__STELLAR_TIANQUAN_AUTH__
      if (parentBridge) return parentBridge
    }
  } catch (err) {
    void err
  }
  try {
    const rawParent = win.__WUJIE_RAW_WINDOW__?.parent as HostAwareWindow | undefined
    if (rawParent?.__STELLAR_TIANQUAN_AUTH__) return rawParent.__STELLAR_TIANQUAN_AUTH__
  } catch (err) {
    void err
  }
  return null
}

function storeStandaloneToken(token: string, expiresInSec?: number): void {
  standaloneToken = token
  standaloneExpiresAtMs =
    decodeJwtExpMs(token) ??
    (typeof expiresInSec === 'number' && expiresInSec > 0 ? Date.now() + expiresInSec * 1000 : null)
  try {
    localStorage.removeItem(TIANQUAN_TOKEN_KEY)
    localStorage.setItem(TIANQUAN_SESSION_HINT_KEY, '1')
  } catch (err) {
    void err
  }
}

export function readTianquanAccessToken(): string | null {
  const bridge = locateHostAuthBridge()
  if (bridge) {
    const bridged = bridge.getAccessToken()
    if (bridged && bridged.trim()) return bridged.trim()
  }
  try {
    const localToken = localStorage.getItem(TIANQUAN_TOKEN_KEY)
    if (localToken && localToken.trim()) {
      storeStandaloneToken(localToken.trim())
      return standaloneToken
    }
  } catch (err) {
    void err
  }
  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      const parentToken = window.parent.localStorage.getItem(TIANQUAN_TOKEN_KEY)
      if (parentToken && parentToken.trim()) {
        window.parent.localStorage.removeItem(TIANQUAN_TOKEN_KEY)
        storeStandaloneToken(parentToken.trim())
        return standaloneToken
      }
    }
  } catch (err) {
    void err
  }
  return standaloneToken
}

export async function ensureTianquanAccessToken(signal?: AbortSignal): Promise<string | null> {
  const bridge = locateHostAuthBridge()
  if (bridge) {
    const fresh = await bridge.ensureFreshAccessToken(signal)
    if (fresh) return fresh
  }
  const current = readTianquanAccessToken()
  if (current && (!standaloneExpiresAtMs || standaloneExpiresAtMs - Date.now() > 30_000)) {
    return current
  }
  if (isEmbeddedInPortal()) return current
  let hasSessionHint = Boolean(current)
  if (!hasSessionHint) {
    try {
      hasSessionHint = localStorage.getItem(TIANQUAN_SESSION_HINT_KEY) === '1'
    } catch (err) {
      void err
      hasSessionHint = false
    }
  }
  if (!hasSessionHint) return null

  try {
    const resp = await globalThis.fetch('/tianquan/api/v1/tianquan/auth/refresh', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        [CSRF_HEADER]: CSRF_HEADER_VALUE,
      },
      signal,
    })
    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) {
        standaloneToken = null
        standaloneExpiresAtMs = null
      }
      return null
    }
    const payload = (await resp.json()) as {
      readonly success?: boolean
      readonly data?: { readonly accessToken?: string; readonly expiresIn?: number }
    }
    const refreshed = payload.data?.accessToken?.trim()
    if (!payload.success || !refreshed) return null
    storeStandaloneToken(refreshed, payload.data?.expiresIn)
    return refreshed
  } catch (err) {
    void err
    return current
  }
}

export async function loadZongrenStaffProfile(
  signal?: AbortSignal,
): Promise<ZongrenStaffSessionProfile | null> {
  const token = await ensureTianquanAccessToken(signal)
  if (!token) return null
  const resp = await globalThis.fetch('/tianquan/api/v1/tianquan/me/permissions', {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    credentials: 'same-origin',
    signal,
  })
  if (!resp.ok) return null
  const payload = (await resp.json()) as {
    readonly success?: boolean
    readonly data?: {
      readonly tenantId?: number
      readonly tenantCode?: string
      readonly superAdmin?: boolean
      readonly username?: string
      readonly realName?: string
      readonly subscribedApps?: string[]
      readonly actionCodes?: string[]
    }
  }
  const me = payload.data
  if (!payload.success || !me || !me.tenantId) return null
  const subscribedApps = Array.isArray(me.subscribedApps) ? me.subscribedApps : []
  const superAdmin = Boolean(me.superAdmin)
  if (!superAdmin && !subscribedApps.includes(PLATFORM_KEY)) {
    return null
  }
  return {
    tenantId: String(me.tenantId),
    tenantCode: (me.tenantCode || '').trim(),
    superAdmin,
    username: (me.username || 'admin').trim(),
    displayName: (me.realName || me.username || '运营管理员').trim(),
    subscribedApps,
    permissions: Array.isArray(me.actionCodes) ? me.actionCodes : [],
  }
}

export function getOAuthClient(): PublicOAuthClient | null {
  if (cachedOAuthClient !== undefined) return cachedOAuthClient
  const config = readRuntimeOAuthConfig()
  if (!config || !Array.isArray(config.registrations) || config.registrations.length === 0) {
    cachedOAuthClient = null
    return null
  }
  const usePortalRedirect = Boolean(
    config.embeddedOrigin && isEmbeddedInPortal() && window.origin === config.embeddedOrigin,
  )
  const registrations = config.registrations.map((reg) => {
    const { embeddedPopupRedirectUri, ...baseReg } = reg
    if (usePortalRedirect && embeddedPopupRedirectUri && config.embeddedOrigin) {
      return {
        ...baseReg,
        redirectUri: `${config.embeddedOrigin}/auth/oidc/child-callback/${PLATFORM_KEY}/${encodeURIComponent(reg.id)}`,
        popupRedirectUri: embeddedPopupRedirectUri,
      }
    }
    return baseReg
  })
  try {
    cachedOAuthClient = createPublicOAuthClient({
      activeResource: config.activeResource,
      registrations,
      fetch: (...args) => globalThis.fetch(...args),
      replaceLocation: (url) => window.history.replaceState(window.history.state, '', url),
    })
  } catch (err) {
    void err
    cachedOAuthClient = null
  }
  return cachedOAuthClient
}

export async function restoreAuthSession(): Promise<PublicOAuthIdentity | null> {
  const client = getOAuthClient()
  if (!client) return null
  const existing = client.identity()
  if (existing) return existing
  try {
    return await client.authorizeSilently()
  } catch (err) {
    void err
    return null
  }
}

export async function buildZongrenAuthHeaders(
  signal?: AbortSignal,
): Promise<Record<string, string>> {
  const token = await ensureTianquanAccessToken(signal)
  if (token) {
    return { Authorization: `Bearer ${token}` }
  }
  const client = getOAuthClient()
  if (!client) return {}
  try {
    const authority = client.authority()
    if (authority.beforeRequest) {
      await authority.beforeRequest(signal ?? new AbortController().signal)
    }
    if (client.identity()) {
      const header = authority.authorizationHeader()
      if (header) {
        return { Authorization: header }
      }
    }
  } catch (err) {
    void err
  }
  return {}
}

export function relayPopupCallback(registrationId: string): void {
  const config = readRuntimeOAuthConfig()
  const reg = config?.registrations.find((item) => item.id === registrationId)
  const redirectUri = reg?.popupRedirectUri ?? `${window.location.origin}${window.location.pathname}`
  relayPublicOAuthPopupCode(redirectUri, window)
}

export function resetZongrenAuthForTests(): void {
  cachedOAuthClient = undefined
  standaloneToken = null
  standaloneExpiresAtMs = null
}
