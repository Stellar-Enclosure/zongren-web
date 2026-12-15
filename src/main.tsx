import { AdminThemeProvider, I18nProvider, injectTokens } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import 'antd/dist/reset.css'
import { StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import App from './App'
import { bootstrapZongrenI18n } from './i18n/locale'
import './index.css'

injectTokens()
bootstrapZongrenI18n()

let root: Root | undefined
let queryClient: QueryClient | undefined

const mount = (): void => {
  if (root) return
  queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  })
  root = createRoot(document.getElementById('root')!)
  root.render(
    <StrictMode>
      <I18nProvider>
        <AdminThemeProvider>
          <QueryClientProvider client={queryClient}>
            <App />
          </QueryClientProvider>
        </AdminThemeProvider>
      </I18nProvider>
    </StrictMode>,
  )
}

const unmount = (): void => {
  try {
    root?.unmount()
  } finally {
    queryClient?.clear()
    queryClient = undefined
    root = undefined
  }
}

if (window.__POWERED_BY_WUJIE__) {
  window.__WUJIE_MOUNT = mount
  window.__WUJIE_UNMOUNT = unmount
  window.__WUJIE?.mount?.()
} else {
  mount()
}
