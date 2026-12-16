// IndexedDB can store file handles and unsaved drafts without serializing the workspace.
let connection
function open() {
  if (!connection) connection = new Promise((resolve, reject) => {
    const req = indexedDB.open('mdviewer-disk', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('state')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return connection
}

export async function session(key, value) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('state', value === undefined ? 'readonly' : 'readwrite')
    const store = tx.objectStore('state')
    const req = value === undefined ? store.get(key) : store.put(value, key)
    tx.oncomplete = () => resolve(req.result)
    tx.onabort = () => reject(tx.error)
  })
}
