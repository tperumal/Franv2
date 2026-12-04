// Last-known data, kept on the phone so FRAN opens without signal.
const PREFIX = 'fran-cache:'

export function readCache(key, fallback = null) {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export function writeCache(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // Storage full or blocked: the app still works online.
  }
}

export function clearCache() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(PREFIX) || key === OUTBOX_KEY) localStorage.removeItem(key)
  }
}

export const OUTBOX_KEY = 'fran-outbox'

// True when a failed request looks like no connection rather than a real refusal.
export function isNetworkError(error) {
  if (!error) return false
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const text = `${error.message ?? ''} ${error.details ?? ''}`
  return /failed to fetch|network|load failed|fetch failed|timed? ?out/i.test(text)
}
