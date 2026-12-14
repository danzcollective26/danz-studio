import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase'
import type { Reunion } from '../domain/reuniones'

// «Escuchar la reunión» (D076): este móvil graba en trozos de 45 s, Whisper (Groq) los pasa a texto
// y, al acabar, el agente escribe el acta y lleva las ideas a la Mesa.

const TROZO_MS = 45_000
type Trozo = { id: string; body: string; created_at: string }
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
  return 'No se ha podido transcribir este trozo. Seguimos escuchando.'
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
  const [aviso, setAviso] = useState<string | null>(null)
  const [haciendoActa, setHaciendoActa] = useState(false)
  const [verTodo, setVerTodo] = useState(false)
  const stream = useRef<MediaStream | null>(null)
  const grabador = useRef<MediaRecorder | null>(null)
  const temporizador = useRef<number | null>(null)
  const sigue = useRef(false)
  const bloqueo = useRef<WakeLock | null>(null)
  const cerrada = reunion.status === 'cerrada'
  const ai = reunion as Reunion & { ai_minutes?: string | null }

  const cargar = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.from('studio_meeting_transcripts').select('id, body, created_at').eq('meeting_id', reunion.id).order('created_at').limit(2000)
    setTrozos((data ?? []) as Trozo[])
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

  async function enviar(blob: Blob, seq: number) {
    if (!supabase || blob.size < 1000) return
    setEnviando((n) => n + 1)
    const form = new FormData()
    form.append('meeting', reunion.id)
    form.append('seq', String(seq))
    form.append('audio', blob, blob.type.includes('mp4') ? 'trozo.m4a' : 'trozo.webm')
    let intento = 0
    while (intento < 2) {
      const { data, error } = await supabase.functions.invoke('escuchar', { body: form })
      if (!error) {
        const texto = String((data as { texto?: string } | null)?.texto ?? '')
        if (texto) setTrozos((t) => [...t, { id: `local-${seq}`, body: texto, created_at: new Date().toISOString() }])
        setAviso(null)
        break
      }
      const codigo = await codigoDeError(error)
      if (codigo === 'sin_clave_groq' || codigo === 'limite' || codigo === 'cerrada') { setAviso(errorTexto(codigo)); parar(); break }
      intento += 1
      if (intento >= 2) setAviso(errorTexto(codigo))
    }
    setEnviando((n) => n - 1)
  }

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
    if (!window.confirm('Vais a grabar la reunión para pasarla a texto. ¿Lo saben y están de acuerdo todos?')) return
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

  async function sacarActa() {
    if (!supabase) return
    setHaciendoActa(true)
    const { error } = await supabase.functions.invoke('escuchar', { body: { accion: 'acta', meeting: reunion.id } })
    setHaciendoActa(false)
    if (error) { setAviso(errorTexto(await codigoDeError(error))); return }
    setAviso(null)
    onActa?.()
  }

  const minutos = desde ? Math.floor((ahora - desde) / 60_000) : 0
  const segundos = desde ? Math.floor(((ahora - desde) % 60_000) / 1000) : 0
  const ultimos = verTodo ? trozos : trozos.slice(-3)

  return (
    <div className={`card escuchar ${activo ? 'activo' : ''}`}>
      <div className="escuchar-cabecera">
        <h2 className="ficha-sub sin-margen">🎙️ Escuchar la reunión</h2>
        {activo && <span className="escuchar-luz">● Escuchando {minutos}:{String(segundos).padStart(2, '0')}</span>}
      </div>
      {!cerrada && !activo && (
        <>
          <p className="muted small">Deja este móvil en el centro de la mesa, con la pantalla encendida y la app abierta. Lo que se dice se pasa a texto cada 45 segundos y, al acabar, el agente hace el acta y lleva las ideas a la Mesa.</p>
          <button type="button" className="button" onClick={() => void empezar()}>🎙️ Escuchar</button>
        </>
      )}
      {activo && (
        <>
          <p className="muted small">No bloquees el móvil ni cambies de app mientras escucha.{enviando > 0 ? ' Pasando a texto…' : ''}</p>
          <button type="button" className="button ghost" onClick={parar}>■ Parar de escuchar</button>
        </>
      )}
      {trozos.length > 0 && (
        <div className="escuchar-texto">
          {trozos.length > 3 && <button type="button" className="enlace-suave" onClick={() => setVerTodo((v) => !v)}>{verTodo ? 'Ver solo lo último' : `Ver todo (${trozos.length} trozos)`}</button>}
          {ultimos.map((t) => <p key={t.id}>{t.body}</p>)}
        </div>
      )}
      {trozos.length > 0 && !activo && (
        <button type="button" className="button" disabled={haciendoActa} onClick={() => void sacarActa()}>{haciendoActa ? 'El agente está escribiendo el acta…' : ai.ai_minutes ? '📝 Rehacer el acta con todo lo escuchado' : '📝 Sacar el acta con lo escuchado'}</button>
      )}
      {ai.ai_minutes && (
        <div className="escuchar-acta">
          <p className="eyebrow">Acta del agente</p>
          <pre className="acta-texto">{ai.ai_minutes}</pre>
        </div>
      )}
      {aviso && <p role="alert" className="alert">{aviso}</p>}
    </div>
  )
}
