import { mountStellarConsole } from '@stellar-enclosure/stellar-enclosure-web-shared'
import 'antd/dist/reset.css'
import { App } from './app/App'
import { zongrenI18n } from './i18n'
import './index.css'

mountStellarConsole(() => <App />, {
  beforeMount: () => {
    void zongrenI18n.ensureInitialized()
  },
})
