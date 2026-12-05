import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './lib/sync'
import './lib/theme'
try { if ((navigator as unknown as { standalone?: boolean }).standalone || matchMedia('(display-mode: standalone)').matches) document.documentElement.classList.add('standalone') } catch { /* ignore */ }
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
