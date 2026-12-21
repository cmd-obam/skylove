const accessListeners = new Set()

let accessCache = null
let accessPromise = null
let accessGeneration = 0
let accessUserId = null
const signedUrlCache = new Map()

export function getDailyQtAccessCache() {
  return accessCache
}

export function setDailyQtAccessCache(value) {
  accessCache = value
  accessUserId = value?.userId ?? accessUserId
  accessListeners.forEach((listener) => listener(value))
}

export function getDailyQtAccessPromise() {
  return accessPromise
}

export function setDailyQtAccessPromise(promise) {
  accessPromise = promise
}

export function getDailyQtAccessGeneration() {
  return accessGeneration
}

export function getDailyQtAccessUserId() {
  return accessUserId
}

export function subscribeDailyQtAccess(listener) {
  accessListeners.add(listener)
  return () => accessListeners.delete(listener)
}

export function getCachedSignedUrl(path) {
  const cached = signedUrlCache.get(path)
  if (!cached) {
    return null
  }

  if (cached.expiresAt <= Date.now()) {
    signedUrlCache.delete(path)
    return null
  }

  return cached.url
}

export function setCachedSignedUrl(path, url, ttlMs = 50 * 60 * 1000) {
  signedUrlCache.set(path, {
    url,
    expiresAt: Date.now() + ttlMs,
  })
}

export function markDailyQtAccessRevalidating(userId) {
  if (!accessCache || accessCache.userId !== userId || !accessCache.canAccess) {
    return accessCache
  }

  const next = {
    ...accessCache,
    status: 'revalidating',
  }
  setDailyQtAccessCache(next)
  return next
}

export function clearDailyQtCache() {
  accessGeneration += 1
  accessCache = null
  accessPromise = null
  accessUserId = null
  signedUrlCache.clear()
  accessListeners.forEach((listener) => listener({ cleared: true, generation: accessGeneration }))
}
