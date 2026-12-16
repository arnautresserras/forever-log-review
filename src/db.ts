import type { PullRecord } from './history.ts'

const STORE = 'pulls'

let db: Promise<IDBDatabase> | undefined

function open(): Promise<IDBDatabase> {
  db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('forever-log-review', 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'key' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return db
}

function committed(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
}

export async function allRecords(): Promise<PullRecord[]> {
  const req = (await open()).transaction(STORE).objectStore(STORE).getAll()
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result as PullRecord[])
    req.onerror = () => reject(req.error)
  })
}

// `put` overwrites a record with the same key (plan 006 D1).
export async function putRecords(records: PullRecord[]): Promise<void> {
  const tx = (await open()).transaction(STORE, 'readwrite')
  for (const r of records) tx.objectStore(STORE).put(r)
  return committed(tx)
}

export async function deleteRecords(keys: string[]): Promise<void> {
  const tx = (await open()).transaction(STORE, 'readwrite')
  for (const k of keys) tx.objectStore(STORE).delete(k)
  return committed(tx)
}
