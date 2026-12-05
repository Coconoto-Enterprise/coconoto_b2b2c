import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

/**
 * Stale-chunk recovery.
 *
 * Vite names every route chunk with a content hash. When a new deployment goes
 * live while someone still has an old tab open, the entry bundle in that tab
 * asks for chunk names that no longer exist and every lazy route fails with
 * `Failed to fetch dynamically imported module` — a white screen until the
 * visitor reloads by hand.
 *
 * Vite fires `vite:preloadError` for exactly this case. Reloading once picks up
 * the new manifest and the route loads normally. The sessionStorage guard keeps
 * a genuinely broken deploy from putting the tab in a reload loop.
 */
const RELOAD_FLAG = 'coconoto_chunk_reload_at'

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()

  const last = Number(window.sessionStorage.getItem(RELOAD_FLAG) || 0)
  if (Date.now() - last < 10000) return

  try {
    window.sessionStorage.setItem(RELOAD_FLAG, String(Date.now()))
  } catch {
    // Private mode can block sessionStorage; reloading is still the right move.
  }

  window.location.reload()
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
