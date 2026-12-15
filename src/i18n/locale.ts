import { changeLanguage, initI18n } from '@stellar-enclosure/stellar-enclosure-web-shared'
import i18next from 'i18next'
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import type { TianshuLocaleHost } from '../runtimeConfig'
import { ZONGREN_I18N_RESOURCES } from './catalogs'

export type ZongrenLocale = 'zh-CN' | 'en-US'

export const SUPPORTED_LOCALES: readonly ZongrenLocale[] = ['zh-CN', 'en-US']
export const LOCALE_STORAGE_KEY = 'stellar.portal.tianshu.locale'
export const LOCALE_CHANGE_EVENT = 'stellar:locale-change'

const fetchedRemoteLocales = new Set<string>()
const localeSubscribers = new Set<() => void>()

export function normalizeZongrenLocale(raw: unknown): ZongrenLocale {
  return typeof raw === 'string' && raw.trim().toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
}

export function getTianshuLocaleHost(): TianshuLocaleHost | undefined {
  if (typeof window === 'undefined') return undefined
  return window.$wujie?.props?.tianshuLocaleHost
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

function registerAllBundlesOnI18next(): void {
  for (const [lng, namespaces] of Object.entries(ZONGREN_I18N_RESOURCES)) {
    for (const [ns, bundle] of Object.entries(namespaces)) {
      if (i18next.isInitialized) {
        i18next.addResourceBundle(lng, ns, bundle, true, true)
      }
    }
  }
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
  if (fetchedRemoteLocales.has(locale)) return
  fetchedRemoteLocales.add(locale)
  try {
    const resp = await globalThis.fetch(
      `/tianshu/api/v1/tianshu/i18n/public/bundle?locale=${encodeURIComponent(locale)}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'Accept-Language': locale,
        },
        signal,
      },
    )
    if (!resp.ok) return
    const payload = (await resp.json()) as {
      readonly data?: {
        readonly namespace?: string
        readonly pageCode?: string
        readonly messages?: Record<string, unknown>
      }
      readonly messages?: Record<string, unknown>
    }
    const rawMessages = payload.data?.messages ?? payload.messages
    if (!rawMessages || typeof rawMessages !== 'object') return
    const cleanMessages: Record<string, string> = {}
    for (const [key, val] of Object.entries(rawMessages)) {
      if (typeof val === 'string' && val.trim()) {
        cleanMessages[key] = val
      }
    }
    if (Object.keys(cleanMessages).length > 0 && i18next.isInitialized) {
      const targetNs = payload.data?.pageCode || payload.data?.namespace || 'common'
      i18next.addResourceBundle(locale, targetNs, cleanMessages, true, true)
      notifyLocaleSubscribers()
    }
  } catch (err) {
    fetchedRemoteLocales.delete(locale)
    void err
  }
}

export async function switchZongrenLocale(
  rawNext: string,
  broadcast: boolean,
): Promise<boolean> {
  const normalized = normalizeZongrenLocale(rawNext)
  const changed = activeLocaleSnapshot !== normalized
  activeLocaleSnapshot = normalized
  registerAllBundlesOnI18next()
  await changeLanguage(normalized)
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
  fetchedRemoteLocales.clear()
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
  const locale = useSyncExternalStore(
    subscribeLocaleStore,
    getActiveZongrenLocale,
    getActiveZongrenLocale,
  )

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
