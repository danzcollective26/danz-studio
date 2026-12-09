// Service worker mínimo: guarda la carcasa de la app para abrirla sin conexión.
// Nunca guarda llamadas a Supabase ni datos de notas.
const CACHE = 'danz-studio-v3'
const SHELL = ['/', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/icon-180.png']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

// «Compartir → DANZ Studio» desde WhatsApp u otra app (Android con la app instalada).
// Se guarda lo compartido en IndexedDB y se abre la pestaña Notas para revisarlo.
function guardarCompartido(datos) {
  return new Promise((resolve, reject) => {
    const abrir = indexedDB.open('danz-studio', 1)
    abrir.onupgradeneeded = () => abrir.result.createObjectStore('compartido')
    abrir.onerror = () => reject(abrir.error)
    abrir.onsuccess = () => {
      const tx = abrir.result.transaction('compartido', 'readwrite')
      tx.objectStore('compartido').put(datos, 'pendiente')
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    }
  })
}

async function recibirCompartido(request) {
  try {
    const form = await request.formData()
    const archivos = form.getAll('archivos').filter((item) => item instanceof File)
    await guardarCompartido({
      title: form.get('title') || '',
      text: form.get('text') || '',
      url: form.get('url') || '',
      archivos,
      recibido: Date.now(),
    })
  } catch (error) {
    // Si falla, se abre igualmente Notas para que la persona lo intente de nuevo.
  }
  return Response.redirect('/?pestana=notas&compartido=1', 303)
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/compartir') {
    event.respondWith(recibirCompartido(request))
    return
  }
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    // La página siempre desde la red si hay conexión; si no, la carcasa guardada.
    event.respondWith(fetch(request).catch(() => caches.match('/')))
    return
  }
  if (url.pathname.startsWith('/assets/')) {
    // Archivos con huella en el nombre: se pueden guardar sin riesgo.
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put(request, copy))
        }
        return response
      })),
    )
  }
})

// Avisos en el móvil: se muestran aunque la app esté cerrada.
self.addEventListener('push', (event) => {
  let datos = {}
  try { datos = event.data ? event.data.json() : {} } catch (error) { datos = { body: event.data ? event.data.text() : '' } }
  const titulo = typeof datos.title === 'string' && datos.title ? datos.title.slice(0, 120) : 'DANZ Studio'
  const url = typeof datos.url === 'string' && datos.url.startsWith('/') ? datos.url : '/'
  event.waitUntil(self.registration.showNotification(titulo, {
    body: typeof datos.body === 'string' ? datos.body.slice(0, 300) : '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: typeof datos.tag === 'string' ? datos.tag.slice(0, 80) : undefined,
    data: { url },
  }))
})

// Tocar el aviso abre la app en la pestaña que toca (o la trae al frente si ya está abierta).
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const destino = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      for (const ventana of ventanas) {
        if (ventana.url.startsWith(self.location.origin) && 'focus' in ventana) {
          return ventana.navigate(destino).then((v) => (v || ventana).focus())
        }
      }
      return self.clients.openWindow(destino)
    }),
  )
})
