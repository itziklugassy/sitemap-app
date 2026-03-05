// IndexedDB — permanent local storage, never clears with cache
const DB = 'SiteTreeEditor_v1', STORE = 'data'
let _db = null

async function open() {
  if (_db) return _db
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = e => e.target.result.createObjectStore(STORE)
    r.onsuccess = e => { _db = e.target.result; res(_db) }
    r.onerror = () => rej(r.error)
  })
}

export async function dbGet(key) {
  const db = await open()
  return new Promise((res, rej) => {
    const r = db.transaction(STORE, 'readonly').objectStore(STORE).get(key)
    r.onsuccess = () => res(r.result ?? null)
    r.onerror = () => rej(r.error)
  })
}

export async function dbSet(key, value) {
  const db = await open()
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(value, key)
    tx.oncomplete = () => res(true)
    tx.onerror = () => rej(tx.error)
  })
}
