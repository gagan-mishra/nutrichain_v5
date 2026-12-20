import axios from 'axios'

// In production, always call '/api' so Vercel rewrites keep auth cookie first-party.
const envBase = import.meta.env.VITE_API_BASE
const baseURL = import.meta.env.PROD ? '/api' : (envBase || '/api')

if (import.meta.env.PROD && envBase && envBase !== '/api') {
  console.warn('Ignoring VITE_API_BASE in production; using /api for cookie auth compatibility.')
}

function toDateStr(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function prioritizeCurrentFyRows(rows) {
  const today = toDateStr(new Date())
  return [...rows].sort((a, b) => {
    const aStart = String(a?.startDate || '').slice(0, 10)
    const aEnd = String(a?.endDate || '').slice(0, 10)
    const bStart = String(b?.startDate || '').slice(0, 10)
    const bEnd = String(b?.endDate || '').slice(0, 10)

    const aCurrent = Boolean(aStart && aEnd && aStart <= today && today <= aEnd)
    const bCurrent = Boolean(bStart && bEnd && bStart <= today && today <= bEnd)
    if (aCurrent !== bCurrent) return aCurrent ? -1 : 1

    // otherwise keep latest FY first
    return bStart.localeCompare(aStart)
  })
}

export const api = axios.create({ baseURL, withCredentials: true })

let pendingRequestCount = 0
const activityListeners = new Set()

function publishApiActivity() {
  activityListeners.forEach((listener) => listener(pendingRequestCount))
}

function startTracking(config) {
  config.__tracksApiActivity = true
  pendingRequestCount += 1
  publishApiActivity()
}

function stopTracking(config) {
  if (!config?.__tracksApiActivity) return
  config.__tracksApiActivity = false
  pendingRequestCount = Math.max(0, pendingRequestCount - 1)
  publishApiActivity()
}

export function subscribeApiActivity(listener) {
  activityListeners.add(listener)
  listener(pendingRequestCount)
  return () => activityListeners.delete(listener)
}

// One-time cleanup of legacy token storage (cookie auth is now used).
try { localStorage.removeItem('token') } catch { /* Storage may be disabled. */ }

api.interceptors.request.use((cfg) => {
  startTracking(cfg)
  const fyId = localStorage.getItem('fyId')
  // A report may request a different FY without changing the app's selection.
  if (fyId && !cfg.headers.has('X-Fy-Id')) cfg.headers['X-Fy-Id'] = fyId
  return cfg
})

// Global 401/440 handler: auto-logout on expired/invalid session
let isLoggingOut = false
api.interceptors.response.use(
  (res) => {
    stopTracking(res.config)
    const url = String(res?.config?.url || '')
    if (url.includes('/firms/fiscal-years') && Array.isArray(res.data)) {
      res.data = prioritizeCurrentFyRows(res.data)
    }
    return res
  },
  (error) => {
    stopTracking(error?.config)
    const status = error?.response?.status
    if (!isLoggingOut && (status === 401 || status === 440)) {
      try {
        isLoggingOut = true
        localStorage.removeItem('user')
        localStorage.removeItem('firmId')
        localStorage.removeItem('firmCtx')
        localStorage.removeItem('fyId')
        localStorage.removeItem('fyCtx')
      } finally {
        const url = new URL(window.location.href)
        if (url.pathname !== '/login') {
          window.location.replace('/login?expired=1')
        }
      }
    }
    return Promise.reject(error)
  }
)

// Auth helpers
export async function changePassword(currentPassword, newPassword) {
  return api.post('/auth/change-password', { currentPassword, newPassword })
}

export async function switchFirm(firmId) {
  return api.post('/auth/switch-firm', { firmId })
}

export async function logout() {
  try { await api.post('/auth/logout') } catch { /* Still clear local session state. */ }
  localStorage.removeItem('user')
  localStorage.removeItem('firmId')
  localStorage.removeItem('firmCtx')
  localStorage.removeItem('fyId')
  localStorage.removeItem('fyCtx')
}
