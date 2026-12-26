import { useCallback, useEffect, useRef, useState } from 'react'
import { ComoFunciona } from '../ComoFunciona'
import { supabase } from '../supabase'
import { Ic } from '../brand/Ic'
import type { Reunion } from '../domain/reuniones'

// «Escuchar la reunión» (D076): este móvil graba en trozos de 45 s, Whisper (Groq) los pasa a texto
// y, al acabar, el agente escribe el acta y lleva las ideas a la Mesa.

const TROZO_MS = 45_000
type Trozo = { id: string; seq: number; body: string; created_at: string }
type Audio = { blob: Blob; seq: number }
/** Audio que no ha podido subirse, por reunión: sigue aquí aunque cambies de pantalla (D083). */
const colas = new Map<string, Audio[]>()
function colaDe(id: string): Audio[] {
  const cola = colas.get(id) ?? []
  colas.set(id, cola)
  return cola
}
type WakeLock = { release: () => Promise<void> }

function tipoAudio(): string {
  const opciones = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
  const MR = (window as unknown as { MediaRecorder?: { isTypeSupported?: (t: string) => boolean } }).MediaRecorder
  return opciones.find((t) => MR?.isTypeSupported?.(t)) ?? ''
}

function errorTexto(codigo: string): string {
  if (codigo === 'sin_clave_groq') return 'Falta la clave de Groq en Supabase. Hasta que esté, no se puede transcribir.'
  if (codigo === 'sin_clave') return 'Falta la clave de Claude para sacar el acta.'
  if (codigo === 'poco') return 'Todavía hay muy poco escuchado para hacer un acta.'
  if (codigo === 'reciente') return 'El acta se acaba de hacer. Espera un par de minutos para rehacerla.'
  if (codigo === 'limite') return 'Esta reunión ya ha llegado al máximo de audio.'
  if (codigo === 'cerrada') return 'La reunión se cerró hace horas: ya no se escucha.'
  if (codigo === 'sin_acta') return 'Primero hay que sacar el acta.'
  return 'No se ha podido transcribir este trozo. Seguimos escuchando.'
}

/** Copia al portapapeles; si el móvil no deja, usa el método antiguo. */
async function copiarTexto(texto: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(texto); return true } catch { /* sigue */ }
  try {
    const area = document.createElement('textarea')
    area.value = texto
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'; area.style.opacity = '0'
    document.body.appendChild(area)
    area.select(); area.setSelectionRange(0, texto.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch { return false }
}

function fechaCorta(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}

async function codigoDeError(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response } | null)?.context
  try { const j = await ctx?.json(); return String(j?.error ?? '') } catch { return '' }
}

export function Escuchar({ reunion, onActa }: { reunion: Reunion; onActa?: () => void }) {
  const [trozos, setTrozos] = useState<Trozo[]>([])
  const [activo, setActivo] = useState(false)
  const [desde, setDesde] = useState<number | null>(null)
  const [ahora, setAhora] = useState(Date.now())
  const [enviando, setEnviando] = useState(0)
  const cola = colaDe(reunion.id)
  const [enCola, setEnCola] = useState(cola.length)
  const vaciando = useRef(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [haciendoActa, setHaciendoActa] = useState(false)
  const [verTodo, setVerTodo] = useState(false)
  const [terminando, setTerminando] = useState<string | null>(null)
  const [hecho, setHecho] = useState<string | null>(null)
  const [enMesa, setEnMesa] = useState(false)
  const pendientes = useRef(0)
  const stream = useRef<MediaStream | null>(null)
  const grabador = useRef<MediaRecorder | null>(null)
  const temporizador = useRef<number | null>(null)
  const sigue = useRef(false)
  const bloqueo = useRef<WakeLock | null>(null)
  const cerrada = reunion.status === 'cerrada'
  const ai = reunion as Reunion & { ai_minutes?: string | null }

  const cargar = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.from('studio_meeting_transcripts').select('id, seq, body, created_at').eq('meeting_id', reunion.id).order('seq').limit(2000)
    if (data) setTrozos(data as Trozo[])
  }, [reunion.id])
  useEffect(() => { void cargar() }, [cargar])
  useEffect(() => {
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void cargar() }, 15_000)
    return () => window.clearInterval(t)
  }, [cargar])
  useEffect(() => {
    if (!activo) return
    const t = window.setInterval(() => setAhora(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [activo])

  /** Manda un trozo a transcribir. «guardado» = ya no hay que volver a mandarlo. */
  async function mandar({ blob, seq }: Audio): Promise<'guardado' | 'reintentar'> {
    if (!supabase) return 'reintentar'
    const form = new FormData()
    form.append('meeting', reunion.id)
    form.append('seq', String(seq))
    form.append('audio', blob, blob.type.includes('mp4') ? 'trozo.m4a' : 'trozo.webm')
    const { data, error } = await supabase.functions.invoke('escuchar', { body: form })
    if (!error) {
      const texto = String((data as { texto?: string } | null)?.texto ?? '')
      if (texto) setTrozos((t) => [...t.filter((x) => x.seq !== seq), { id: `local-${seq}`, seq, body: texto, created_at: new Date(seq).toISOString() }].sort((x, y) => x.seq - y.seq))
      return 'guardado'
    }
    const codigo = await codigoDeError(error)
    if (codigo === 'sin_clave_groq' || codigo === 'limite' || codigo === 'cerrada') { setAviso(errorTexto(codigo)); parar(); return codigo === 'sin_clave_groq' ? 'reintentar' : 'guardado' }
    if (codigo === 'grande' || codigo === 'datos') { setAviso('Un trozo de audio no se ha podido usar. Seguimos escuchando.'); return 'guardado' }
    return 'reintentar'
  }

  async function enviar(blob: Blob, seq: number) {
    if (!supabase || blob.size < 1000) return
    setEnviando((n) => n + 1)
    pendientes.current += 1
    const audio = { blob, seq }
    let r = await mandar(audio)
    if (r === 'reintentar') r = await mandar(audio)
    if (r === 'reintentar') { cola.push(audio); setEnCola(cola.length) }
    setEnviando((n) => n - 1)
    pendientes.current -= 1
    if (r === 'guardado') void vaciarCola()
  }

  /** Vuelve a mandar lo que se quedó sin subir; para en cuanto uno falla. */
  async function vaciarCola() {
    if (vaciando.current || !cola.length) return
    vaciando.current = true
    try {
      while (cola.length && (await mandar(cola[0])) === 'guardado') { cola.shift(); setEnCola(cola.length) }
    } finally { vaciando.current = false }
  }
  const vaciarRef = useRef(vaciarCola)
  vaciarRef.current = vaciarCola
  // Al volver la conexión (y cada 20 s mientras quede algo) se reintenta solo.
  useEffect(() => {
    if (!enCola) return
    const probar = () => void vaciarRef.current()
    window.addEventListener('online', probar)
    const t = window.setInterval(probar, 20_000)
    return () => { window.removeEventListener('online', probar); window.clearInterval(t) }
  }, [enCola])
  // Cerrar la app con audio sin subir lo perdería: el navegador pregunta antes.
  useEffect(() => {
    if (!enCola) return
    const avisar = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [enCola])

  function nuevoTrozo() {
    if (!stream.current || !sigue.current) return
    const tipo = tipoAudio()
    const rec = tipo ? new MediaRecorder(stream.current, { mimeType: tipo }) : new MediaRecorder(stream.current)
    const partes: Blob[] = []
    const seq = Date.now()
    rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) partes.push(e.data) }
    rec.onstop = () => {
      void enviar(new Blob(partes, { type: rec.mimeType || tipo || 'audio/webm' }), seq)
      if (sigue.current) nuevoTrozo()
    }
    grabador.current = rec
    rec.start()
    temporizador.current = window.setTimeout(() => { if (rec.state === 'recording') rec.stop() }, TROZO_MS)
  }

  async function empezar() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAviso('Este navegador no deja grabar. Prueba con Chrome o con Safari actualizado.')
      return
    }
    if (!window.confirm('Vais a grabar la reunión para pasarla a texto. El audio se envía a Groq para transcribirlo y el texto a Claude para el acta. ¿Lo saben y están de acuerdo todos?')) return
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    } catch {
      setAviso('No hay permiso para el micrófono. Actívalo en los ajustes del navegador y vuelve a probar.')
      return
    }
    try { bloqueo.current = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<WakeLock> } }).wakeLock?.request('screen') ?? null } catch { bloqueo.current = null }
    sigue.current = true
    setActivo(true)
    setDesde(Date.now())
    setAviso(null)
    nuevoTrozo()
  }

  function parar() {
    sigue.current = false
    if (temporizador.current) window.clearTimeout(temporizador.current)
    if (grabador.current?.state === 'recording') grabador.current.stop()
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    void bloqueo.current?.release().catch(() => null)
    bloqueo.current = null
    setActivo(false)
  }

  useEffect(() => () => { sigue.current = false; if (grabador.current?.state === 'recording') grabador.current.stop(); stream.current?.getTracks().forEach((t) => t.stop()) }, [])
  // Si la pantalla se apaga y vuelve, se pide otra vez que no se apague.
  useEffect(() => {
    const volver = async () => {
      if (document.visibilityState === 'visible' && sigue.current && !bloqueo.current) {
        try { bloqueo.current = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<WakeLock> } }).wakeLock?.request('screen') ?? null } catch { /* sin bloqueo */ }
      }
    }
    document.addEventListener('visibilitychange', volver)
    return () => document.removeEventListener('visibilitychange', volver)
  }, [])

  async function sacarActa(): Promise<boolean> {
    if (!supabase) return false
    setHaciendoActa(true)
    const { error } = await supabase.functions.invoke('escuchar', { body: { accion: 'acta', meeting: reunion.id } })
    setHaciendoActa(false)
    if (error) {
      const codigo = await codigoDeError(error)
      if (codigo === 'reciente' && ai.ai_minutes) return true
      setAviso(errorTexto(codigo)); return false
    }
    setAviso(null)
    onActa?.()
    return true
  }

  async function llevarAMesa(): Promise<boolean> {
    if (!supabase) return false
    const { error } = await supabase.functions.invoke('escuchar', { body: { accion: 'mesa', meeting: reunion.id } })
    if (error) { setAviso(errorTexto(await codigoDeError(error))); return false }
    setEnMesa(true)
    return true
  }

  /** Fin de la reunión: deja de escuchar, espera al último trozo, saca el acta y la lleva a la Mesa. */
  async function fin() {
    if (!window.confirm('¿Fin de la reunión? Se deja de escuchar, se cierra, se hace el acta con sus tareas y se lleva a la Mesa.')) return
    setHecho(null)
    if (sigue.current) { setTerminando('Pasando a texto lo último que se ha dicho…'); parar() }
    await new Promise((r) => window.setTimeout(r, 1500))
    for (let i = 0; i < 60 && pendientes.current > 0; i += 1) await new Promise((r) => window.setTimeout(r, 1000))
    await vaciarCola()
    if (cola.length && !window.confirm(`Faltan ${cola.length} ${cola.length === 1 ? 'trozo' : 'trozos'} de audio por subir. ¿Hacer el acta sin eso?`)) {
      setTerminando(null)
      return
    }
    await cargar()
    setTerminando('El agente está escribiendo el acta…')
    const ok = await sacarActa()
    if (!ok) { setTerminando(null); return }
    // Si alguien ya la había cerrado, no pasa nada: el acta está hecha igual.
    if (supabase && reunion.status !== 'cerrada') {
      const { error } = await supabase.rpc('studio_meeting_close', { p_meeting: reunion.id, p_summary: null })
      if (error && !error.message.includes('not_open')) setAviso('El acta está hecha, pero la reunión no se ha podido cerrar. Ciérrala abajo.')
    }
    setTerminando('Llevando el acta a la Mesa…')
    const enviado = await llevarAMesa()
    setTerminando(null)
    if (enviado) setHecho('Listo: reunión cerrada, acta en la Mesa y tareas repartidas abajo. Repasad quién lleva cada una.')
    onActa?.()
  }

  const escuchadoMin = trozos.length > 1 ? Math.max(1, Math.round((Date.parse(trozos[trozos.length - 1].created_at) - Date.parse(trozos[0].created_at)) / 60_000)) : trozos.length ? 1 : 0
  const cabecera = `Reunión: ${reunion.title}\nCuándo: ${fechaCorta(reunion.scheduled_at)}${reunion.place ? `\nDónde: ${reunion.place}` : ''}\nEscuchado por la app: unos ${escuchadoMin} min`
  const textoActa = ai.ai_minutes ? `${cabecera}\n\n${ai.ai_minutes}` : ''
  const textoEscuchado = `${cabecera}\n\nLo que se dijo (transcripción automática):\n${trozos.map((t) => t.body).join('\n')}`

  async function copiar(texto: string, que: string) {
    const ok = await copiarTexto(texto)
    setHecho(ok ? `${que} copiado. Pégalo donde quieras, también en tu agente.` : 'Este móvil no deja copiar. Usa «Compartir».')
  }
  async function compartir(texto: string) {
    if (navigator.share) { try { await navigator.share({ title: reunion.title, text: texto }) } catch { /* cancelado */ } }
    else await copiar(texto, 'Texto')
  }

  const minutos = desde ? Math.floor((ahora - desde) / 60_000) : 0
  const segundos = desde ? Math.floor(((ahora - desde) % 60_000) / 1000) : 0
  const ultimos = verTodo ? trozos : trozos.slice(-3)

  return (
    <div className={`card escuchar ${activo ? 'activo' : ''}`}>
      <div className="escuchar-cabecera">
        <h2 className="ficha-sub sin-margen"><Ic n="micro" /> Escuchar la reunión</h2>
        {activo && <span className="escuchar-luz">● Escuchando {minutos}:{String(segundos).padStart(2, '0')}</span>}
      </div>
      {!cerrada && !activo && (
        <>
          <p className="muted small">Deja este móvil en el centro, con la pantalla encendida y la app abierta.</p>
          <ComoFunciona><p>Lo que se dice se pasa a texto cada 45 segundos. Al acabar, el agente hace el acta, reparte las tareas y lleva las ideas a la Mesa.</p></ComoFunciona>
          <button type="button" className="button ghost" onClick={() => void empezar()}><Ic n="micro" /> Escuchar</button>
        </>
      )}
      {activo && (
        <>
          <p className="muted small">No bloquees el móvil ni cambies de app mientras escucha.{enviando > 0 ? ' Pasando a texto…' : ''}</p>
          <button type="button" className="button ghost" onClick={parar}>■ Parar</button>
        </>
      )}
      {trozos.length > 0 && (
        <div className="escuchar-texto seleccionable">
          {trozos.length > 3 && <button type="button" className="enlace-suave" onClick={() => setVerTodo((v) => !v)}>{verTodo ? 'Ver solo lo último' : `Ver todo (${trozos.length} trozos)`}</button>}
          {ultimos.map((t) => <p key={t.id}>{t.body}</p>)}
        </div>
      )}
      {(activo || trozos.length > 0) && (
        <button type="button" className={`button fin-reunion ${reunion.status === 'cerrada' && !activo ? 'ghost' : ''}`} disabled={Boolean(terminando)} onClick={() => void fin()}>{terminando ?? <><Ic n="check" /> Terminar reunión</>}</button>
      )}
      {enCola > 0 && (
        <p role="status" className="muted small">
          <Ic n="senal" /> {enCola === 1 ? 'Hay 1 trozo' : `Hay ${enCola} trozos`} de audio sin subir. Está guardado en este móvil y se reintenta solo; no cierres la app.{' '}
          <button type="button" className="enlace-suave" onClick={() => void vaciarCola()}>Probar ahora</button>
        </p>
      )}
      {hecho && <p className="escuchar-hecho">{hecho}</p>}
      {trozos.length > 0 && !activo && !terminando && (
        <div className="fila-botones escuchar-acciones">
          <button type="button" className="chip" disabled={haciendoActa} onClick={() => void sacarActa()}>{haciendoActa ? 'Escribiendo…' : ai.ai_minutes ? <><Ic n="nota" /> Rehacer acta</> : <><Ic n="nota" /> Sacar acta</>}</button>
          {ai.ai_minutes && <button type="button" className="chip" onClick={() => void copiar(textoActa, 'Acta')}><Ic n="copiar" /> Copiar acta</button>}
          <button type="button" className="chip" onClick={() => void copiar(textoEscuchado, 'Todo lo escuchado')}><Ic n="copiar" /> Copiar todo</button>
          <button type="button" className="chip" onClick={() => void compartir(textoActa || textoEscuchado)}><Ic n="compartir" /> Compartir</button>
          {ai.ai_minutes && <button type="button" className="chip" disabled={enMesa} onClick={() => void llevarAMesa().then((ok) => { if (ok) setHecho('El acta ya está en la Mesa. El agente la ordenará en ideas en unos minutos.') })}>{enMesa ? '✓ En la Mesa' : <><Ic n="pizarra" /> A la Mesa</>}</button>}
        </div>
      )}
      {ai.ai_minutes && (
        <div className="escuchar-acta">
          <p className="eyebrow">Acta del agente</p>
          <pre className="acta-texto seleccionable">{textoActa}</pre>
        </div>
      )}
      {aviso && <p role="alert" className="alert">{aviso}</p>}
    </div>
  )
}
