import { useCallback, useEffect, useState } from 'react'
import { supabase, type Member } from '../supabase'
import { Portada } from '../brand/Portada'
import { IconoPizarra, IconoBombilla, IconoCheck, IconoDebate, IconoPausa } from '../brand/Iconos'

type Column = 'nuevas' | 'debate' | 'aceptadas' | 'aparcadas'
type Item = { id: string; title: string; summary: string; area: string | null; board_column: Column; note_count: number; updated_at: string }

const ICONS = { nuevas: IconoBombilla, debate: IconoDebate, aceptadas: IconoCheck, aparcadas: IconoPausa }

const COLUMNS: { id: Column; label: string; help: string }[] = [
  { id: 'nuevas', label: 'Nuevas', help: 'Lo último que ha salido de las notas.' },
  { id: 'debate', label: 'En debate', help: 'Ideas sobre las que el colectivo está opinando.' },
  { id: 'aceptadas', label: 'Aceptadas', help: 'Lo que habéis decidido hacer.' },
  { id: 'aparcadas', label: 'Aparcadas', help: 'Buenas ideas para más adelante.' },
]

const ERRORS: Record<string, string> = {
  sin_clave: 'Falta conectar la IA: hay que añadir la clave de Claude en Supabase.',
  forbidden: 'Solo un administrador puede pedir la revisión.',
  agente: 'El agente no ha podido terminar. Inténtalo más tarde.',
}

/** La pizarra: tarjetas que ordena el agente de mesa y que el colectivo mueve de columna. */
export function Mesa({ member, onReuniones }: { member: Member; onReuniones: () => void }) {
  const [items, setItems] = useState<Item[]>([])
  const [column, setColumn] = useState<Column>('nuevas')
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!supabase) return
    const { data, error } = await supabase
      .from('studio_board_items')
      .select('id, title, summary, area, board_column, note_count, updated_at')
      .order('updated_at', { ascending: false })
      .limit(200)
    if (error) setStatus('No se ha podido cargar la pizarra.')
    else setItems((data ?? []) as Item[])
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function review() {
    if (!supabase || busy) return
    setBusy(true)
    setStatus('El agente de mesa está leyendo las notas…')
    const { data, error } = await supabase.functions.invoke('mesa-review', { method: 'POST', body: {} })
    setBusy(false)
    if (error) {
      let code = 'agente'
      try {
        const context = (error as { context?: Response }).context
        const body = context ? await context.json() : null
        if (body?.error) code = body.error
      } catch {
        // respuesta sin cuerpo: se queda el mensaje genérico
      }
      setStatus(ERRORS[code] ?? ERRORS.agente)
      return
    }
    const result = data as { nuevas?: number; actualizadas?: number; resumen?: string }
    setStatus(`${result.resumen ?? 'Revisión hecha.'} (${result.nuevas ?? 0} nuevas, ${result.actualizadas ?? 0} actualizadas)`)
    void load()
  }

  async function move(id: string, to: Column) {
    if (!supabase) return
    setItems((current) => current.map((item) => (item.id === id ? { ...item, board_column: to } : item)))
    const { error } = await supabase
      .from('studio_board_items')
      .update({ board_column: to, updated_at: new Date().toISOString() })
      .eq('id', id)
    if (error) {
      setStatus('No se ha podido mover la tarjeta.')
      void load()
    }
  }

  const shown = items.filter((item) => item.board_column === column)
  const current = COLUMNS.find((c) => c.id === column)!

  return (
    <section className="stack">
      <header className="hero">
        <p className="eyebrow">Pizarra del colectivo</p>
        <h1 className="titulo-grande">Mesa</h1>
      </header>

      <button type="button" className="recordatorio pronto" onClick={onReuniones}>
        <IconoPizarra className="recordatorio-icono" />
        <span className="recordatorio-texto">
          <strong>Reuniones</strong>
          <span>Orden del día, temporizador, acuerdos y acta</span>
        </span>
        <span className="pista-flecha" aria-hidden="true">›</span>
      </button>

      {member.role === 'admin' && (
        <div className="card stack">
          <p className="muted">El agente de mesa lee las notas nuevas (públicas y privadas, nunca las «solo para mí»), agrupa las ideas y actualiza la pizarra sin decir quién escribió las privadas.</p>
          <button className="button" onClick={() => void review()} disabled={busy}>
            {busy ? 'Revisando…' : 'Revisar notas ahora'}
          </button>
        </div>
      )}
      {status && <p role="status" className="muted">{status}</p>}

      <div className="baldosas cuatro" role="tablist" aria-label="Columnas de la pizarra">
        {COLUMNS.map((c) => {
          const n = items.filter((item) => item.board_column === c.id).length
          const Icon = ICONS[c.id]
          return (
            <button key={c.id} role="tab" aria-selected={column === c.id} className={`baldosa pop col-${c.id}${column === c.id ? ' elegida' : ''}`} onClick={() => setColumn(c.id)}>
              <Icon className="baldosa-icono" />
              <span className="baldosa-nombre">{c.label}</span>
              <span className="baldosa-detalle">{n}</span>
            </button>
          )
        })}
      </div>
      <p className="muted small">{current.help}</p>

      {shown.length === 0 && (
        <p className="muted">{items.length === 0 ? 'La pizarra está vacía. Escribid notas y el agente las ordenará aquí.' : 'Nada en esta columna.'}</p>
      )}
      <ul className="notes">
        {shown.map((item) => (
          <li key={item.id} className={`card note idea col-${item.board_column}`}>
            <div className="idea-cabecera">
              <Portada semilla={item.title} className="idea-arte" />
              <div>
                <h2 className="card-title">{item.title}</h2>
                <p className="note-meta">
                  {item.area && <span>{item.area}</span>}
                  <span>{item.note_count} {item.note_count === 1 ? 'nota' : 'notas'}</span>
                </p>
              </div>
            </div>
            {item.summary && <p className="note-body">{item.summary}</p>}
            <label className="move">
              Mover a
              <select value={item.board_column} onChange={(e) => void move(item.id, e.target.value as Column)}>
                {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </label>
          </li>
        ))}
      </ul>
    </section>
  )
}
