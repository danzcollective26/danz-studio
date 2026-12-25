import { Ic } from '../brand/Ic'
import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Fila = {
  member_id: string; display_name: string; entered: boolean; letter_seen: boolean; tasks_done: number; tasks_total: number
  last_seen: string | null; screens: Record<string, number>; notes: number; feedback: number
}
type Opinion = { id: string; kind: 'opinion' | 'error'; body: string; screen: string | null; mood: string | null; created_at: string; studio_members: { display_name: string } | null }

const NOMBRES: Record<string, string> = {
  inicio: 'Inicio', notas: 'Notas', mesa: 'Mesa', material: 'Material', agente: 'Agente', yo: 'Yo', reuniones: 'Reuniones',
  comunicados: 'Comunicados', contactos: 'Contactos', agenda: 'Agenda', sello: 'Sello', llamada: 'Llamada', tareas: 'Tareas', carta: 'Carta', guia: 'Guía',
}
const CARA: Record<string, string> = { bien: '😍', regular: '🤔', mal: '😵‍💫' }

function cuando(iso: string | null) {
  if (!iso) return 'nunca'
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  if (min < 60) return `hace ${Math.max(min, 1)} min`
  if (min < 1440) return `hace ${Math.round(min / 60)} h`
  return `hace ${Math.round(min / 1440)} d`
}

/** Panel del estreno para el administrador: quién entra, qué usa y qué opina. */
export function Estreno({ yo }: { yo: string }) {
  const [filas, setFilas] = useState<Fila[]>([])
  const [opiniones, setOpiniones] = useState<Opinion[]>([])
  const [verFallos, setVerFallos] = useState(false)
  const [acceso, setAcceso] = useState<{ id: string; codigo?: string; texto: string } | null>(null)

  useEffect(() => {
    if (!supabase) return
    void supabase.rpc('studio_estreno').then(({ data }) => setFilas((data ?? []) as Fila[]))
    void supabase
      .from('studio_feedback')
      .select('id, kind, body, screen, mood, created_at, studio_members(display_name)')
      .order('created_at', { ascending: false })
      .limit(60)
      .then(({ data }) => setOpiniones((data ?? []) as unknown as Opinion[]))
  }, [])

  /** Libera sus móviles y le da un código nuevo para volver a entrar (D084). */
  async function liberar(f: Fila) {
    if (!supabase || !window.confirm(`¿Liberar los móviles de ${f.display_name}? Saldrá de la app en todos y tendrá que entrar con un código nuevo. No se borra nada suyo.`)) return
    setAcceso({ id: f.member_id, texto: 'Un momento…' })
    // Primero el código: si algo falla, no se queda fuera sin forma de volver.
    const { data: codigo, error: sinCodigo } = await supabase.rpc('studio_create_invitation', { p_member: f.member_id })
    if (sinCodigo || typeof codigo !== 'string') { setAcceso({ id: f.member_id, texto: 'No se ha podido crear el código. No se ha cambiado nada.' }); return }
    const { error } = await supabase.rpc('studio_free_logins', { p_member: f.member_id })
    const bonito = codigo.match(/.{1,4}/g)?.join('-') ?? codigo
    setAcceso({ id: f.member_id, codigo: bonito, texto: error ? 'No se han podido liberar sus móviles. Prueba otra vez.' : 'Listo. Mándale este código solo a él; vale 14 días.' })
  }

  const dentro = filas.filter((f) => f.entered).length
  const lista = opiniones.filter((o) => (verFallos ? o.kind === 'error' : o.kind === 'opinion'))
  const fallos = opiniones.filter((o) => o.kind === 'error').length

  return (
    <div className="card stack">
      <h2>Estreno</h2>
      <p className="muted small">Quién ha entrado, qué usa en los últimos 7 días y qué opina. No ves sus chats con el agente ni sus notas privadas.</p>
      <div className="estreno-resumen">
        <span><strong>{dentro}</strong>/{filas.length} dentro</span>
        <span><strong>{filas.filter((f) => f.letter_seen).length}</strong> cartas leídas</span>
        <span><strong>{opiniones.filter((o) => o.kind === 'opinion').length}</strong> opiniones</span>
      </div>
      <ul className="estreno-lista">
        {filas.map((f) => {
          const top = Object.entries(f.screens).sort((a, b) => b[1] - a[1]).slice(0, 4)
          return (
            <li key={f.member_id} className={f.entered ? '' : 'fuera'}>
              <div className="estreno-cabeza">
                <strong>{f.display_name}</strong>
                <span className="muted small">{f.entered ? cuando(f.last_seen) : 'sin entrar'}</span>
              </div>
              {f.entered && (
                <p className="muted small">
                  {f.letter_seen ? 'Carta ✓' : 'Carta sin abrir'} · Misiones {f.tasks_done}/{f.tasks_total} · {f.notes} notas · {f.feedback} opiniones
                </p>
              )}
              {top.length > 0 && (
                <div className="estreno-usos">{top.map(([s, n]) => <span key={s} className="etiqueta">{NOMBRES[s] ?? s} {n}</span>)}</div>
              )}
              {f.entered && f.member_id !== yo && (
                <button type="button" className="enlace-suave" onClick={() => void liberar(f)}><Ic n="movil" /> Liberar sus móviles</button>
              )}
              {acceso?.id === f.member_id && (
                <div role="status">
                  <p className="muted small">{acceso.texto}</p>
                  {acceso.codigo && <p className="token">{acceso.codigo}</p>}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <div className="fila-chips">
        <button type="button" className={verFallos ? 'chip' : 'chip on'} onClick={() => setVerFallos(false)}>Opiniones</button>
        <button type="button" className={verFallos ? 'chip on' : 'chip'} onClick={() => setVerFallos(true)}>Fallos ({fallos})</button>
      </div>
      {lista.length === 0 && <p className="muted small">{verFallos ? 'Ningún fallo.' : 'Aún no hay opiniones.'}</p>}
      <ul className="estreno-opiniones">
        {lista.map((o) => (
          <li key={o.id}>
            <p className="muted small">{o.mood ? `${CARA[o.mood] ?? ''} ` : ''}{o.studio_members?.display_name ?? 'Alguien'} · {NOMBRES[o.screen ?? ''] ?? o.screen ?? ''} · {cuando(o.created_at)}</p>
            <p>{o.body}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}
