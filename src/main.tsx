import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { ready } from './lib/store'
import './lib/sync'
import './lib/theme'
try { if ((navigator as unknown as { standalone?: boolean }).standalone || matchMedia('(display-mode: standalone)').matches) document.documentElement.classList.add('standalone') } catch { /* ignore */ }
void ready.then(() => ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>))

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js').catch(() => {
    console.warn('無法安裝離線快取')
  })
}
