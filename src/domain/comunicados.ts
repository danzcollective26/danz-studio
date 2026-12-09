// Comunicados (D059): estado de lectura por persona, como los checks de un chat.
export type Lectura = { announcement_id: string; member_id: string; opened_at: string; read_at: string | null }
export type EstadoLectura = 'enviado' | 'abierto' | 'leido'

export function estadoDe(lecturas: Lectura[], comunicado: string, miembro: string): EstadoLectura {
  const l = lecturas.find((x) => x.announcement_id === comunicado && x.member_id === miembro)
  return !l ? 'enviado' : l.read_at ? 'leido' : 'abierto'
}

/** Recuento para el autor: cuántos lo han abierto y leído (sin contarse a sí mismo). */
export function resumenLectura(lecturas: Lectura[], comunicado: string, miembros: string[], autor: string) {
  const destinatarios = miembros.filter((m) => m !== autor)
  const estados = destinatarios.map((m) => estadoDe(lecturas, comunicado, m))
  return {
    total: destinatarios.length,
    abiertos: estados.filter((e) => e !== 'enviado').length,
    leidos: estados.filter((e) => e === 'leido').length,
  }
}

export function haceCuanto(iso: string, ahora = Date.now()): string {
  const min = Math.max(0, Math.round((ahora - Date.parse(iso)) / 60000))
  if (min < 1) return 'ahora'
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.round(h / 24)
  if (d < 7) return `hace ${d} ${d === 1 ? 'día' : 'días'}`
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'Europe/Madrid' }).format(new Date(iso))
}
