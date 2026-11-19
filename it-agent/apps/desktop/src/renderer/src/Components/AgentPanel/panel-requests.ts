/** Share concurrent reads; failed requests can always be retried. No timers. */
export function singleFlight<T>(read: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null
  return () => {
    if (!pending)
      pending = Promise.resolve()
        .then(read)
        .finally(() => {
          pending = null
        })
    return pending
  }
}
/** Static inventory/version are immutable for the lifetime of this renderer. */
export function cachedRead<T>(read: () => Promise<T>): () => Promise<T> {
  let cached: Promise<T> | null = null
  return () => {
    if (!cached)
      cached = Promise.resolve()
        .then(read)
        .catch((error) => {
          cached = null
          throw error
        })
    return cached
  }
}
export function operationGate(): { enter: () => boolean; leave: () => void } {
  let busy = false
  return {
    enter: () => {
      if (busy) return false
      busy = true
      return true
    },
    leave: () => {
      busy = false
    }
  }
}
