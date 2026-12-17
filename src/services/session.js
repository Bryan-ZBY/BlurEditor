// IndexedDB can store file handles and unsaved drafts.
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

// A file picked on its own has no parent path. Match only handles the browser
// verifies, including when the same file is later opened through a directory.
export async function webFileIdentity(handle) {
  const key = 'web-ids:' + handle.name
  const match = () => matchFile(key, handle)
  return navigator.locks ? navigator.locks.request(key, match) : match()
}

async function matchFile(key, handle) {
  const known = await session(key) || []
  for (const [index, item] of known.entries()) {
    if (await handle.isSameEntry(item.handle).catch(() => false))
      return { fileKey: item.id, ordinal: index + 1 }
  }
  const id = crypto.randomUUID()
  known.push({ id, handle })
  await session(key, known)
  return { fileKey: id, ordinal: known.length }
}
