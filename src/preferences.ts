// Browser privacy controls can block even reading window.localStorage.
// React owns session state. Persistence is best effort.
export function preference(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Keep the current selection even if the browser refuses to save it.
  }
}
