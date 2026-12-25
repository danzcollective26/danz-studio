// Carga por partes (D089): al abrir solo se baja Inicio; el resto llega cuando la app ya está en marcha.
import { lazy } from 'react'

const cargar = {
  Yo: () => import('./screens/Yo'),
  Notas: () => import('./screens/Notas'),
  Mesa: () => import('./screens/Mesa'),
  Agente: () => import('./screens/Agente'),
  Material: () => import('./screens/Material'),
  Reuniones: () => import('./screens/Reuniones'),
  Comunicados: () => import('./screens/Comunicados'),
  Contactos: () => import('./screens/Contactos'),
  Agenda: () => import('./screens/Agenda'),
  Tareas: () => import('./screens/Tareas'),
  Sello: () => import('./screens/Sello'),
  Llamada: () => import('./screens/Llamada'),
}

export const Yo = lazy(() => cargar.Yo().then((m) => ({ default: m.Yo })))
export const Notas = lazy(() => cargar.Notas().then((m) => ({ default: m.Notas })))
export const Mesa = lazy(() => cargar.Mesa().then((m) => ({ default: m.Mesa })))
export const Agente = lazy(() => cargar.Agente().then((m) => ({ default: m.Agente })))
export const Material = lazy(() => cargar.Material().then((m) => ({ default: m.Material })))
export const Reuniones = lazy(() => cargar.Reuniones().then((m) => ({ default: m.Reuniones })))
export const Comunicados = lazy(() => cargar.Comunicados().then((m) => ({ default: m.Comunicados })))
export const Contactos = lazy(() => cargar.Contactos().then((m) => ({ default: m.Contactos })))
export const Agenda = lazy(() => cargar.Agenda().then((m) => ({ default: m.Agenda })))
export const Tareas = lazy(() => cargar.Tareas().then((m) => ({ default: m.Tareas })))
export const Sello = lazy(() => cargar.Sello().then((m) => ({ default: m.Sello })))
export const Llamada = lazy(() => cargar.Llamada().then((m) => ({ default: m.Llamada })))

/** Baja las demás pantallas una a una, sin estorbar a lo que se está viendo. Devuelve cómo pararlo. */
export function adelantarPantallas(): () => void {
  let parado = false
  const t = window.setTimeout(async () => {
    for (const pantalla of Object.values(cargar)) {
      if (parado) return
      await pantalla().catch(() => null)
    }
  }, 2500)
  return () => { parado = true; window.clearTimeout(t) }
}
