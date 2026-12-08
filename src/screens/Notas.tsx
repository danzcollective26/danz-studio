import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { AREAS, VISIBILITY_HELP, VISIBILITY_LABEL, type Visibility } from '../domain/rules'
import { supabase, type Member } from '../supabase'
import { useDictation } from '../useDictation'

type Note = {
  id: string
  member_id: string
  body: string
  visibility: Visibility
  area: string | null
  created_at: string
  studio_members: { display_name: string } | null
}

const VISIBILITIES: Visibility[] = ['publica', 'privada', 'solo_yo']

/** Bloc de notas: escribir o dictar, elegir quién lo ve y repasar lo del colectivo. */
export function Notas({ member, startNew }: { member: Member; startNew: boolean }) {
  const [body, setBody] = useState('')
  const [visibility, setVisibility] = useState<Visibility>('publica')
  const [area, setArea] = useState('')
  const [notes, setNotes] = useState<Note[]>([])
  const [view, setView] = useState<'mias' | 'colectivo'>('mias')
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const dictation = useDictation((text) => setBody((current) => (current ? `${current} ${text}` : text)))

  const load = useCallback(async () => {
    if (!supabase) return
    const { data, error } = await supabase
      .from('studio_notes')
      .select('id, member_id, body, visibility, area, created_at, studio_members(display_name)')
      .order('created_at', { ascending: false })
      .limit(150)
    if (error) setStatus('No se han podido cargar las notas.')
    else setNotes((data ?? []) as unknown as Note[])
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (startNew) field.current?.focus()
  }, [startNew])

  async function save(event: FormEvent) {
    event.preventDefault()
    const text = body.trim()
    if (!supabase || !text || busy) return
    setBusy(true)
    const { error } = await supabase.from('studio_notes').insert({
      member_id: member.id,
      body: text,
      visibility,
      area: area || null,
    })
    setBusy(false)
    if (error) {
      setStatus('No se ha podido guardar. Inténtalo de nuevo.')
      return
    }
    setBody('')
    setStatus('Guardada.')
    setView('mias')
    void load()
  }

  async function remove(id: string) {
    if (!supabase) return
    const { error } = await supabase.from('studio_notes').delete().eq('id', id)
    if (error) setStatus('No se ha podido borrar.')
    else setNotes((current) => current.filter((note) => note.id !== id))
  }

  const mine = notes.filter((note) => note.member_id === member.id)
  const others = notes.filter((note) => note.member_id !== member.id)
  const shown = view === 'mias' ? mine : others

  return (
    <section className="stack">
      <header className="hero">
        <p className="eyebrow">Bloc de notas</p>
        <h1>Notas</h1>
      </header>

      <form className="card stack" onSubmit={save}>
        <label>
          Nueva nota
          <textarea
            ref={field}
            rows={4}
            maxLength={5000}
            value={body}
            placeholder="Una idea, algo que ha pasado, algo que te preocupa…"
            onChange={(e) => {
              setBody(e.target.value)
              setStatus(null)
            }}
          />
        </label>
        {dictation.supported && (
          <button type="button" className={dictation.listening ? 'button' : 'button ghost'} onClick={dictation.toggle}>
            {dictation.listening ? '● Escuchando… (toca para parar)' : '🎙 Dictar'}
          </button>
        )}

        <fieldset>
          <legend>¿Quién la ve?</legend>
          <div className="chips">
            {VISIBILITIES.map((option) => (
              <button
                type="button"
                key={option}
                className={visibility === option ? 'chip on' : 'chip'}
                aria-pressed={visibility === option}
                onClick={() => setVisibility(option)}
              >
                {VISIBILITY_LABEL[option]}
              </button>
            ))}
          </div>
          <p className="muted small">{VISIBILITY_HELP[visibility]}</p>
        </fieldset>

        <label>
          Área (opcional)
          <select value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">Sin área</option>
            {AREAS.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>

        <button className="button" disabled={!body.trim() || busy}>{busy ? 'Guardando…' : 'Guardar nota'}</button>
        {status && <p role="status" className="muted">{status}</p>}
      </form>

      <div className="chips" role="tablist" aria-label="Qué notas ver">
        <button role="tab" aria-selected={view === 'mias'} className={view === 'mias' ? 'chip on' : 'chip'} onClick={() => setView('mias')}>
          Mías ({mine.length})
        </button>
        <button role="tab" aria-selected={view === 'colectivo'} className={view === 'colectivo' ? 'chip on' : 'chip'} onClick={() => setView('colectivo')}>
          Del colectivo ({others.length})
        </button>
      </div>

      {shown.length === 0 && (
        <p className="muted">{view === 'mias' ? 'Aún no has escrito nada.' : 'Nadie ha compartido notas todavía.'}</p>
      )}
      <ul className="notes">
        {shown.map((note) => (
          <li key={note.id} className="card note">
            <p className="note-meta">
              <span>{view === 'mias' ? VISIBILITY_LABEL[note.visibility] : note.studio_members?.display_name ?? 'Miembro'}</span>
              {note.area && <span>· {note.area}</span>}
              <span>· {new Date(note.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</span>
            </p>
            <p className="note-body">{note.body}</p>
            {note.member_id === member.id && (
              <button className="link" onClick={() => void remove(note.id)}>Borrar</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
