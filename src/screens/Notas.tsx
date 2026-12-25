import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { AREAS, VISIBILITY_HELP, VISIBILITY_LABEL, type Visibility } from '../domain/rules'
import { Ic } from '../brand/Ic'
import { supabase, type Member } from '../supabase'
import { useDictation } from '../useDictation'
import { acceptFile, attachmentPath, guessType, safeFileName, sharedText } from '../domain/share'
import { takeSharedPayload } from '../pwa/shared'
import { Adjuntos } from './Adjuntos'
import { useBorrador } from '../borrador'
import { SinConexion } from '../SinConexion'

type Note = {
  id: string
  member_id: string
  body: string
  visibility: Visibility
  area: string | null
  created_at: string
  attachments: string[] | null
  studio_members: { display_name: string } | null
}

const VISIBILITIES: Visibility[] = ['publica', 'privada', 'solo_yo']

/** Bloc de notas: escribir o dictar, elegir quién lo ve y repasar lo del colectivo. */
export function Notas({ member, startNew, startDictation = false }: { member: Member; startNew: boolean; startDictation?: boolean }) {
  const [body, setBody] = useBorrador(`nota-${member.id}`)
  const [visibility, setVisibility] = useState<Visibility>('publica')
  const [area, setArea] = useState('')
  const [notes, setNotes] = useState<Note[]>([])
  const [view, setView] = useState<'mias' | 'colectivo'>('mias')
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [fallo, setFallo] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const field = useRef<HTMLTextAreaElement>(null)
  const dictation = useDictation((text) => setBody((current) => (current ? `${current} ${text}` : text)))

  const load = useCallback(async () => {
    if (!supabase) return
    const { data, error } = await supabase
      .from('studio_notes')
      .select('id, member_id, body, visibility, area, created_at, attachments, studio_members(display_name)')
      .order('created_at', { ascending: false })
      .limit(150)
    setFallo(Boolean(error))
    if (!error) setNotes((data ?? []) as unknown as Note[])
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (startNew) field.current?.focus()
    if (startDictation && dictation.supported) dictation.toggle()
    // Solo al entrar desde una baldosa de Inicio.
  }, [startNew, startDictation])

  // Lo que llega con «Compartir → DANZ Studio» desde WhatsApp u otra app.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('compartido') !== '1') return
    window.history.replaceState(null, '', '/?pestana=notas')
    void takeSharedPayload().then((shared) => {
      if (!shared) return
      const text = sharedText(shared.title, shared.text, shared.url)
      const accepted = (shared.archivos ?? []).filter(acceptFile)
      if (text) setBody((current) => (current ? `${current}\n${text}` : text))
      setFiles(accepted)
      setStatus(accepted.length || text
        ? 'Te ha llegado desde otra app. Añade lo que quieras, elige quién lo ve y guarda.'
        : 'No se ha podido recibir lo compartido. Solo se aceptan audios, fotos, vídeos o texto.')
      field.current?.focus()
    })
  }, [])

  function addFiles(list: FileList | null) {
    if (!list) return
    const accepted = [...list].filter(acceptFile)
    if (accepted.length < list.length) setStatus('Algún archivo no vale: solo audio, foto o vídeo de hasta 25 MB.')
    setFiles((current) => [...current, ...accepted].slice(0, 5))
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const text = body.trim()
    if (!supabase || (!text && files.length === 0) || busy) return
    setBusy(true)
    const noteId = crypto.randomUUID()
    const paths = files.map((file, index) => attachmentPath(member.id, noteId, safeFileName(file.name, index)))
    const { error } = await supabase.from('studio_notes').insert({
      id: noteId,
      member_id: member.id,
      body: text || (files.some((file) => guessType(file).startsWith('audio/')) ? 'Audio compartido' : 'Adjunto compartido'),
      visibility,
      area: area || null,
      attachments: paths,
    })
    if (error) {
      setBusy(false)
      setStatus('No se ha podido guardar. Inténtalo de nuevo.')
      return
    }
    let failed = 0
    for (const [index, file] of files.entries()) {
      const { error: uploadError } = await supabase.storage
        .from('studio-adjuntos')
        .upload(paths[index], file, { contentType: guessType(file), upsert: false })
      if (uploadError) failed += 1
    }
    setBusy(false)
    setBody('')
    setFiles([])
    setStatus(failed ? `Guardada, pero ${failed} adjunto(s) no se han podido subir.` : 'Guardada.')
    setView('mias')
    void load()
  }

  async function remove(id: string) {
    if (!supabase || !window.confirm('¿Borrar esta nota? No se puede deshacer.')) return
    const note = notes.find((item) => item.id === id)
    if (note?.attachments?.length) await supabase.storage.from('studio-adjuntos').remove(note.attachments)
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
            maxLength={30000}
            value={body}
            placeholder="Una idea, algo que ha pasado, algo que te preocupa…"
            onChange={(e) => {
              setBody(e.target.value)
              setStatus(null)
            }}
          />
        </label>
        {files.length > 0 && (
          <ul className="pending-files">
            {files.map((file, index) => (
              <li key={`${file.name}-${index}`}>
                <span><Ic n={guessType(file).startsWith('audio/') ? 'micro' : guessType(file).startsWith('image/') ? 'foto' : 'video'} /> {file.name}</span>
                <button type="button" className="link" onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}>Quitar</button>
              </li>
            ))}
          </ul>
        )}
        <label className="button ghost file-button">
          Adjuntar audio, foto o vídeo
          <input type="file" accept="audio/*,image/*,video/*,.opus,.ogg,.m4a" multiple onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
        </label>
        {dictation.supported && (
          <button type="button" className={dictation.listening ? 'button' : 'button ghost'} onClick={dictation.toggle}>
            {dictation.listening ? '● Escuchando… (toca para parar)' : <><Ic n="micro" /> Dictar</>}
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

        <button className="button" disabled={(!body.trim() && files.length === 0) || busy}>{busy ? 'Guardando…' : 'Guardar nota'}</button>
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

      {fallo && <SinConexion onReintentar={() => void load()} />}
      {!fallo && shown.length === 0 && (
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
            {note.attachments && note.attachments.length > 0 && <Adjuntos paths={note.attachments} />}
            {note.member_id === member.id && (
              <button className="link" onClick={() => void remove(note.id)}>Borrar</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
