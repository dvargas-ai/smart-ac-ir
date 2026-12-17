import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import CloudSession from './CloudSession'
import { cloudMode } from './lib/cloud'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {cloudMode ? <CloudSession><App /></CloudSession> : <App />}
  </React.StrictMode>,
)

if (import.meta.env.PROD && window.isSecureContext && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}service-worker.js`).catch((error: unknown) => {
    console.warn('No se pudo activar el modo sin conexión de Brisa.', error)
  })
}
