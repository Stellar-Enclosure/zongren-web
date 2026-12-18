import { changeLanguage, initI18n } from '@stellar-enclosure/stellar-enclosure-web-shared'
import i18next from 'i18next'
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { TianshuLocaleHost } from '../runtimeConfig'
import { ZONGREN_I18N_RESOURCES } from './catalogs'

export type ZongrenLocale = 'zh-CN' | 'en-US'

export const SUPPORTED_LOCALES: readonly ZongrenLocale[] = ['zh-CN', 'en-US']
export const LOCALE_STORAGE_KEY = 'stellar.portal.tianshu.locale'
export const LOCALE_CHANGE_EVENT = 'stellar:locale-change'
export const ZONGREN_APP_CODE = 'zongren'
export const ZONGREN_RUNTIME_PAGE_CODES: readonly string[] = [
  'common',
  'zongren.common',
  'zongren.overview',
  'zongren.customers',
  'zongren.clients',
  'zongren.sessions',
  'zongren.auth',
]

const RUNTIME_CACHE_TTL_MS = 30_000

export interface TianshuRuntimePagesPayload {
  readonly locale: string
  readonly defaultLocale: string
  readonly pages: Readonly<Record<string, Readonly<Record<string, string>>>>
  readonly elements: Readonly<Record<string, string>>
}

interface CachedRuntimePages {
  readonly data: TianshuRuntimePagesPayload
  readonly expiresAt: number
}

const runtimePagesCache = new Map<string, CachedRuntimePages>()
const inflightRuntimePages = new Map<string, Promise<TianshuRuntimePagesPayload>>()
const localeSubscribers = new Set<() => void>()

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function normalizeZongrenLocale(raw: unknown): ZongrenLocale {
  if (typeof raw === 'string') {
    return raw.trim().toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
  }
  if (isRecord(raw) && typeof raw.locale === 'string') {
    return raw.locale.trim().toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
  }
  return 'zh-CN'
}

export function getTianshuLocaleHost(): TianshuLocaleHost | undefined {
  if (typeof window === 'undefined') return undefined
  return window.$wujie?.props?.tianshuLocaleHost
}

function resolveAccessToken(): string | null {
  const keys = ['stellar.tianquan.access_token', 'tianquan_access_token', 'access_token']
  for (const key of keys) {
    try {
      const value = window.sessionStorage.getItem(key) || window.localStorage.getItem(key)
      if (value && value.trim()) return value.trim()
    } catch {
      // ignore storage errors
    }
  }
  return null
}

export function readPreferredZongrenLocale(): ZongrenLocale {
  const hostPref = getTianshuLocaleHost()?.getPreferredLocale()
  if (hostPref) {
    return normalizeZongrenLocale(hostPref)
  }
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    if (stored) return normalizeZongrenLocale(stored)
  } catch (err) {
    void err
  }
  try {
    if (window.parent && window.parent !== window) {
      const parentStored = window.parent.localStorage.getItem(LOCALE_STORAGE_KEY)
      if (parentStored) return normalizeZongrenLocale(parentStored)
    }
  } catch (err) {
    void err
  }
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('en')) {
    return 'en-US'
  }
  return 'zh-CN'
}

let activeLocaleSnapshot: ZongrenLocale = 'zh-CN'
let runtimeOverlayRevision = 0

function notifyLocaleSubscribers(): void {
  for (const listener of localeSubscribers) {
    listener()
  }
}

function subscribeLocaleStore(listener: () => void): () => void {
  localeSubscribers.add(listener)
  return () => {
    localeSubscribers.delete(listener)
  }
}

export function getActiveZongrenLocale(): ZongrenLocale {
  return activeLocaleSnapshot
}

function getLocaleSnapshotKey(): string {
  return `${activeLocaleSnapshot}:${runtimeOverlayRevision}`
}

function registerAllBundlesOnI18next(): void {
  for (const [lng, namespaces] of Object.entries(ZONGREN_I18N_RESOURCES)) {
    for (const [ns, bundle] of Object.entries(namespaces)) {
      if (i18next.isInitialized) {
        i18next.addResourceBundle(lng, ns, bundle, true, true)
      }
    }
  }
}

function extractCleanStringMap(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' && v.trim()) {
      out[k] = v
    }
  }
  return out
}

export async function fetchTianshuRuntimePages(options: {
  readonly locale: ZongrenLocale
  readonly pageCodes?: readonly string[]
  readonly appCode?: string
  readonly signal?: AbortSignal
  readonly force?: boolean
}): Promise<TianshuRuntimePagesPayload> {
  const locale = normalizeZongrenLocale(options.locale)
  const appCode = (options.appCode ?? ZONGREN_APP_CODE).trim()
  const codes = [
    ...new Set(
      (options.pageCodes ?? ZONGREN_RUNTIME_PAGE_CODES).map((c) => c.trim()).filter(Boolean),
    ),
  ]
  if (codes.length === 0 || typeof globalThis.fetch !== 'function') {
    return { locale, defaultLocale: 'zh-CN', pages: {}, elements: {} }
  }

  const cacheKey = `${appCode}|${locale}|${codes.join(',')}`
  const now = Date.now()
  if (!options.force) {
    const cached = runtimePagesCache.get(cacheKey)
    if (cached && cached.expiresAt > now) {
      return cached.data
    }
    const inflight = inflightRuntimePages.get(cacheKey)
    if (inflight) {
      return inflight
    }
  }

  const query = `pageCodes=${codes.map((c) => encodeURIComponent(c)).join(',')}&locale=${encodeURIComponent(locale)}&appCode=${encodeURIComponent(appCode)}`
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': locale,
  }
  const token = resolveAccessToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const req = globalThis
    .fetch(`/tianshu/api/v1/tianshu/i18n/runtime/pages?${query}`, {
      method: 'GET',
      headers,
      credentials: 'same-origin',
      signal: options.signal,
    })
    .then(async (resp) => {
      if (!resp.ok) {
        throw new Error(`Tianshu runtime i18n failed (${resp.status})`)
      }
      const raw: unknown = await resp.json()
      if (!isRecord(raw) || raw.success === false || !isRecord(raw.data)) {
        throw new Error('Invalid Tianshu runtime i18n payload')
      }
      const data = raw.data
      const pages: Record<string, Record<string, string>> = {}
      if (isRecord(data.pages)) {
        for (const [pageCode, entries] of Object.entries(data.pages)) {
          const clean = extractCleanStringMap(entries)
          if (Object.keys(clean).length > 0) {
            pages[pageCode] = clean
          }
        }
      }
      const elements = extractCleanStringMap(data.elements)
      const result: TianshuRuntimePagesPayload = {
        locale: typeof data.locale === 'string' ? data.locale : locale,
        defaultLocale: typeof data.defaultLocale === 'string' ? data.defaultLocale : 'zh-CN',
        pages,
        elements,
      }
      runtimePagesCache.set(cacheKey, { data: result, expiresAt: Date.now() + RUNTIME_CACHE_TTL_MS })
      return result
    })
    .finally(() => {
      inflightRuntimePages.delete(cacheKey)
    })

  inflightRuntimePages.set(cacheKey, req)
  return req
}

export function bootstrapZongrenI18n(): ZongrenLocale {
  const initial = readPreferredZongrenLocale()
  activeLocaleSnapshot = initial
  void initI18n({
    defaultNS: 'common',
    lng: initial,
    resources: ZONGREN_I18N_RESOURCES,
  }).then(async () => {
    registerAllBundlesOnI18next()
    if (i18next.language !== activeLocaleSnapshot) {
      await changeLanguage(activeLocaleSnapshot)
    }
    notifyLocaleSubscribers()
    void tryMergeRemoteTianshuBundle(activeLocaleSnapshot)
  })
  registerAllBundlesOnI18next()
  if (i18next.isInitialized && i18next.language !== initial) {
    void changeLanguage(initial)
  }
  notifyLocaleSubscribers()
  return initial
}

export async function tryMergeRemoteTianshuBundle(
  locale: ZongrenLocale,
  signal?: AbortSignal,
): Promise<void> {
  try {
    const payload = await fetchTianshuRuntimePages({
      locale,
      pageCodes: ZONGREN_RUNTIME_PAGE_CODES,
      appCode: ZONGREN_APP_CODE,
      signal,
    })
    if (!i18next.isInitialized) return
    let mergedAny = false
    for (const [pageCode, entries] of Object.entries(payload.pages)) {
      if (Object.keys(entries).length === 0) continue
      i18next.addResourceBundle(locale, pageCode, entries, true, true)
      if (pageCode === `${ZONGREN_APP_CODE}.common`) {
        i18next.addResourceBundle(locale, 'common', entries, true, true)
      }
      mergedAny = true
    }
    if (!mergedAny && Object.keys(payload.elements).length > 0) {
      i18next.addResourceBundle(locale, 'common', payload.elements, true, true)
      mergedAny = true
    }
    if (mergedAny) {
      runtimeOverlayRevision += 1
      i18next.emit('loaded', { [locale]: true })
      notifyLocaleSubscribers()
    }
  } catch (err) {
    void err
  }
}

export async function switchZongrenLocale(
  rawNext: unknown,
  broadcast: boolean,
): Promise<boolean> {
  const normalized = normalizeZongrenLocale(rawNext)
  const changed = activeLocaleSnapshot !== normalized
  activeLocaleSnapshot = normalized
  registerAllBundlesOnI18next()
  if (i18next.isInitialized) {
    await changeLanguage(normalized)
  }
  if (broadcast) {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, normalized)
    } catch (err) {
      void err
    }
    try {
      document.documentElement.lang = normalized
      window.dispatchEvent(new CustomEvent(LOCALE_CHANGE_EVENT, { detail: normalized }))
    } catch (err) {
      void err
    }
    try {
      if (window.parent && window.parent !== window) {
        window.parent.localStorage.setItem(LOCALE_STORAGE_KEY, normalized)
        window.parent.dispatchEvent(new CustomEvent(LOCALE_CHANGE_EVENT, { detail: normalized }))
      }
    } catch (err) {
      void err
    }
  } else {
    try {
      document.documentElement.lang = normalized
    } catch (err) {
      void err
    }
  }
  if (changed) {
    notifyLocaleSubscribers()
  }
  void tryMergeRemoteTianshuBundle(normalized)
  return true
}

export function resetRemoteBundleCacheForTests(): void {
  runtimePagesCache.clear()
  inflightRuntimePages.clear()
  runtimeOverlayRevision = 0
}

let bridgeListenersMounted = 0
let bridgeCleanup: (() => void) | undefined

function attachGlobalLocaleBridge(): () => void {
  bridgeListenersMounted += 1
  if (bridgeListenersMounted === 1) {
    const initial = readPreferredZongrenLocale()
    if (initial !== activeLocaleSnapshot) {
      void switchZongrenLocale(initial, false)
    } else {
      void tryMergeRemoteTianshuBundle(initial)
    }

    const host = getTianshuLocaleHost()
    const disconnectHost = host?.connect({
      locale: activeLocaleSnapshot,
      locales: SUPPORTED_LOCALES,
      changeLocale: (nextLocale: string) => switchZongrenLocale(nextLocale, false),
    })

    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === LOCALE_STORAGE_KEY) {
        void switchZongrenLocale(readPreferredZongrenLocale(), false)
      }
    }
    const onCustomLocale = (ev: Event) => {
      const detail = (ev as CustomEvent<unknown>).detail
      const next = detail ? normalizeZongrenLocale(detail) : readPreferredZongrenLocale()
      void switchZongrenLocale(next, false)
    }

    window.addEventListener('storage', onStorage)
    window.addEventListener(LOCALE_CHANGE_EVENT, onCustomLocale)

    let removeParent: (() => void) | undefined
    try {
      if (window.parent && window.parent !== window) {
        const parentWin = window.parent
        parentWin.addEventListener(LOCALE_CHANGE_EVENT, onCustomLocale)
        removeParent = () => parentWin.removeEventListener(LOCALE_CHANGE_EVENT, onCustomLocale)
      }
    } catch (err) {
      void err
    }

    bridgeCleanup = () => {
      disconnectHost?.()
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(LOCALE_CHANGE_EVENT, onCustomLocale)
      removeParent?.()
    }
  }

  return () => {
    bridgeListenersMounted = Math.max(0, bridgeListenersMounted - 1)
    if (bridgeListenersMounted === 0) {
      bridgeCleanup?.()
      bridgeCleanup = undefined
    }
  }
}

export function useZongrenLocale() {
  const snapshotKey = useSyncExternalStore(
    subscribeLocaleStore,
    getLocaleSnapshotKey,
    getLocaleSnapshotKey,
  )
  const locale = (snapshotKey.split(':')[0] || activeLocaleSnapshot) as ZongrenLocale

  useEffect(() => attachGlobalLocaleBridge(), [])

  const setLocale = useCallback((next: ZongrenLocale) => {
    void switchZongrenLocale(next, true)
  }, [])

  const toggleLocale = useCallback(() => {
    const next: ZongrenLocale = activeLocaleSnapshot === 'en-US' ? 'zh-CN' : 'en-US'
    void switchZongrenLocale(next, true)
  }, [])

  return {
    locale,
    isEn: locale === 'en-US',
    setLocale,
    toggleLocale,
  }
}

export function useZongrenPageI18n(pageCodes: readonly string[] = ZONGREN_RUNTIME_PAGE_CODES) {
  const { locale, isEn, setLocale, toggleLocale } = useZongrenLocale()
  const codesKey = pageCodes.join(',')
  const [elements, setElements] = useState<Readonly<Record<string, string>>>({})

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const codes = codesKey.split(',').filter(Boolean)
    void fetchTianshuRuntimePages({
      locale,
      pageCodes: codes,
      appCode: ZONGREN_APP_CODE,
      signal: controller.signal,
    })
      .then((payload) => {
        if (active) setElements(payload.elements)
      })
      .catch(() => {
        if (active) setElements({})
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [locale, codesKey])

  const t = useCallback(
    (key: string, fallbackText?: string): string => elements[key] ?? fallbackText ?? key,
    [elements],
  )

  return useMemo(
    () => ({ locale, isEn, setLocale, toggleLocale, elements, t }),
    [locale, isEn, setLocale, toggleLocale, elements, t],
  )
}
