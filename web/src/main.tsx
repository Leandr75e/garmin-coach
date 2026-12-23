import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './themes-animes.css'
import App from './App.tsx'
import { FiletSecurite } from './components/FiletSecurite'

createRoot(document.getElementById('root')!).render(<StrictMode><FiletSecurite><App /></FiletSecurite></StrictMode>)

// Le "service worker" garde l'app en mémoire sur le téléphone : elle s'ouvre même sans réseau
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'))
}
