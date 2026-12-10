import { useCallback, useEffect, useState } from 'react'
import { supabase, type Member } from '../supabase'
import { YeppoFlor } from '../brand/YeppoFlor'
import { IconoPizarra, IconoTelefono, IconoCorazon } from '../brand/Iconos'

type Column = 'nuevas' | 'debate' | 'aceptadas' | 'aparcadas'
type Item = { id: string; title: string; summary: string; area: string | null; board_column: Column; note_count: number; updated_at: string }
type Voto = { item_id: string; member_id: string }

const COLUMNS: { id: Column; label: string; emoji: string; help: string; accion: string }[] = [
  { id: 'nuevas', label: 'Nuevas', emoji: '✨', help: 'Lo último que ha salido de vuestras notas.', accion: 'A nuevas' },
  { id: 'debate', label: 'Debate', emoji: '💬', help: 'Ideas sobre las que estáis opinando.', accion: 'A debate' },
  { id: 'aceptadas', label: 'Sí', emoji: '✅', help: 'Lo que habéis decidido hacer.', accion: 'Aceptar' },
  { id: 'aparcadas', label: 'Luego', emoji: '⏸️', help: 'Buenas ideas para más adelante.', accion: 'Aparcar' },
]

const AREAS: [RegExp, string, string][] = [
  [/fiest|danzers|evento|bolo/i, '🎉', 'tono-fiesta'],
  [/red|insta|tiktok|conten|reel/i, '📱', 'tono-redes'],
  [/ropa|merch|camis|moda/i, '👕', 'tono-ropa'],
  [/dj|music|músic|sello|disco|track/i, '🎧', 'tono-musica'],
  [/3d|impres/i, '🖨️', 'tono-3d'],
  [/dinero|econom|cuota|pago/i, '💶', 'tono-dinero'],
]
function estilo(area: string | null): [string, string] {
  for (const [re, emoji, tono] of AREAS) if (area && re.test(area)) return [emoji, tono]
  return ['💡', 'tono-idea']
}

const ERRORS: Record<string, string> = {
  sin_clave: 'Falta conectar la IA: hay que añadir la clave de Claude en Supabase.',
  forbidden: 'Solo un administrador puede pedir la revisión.',
  agente: 'El agente no ha podido terminar. Inténtalo más tarde.',
}

/** La pizarra: ideas que ordena el agente de mesa; el colectivo las apoya y las mueve. */
export function Mesa({ member, onReuniones, onLlamada }: { member: Member; onReuniones: () => void; onLlamada: () => void }) {
  const [items, setItems] = useState<Item[]>([])
  const [votos, setVotos] = useState<Voto[]>([])
  const [column, setColumn] = useState<Column>('nuevas')
  const [abierta, setAbierta] = useState<string | null>(null)
  const [moviendo, setMoviendo] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!supabase) return
    const [{ data, error }, v] = await Promise.all([
      supabase.from('studio_board_items').select('id, title, summary, area, board_column, note_count, updated_at').order('updated_at', { ascending: false }).limit(200),
      supabase.from('studio_board_votes').select('item_id, member_id'),
    ])
    if (error) setStatus('No se ha podido cargar la pizarra.')
    else setItems((data ?? []) as Item[])
    setVotos((v.data ?? []) as Voto[])
  }, [])

  useEffect(() => { void load() }, [load])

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
      } catch { /* respuesta sin cuerpo */ }
      setStatus(ERRORS[code] ?? ERRORS.agente)
      return
    }
    const result = data as { nuevas?: number; actualizadas?: number; resumen?: string }
    setStatus(`${result.resumen ?? 'Revisión hecha.'} (${result.nuevas ?? 0} nuevas, ${result.actualizadas ?? 0} actualizadas)`)
    void load()
  }

  async function move(id: string, to: Column) {
    if (!supabase) return
    setMoviendo(null)
    setItems((current) => current.map((item) => (item.id === id ? { ...item, board_column: to } : item)))
    const { error } = await supabase.from('studio_board_items').update({ board_column: to, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) { setStatus('No se ha podido mover la idea.'); void load() }
    else setStatus(`Movida a «${COLUMNS.find((c) => c.id === to)?.label}».`)
  }

  async function apoyar(id: string) {
    if (!supabase) return
    const mio = votos.some((v) => v.item_id === id && v.member_id === member.id)
    setVotos((cur) => (mio ? cur.filter((v) => !(v.item_id === id && v.member_id === member.id)) : [...cur, { item_id: id, member_id: member.id }]))
    const { error } = mio
      ? await supabase.from('studio_board_votes').delete().eq('item_id', id).eq('member_id', member.id)
      : await supabase.from('studio_board_votes').insert({ item_id: id, member_id: member.id })
    if (error) void load()
  }

  const apoyos = (id: string) => votos.filter((v) => v.item_id === id).length
  const shown = items
    .filter((item) => item.board_column === column)
    .sort((a, b) => apoyos(b.id) - apoyos(a.id) || Date.parse(b.updated_at) - Date.parse(a.updated_at))
  const current = COLUMNS.find((c) => c.id === column)!

  return (
    <section className="stack mesa">
      <header className="hero">
        <p className="eyebrow">Pizarra del colectivo</p>
        <h1 className="titulo-grande">Mesa</h1>
        <p className="mesa-lema">Vuestras notas, convertidas en ideas. Apoyad las que os molen y decidid juntos.</p>
      </header>

      <div className="mesa-atajos">
        <button type="button" className="atajo" onClick={onReuniones}><IconoPizarra className="atajo-icono" />Reuniones</button>
        <button type="button" className="atajo" onClick={onLlamada}><IconoTelefono className="atajo-icono" />Llamar</button>
        {member.role === 'admin' && (
          <button type="button" className="atajo acento" onClick={() => void review()} disabled={busy}>{busy ? 'Ordenando…' : '✨ Ordenar notas'}</button>
        )}
      </div>
      {status && <p role="status" className="muted small">{status}</p>}

      <div className="segmentos" role="tablist" aria-label="Columnas de la pizarra">
        {COLUMNS.map((c) => {
          const n = items.filter((item) => item.board_column === c.id).length
          return (
            <button key={c.id} type="button" role="tab" aria-selected={column === c.id} className={column === c.id ? 'segmento on' : 'segmento'} onClick={() => { setColumn(c.id); setMoviendo(null) }}>
              {c.label}
              <span className="segmento-n">{n}</span>
            </button>
          )
        })}
      </div>
      <p className="muted small">{current.help}</p>

      {shown.length === 0 && (
        <div className="mesa-vacia">
          <YeppoFlor gesto={items.length === 0 ? 'curioso' : 'calma'} className="mesa-vacia-yeppo" />
          <p>{items.length === 0 ? 'La pizarra está vacía. Escribid notas y el agente las ordenará aquí.' : 'Nada por aquí todavía.'}</p>
        </div>
      )}

      <ul className="ideas">
        {shown.map((item) => {
          const [emoji, tono] = estilo(item.area)
          const n = apoyos(item.id)
          const mio = votos.some((v) => v.item_id === item.id && v.member_id === member.id)
          const larga = item.summary.length > 140
          return (
            <li key={item.id} className={`idea-tarjeta ${tono}`}>
              <div className="idea-top">
                <span className="idea-emoji" aria-hidden="true">{emoji}</span>
                <div className="idea-cab">
                  {item.area && <span className="idea-area">{item.area}</span>}
                  <h2 className="idea-titulo">{item.title}</h2>
                </div>
              </div>
              {item.summary && (
                <p className={abierta === item.id || !larga ? 'idea-texto' : 'idea-texto corta'} onClick={() => larga && setAbierta(abierta === item.id ? null : item.id)}>
                  {item.summary}
                </p>
              )}
              <div className="idea-pie">
                <button type="button" className={mio ? 'apoyo on' : 'apoyo'} aria-pressed={mio} onClick={() => void apoyar(item.id)}>
                  <IconoCorazon className="apoyo-icono" /> {n > 0 ? n : ''} {mio ? 'Te mola' : 'Me mola'}
                </button>
                <span className="muted small">{item.note_count} {item.note_count === 1 ? 'nota' : 'notas'}</span>
                <button type="button" className="mover" aria-expanded={moviendo === item.id} onClick={() => setMoviendo(moviendo === item.id ? null : item.id)}>Mover</button>
              </div>
              {moviendo === item.id && (
                <div className="idea-mover">
                  {COLUMNS.filter((c) => c.id !== item.board_column).map((c) => (
                    <button key={c.id} type="button" className="chip" onClick={() => void move(item.id, c.id)}>{c.emoji} {c.accion}</button>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
