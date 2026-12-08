// Lee (y borra) lo que otra app compartió con DANZ Studio. Lo guarda el service worker.
export type SharedPayload = { title: string; text: string; url: string; archivos: File[] }

export function takeSharedPayload(): Promise<SharedPayload | null> {
  return new Promise((resolve) => {
    if (!('indexedDB' in window)) return resolve(null)
    const open = indexedDB.open('danz-studio', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('compartido')
    open.onerror = () => resolve(null)
    open.onsuccess = () => {
      const tx = open.result.transaction('compartido', 'readwrite')
      const store = tx.objectStore('compartido')
      const get = store.get('pendiente')
      get.onsuccess = () => {
        const value = get.result as SharedPayload | undefined
        store.delete('pendiente')
        resolve(value ?? null)
      }
      get.onerror = () => resolve(null)
    }
  })
}
