import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import './styles/myEchoProfile.css'
import './styles/profileEnhancements.css'
import './styles/rtl.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { initI18n } from './i18n'

// Register Progressive Web App service worker
registerSW({
  immediate: true,
  onNeedRefresh() {
    console.log('Echoes update available, reloading cache...');
  },
  onOfflineReady() {
    console.log('Echoes sanctuary cached and ready for offline reflection.');
  }
});

initI18n().finally(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  )
})
