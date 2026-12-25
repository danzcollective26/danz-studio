// Proponer una reunión: días, horas y a quién se cita.
import { useState, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import { Ic } from '../brand/Ic'
import {
  HORAS_CITA, MAX_FECHAS, desdeLocal, diaLargo, errorReunion, nombreMes, opcionesCita, opcionesPorDia, semanasDelMes,
} from '../domain/reuniones'
import { hoyMadrid } from '../domain/material'
import { normalizarHora } from '../domain/resumen'
import { type MiembroBreve, avisar, type Base } from './reunionBase'

/** Calendario de un mes. En modo varios se marcan y desmarcan días; en modo uno, se elige un día. */
export function Calendario({ marcados, onCambiar, varios }: { marcados: string[]; onCambiar: (dias: string[]) => void; varios: boolean }) {
  const hoy = hoyMadrid()
  const [mes, setMes] = useState(() => {
    const ref = marcados[0] ?? hoy
    return { anio: Number(ref.slice(0, 4)), mes0: Number(ref.slice(5, 7)) - 1 }
  })
  const mover = (d: number) => setMes((m) => {
    const t = m.mes0 + d
    return { anio: m.anio + Math.floor(t / 12), mes0: ((t % 12) + 12) % 12 }
  })
  const esteMes = Number(hoy.slice(0, 4)) * 12 + Number(hoy.slice(5, 7)) - 1
  const tocar = (dia: string) => {
    if (!varios) { onCambiar([dia]); return }
    onCambiar(marcados.includes(dia) ? marcados.filter((d) => d !== dia) : [...marcados, dia].sort())
  }
  return (
    <div className="calendario">
      <div className="calendario-cabeza">
        <button type="button" className="mini" aria-label="Mes anterior" disabled={mes.anio * 12 + mes.mes0 <= esteMes} onClick={() => mover(-1)}>‹</button>
        <strong className="calendario-mes">{nombreMes(mes.anio, mes.mes0)}</strong>
        <button type="button" className="mini" aria-label="Mes siguiente" disabled={mes.anio * 12 + mes.mes0 >= esteMes + 5} onClick={() => mover(1)}>›</button>
      </div>
      <div className="calendario-rejilla" role="grid">
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => <span key={d} className="calendario-dia-semana">{d}</span>)}
        {semanasDelMes(mes.anio, mes.mes0).flat().map((dia, i) => dia ? (
          <button
            key={dia} type="button" role="gridcell"
            className={`calendario-dia${marcados.includes(dia) ? ' on' : ''}${dia === hoy ? ' hoy' : ''}`}
            disabled={dia < hoy} aria-pressed={marcados.includes(dia)} aria-label={dia}
            onClick={() => tocar(dia)}
          >{Number(dia.slice(8))}</button>
        ) : <span key={`h${i}`} />)}
      </div>
    </div>
  )
}

/** Horas: las habituales en un toque y una hora a medida. */
export function Horas({ elegidas, onCambiar, varias }: { elegidas: string[]; onCambiar: (h: string[]) => void; varias: boolean }) {
  const [otra, setOtra] = useState('')
  const lista = [...new Set([...HORAS_CITA, ...elegidas])].sort()
  const tocar = (h: string) => onCambiar(varias ? (elegidas.includes(h) ? elegidas.filter((x) => x !== h) : [...elegidas, h].sort()) : [h])
  // Hora escrita a mano (D073): 19, 19:30, 1930, 7.30…
  const anadir = () => {
    const h = normalizarHora(otra)
    if (!h) return
    onCambiar(varias ? [...new Set([...elegidas, h])].sort() : [h])
    setOtra('')
  }
  return (
    <div className="horas">
      <div className="chips">
        {lista.map((h) => <button key={h} type="button" className={elegidas.includes(h) ? 'chip on' : 'chip'} aria-pressed={elegidas.includes(h)} onClick={() => tocar(h)}>{h}</button>)}
      </div>
      <div className="fila-anadir">
        <input
          type="text" inputMode="numeric" value={otra} placeholder="Escribe la hora: 19:30" aria-label="Escribe otra hora" maxLength={6}
          className={otra && !normalizarHora(otra) ? 'hora-mal' : undefined}
          onChange={(e) => setOtra(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); anadir() } }}
        />
        <button type="button" className="button ghost" disabled={!normalizarHora(otra)} onClick={anadir}>+ Añadir</button>
      </div>
      {otra && !normalizarHora(otra) && <p className="small aviso-hora">Escribe la hora así: 19, 19:30 o 1930.</p>}
    </div>
  )
}

/** A quién se cita (D071): a todo el colectivo o a quien elijas; quien convoca siempre va incluido. */
export function ElegirCitados({ miembros, yo, valor, onCambiar }: { miembros: MiembroBreve[]; yo: string; valor: string[] | null; onCambiar: (v: string[] | null) => void }) {
  const elegidos = valor ?? []
  const tocar = (id: string) => {
    if (id === yo) return
    onCambiar(elegidos.includes(id) ? elegidos.filter((x) => x !== id) : [...elegidos, id])
  }
  return (
    <div className="citados">
      <div className="como-fecha" role="radiogroup" aria-label="A quién citas">
        <button type="button" role="radio" aria-checked={valor === null} className={`como-opcion${valor === null ? ' on' : ''}`} onClick={() => onCambiar(null)}>
          <strong><Ic n="gente" /> A todo el colectivo</strong><span>Les llega el aviso a todos y todos confirman.</span>
        </button>
        <button type="button" role="radio" aria-checked={valor !== null} className={`como-opcion${valor !== null ? ' on' : ''}`} onClick={() => onCambiar(valor ?? [yo])}>
          <strong><Ic n="mano" /> Elegir a quién</strong><span>Solo los citados reciben el aviso. El resto la ve, pero sin avisos.</span>
        </button>
      </div>
      {valor !== null && (
        <>
          <div className="chips citados-chips">
            {miembros.map((m) => {
              const on = m.id === yo || elegidos.includes(m.id)
              return <button key={m.id} type="button" className={on ? 'chip on' : 'chip'} aria-pressed={on} disabled={m.id === yo} onClick={() => tocar(m.id)}>{m.display_name}{m.id === yo ? ' (tú)' : ''}</button>
            })}
          </div>
          <p className="muted small">{new Set([yo, ...elegidos]).size} citados</p>
        </>
      )}
    </div>
  )
}

export function Proponer({ member, base, onVolver, onCreada }: { member: Member; base: Base; onVolver: () => void; onCreada: (id: string) => void }) {
  const [invitados, setInvitados] = useState<string[] | null>(null)
  const [titulo, setTitulo] = useState('Reunión del colectivo')
  const [dias, setDias] = useState<string[]>([])
  const [horas, setHoras] = useState<string[]>(['20:00'])
  // Votando, cada día tiene sus propias horas (D072).
  const [horasDia, setHorasDia] = useState<Record<string, string[]>>({})
  const [ultimas, setUltimas] = useState<string[]>(['20:00'])
  const [modo, setModo] = useState<'mixta' | 'online'>('mixta')
  const [lugar, setLugar] = useState('Estudio')
  const [temas, setTemas] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [como, setComo] = useState<'fija' | 'votar'>('fija')
  // Con fecha fija se elige un día y una hora; votando, varios.
  const elegirComo = (c: 'fija' | 'votar') => {
    setComo(c)
    if (c === 'fija') { setDias((d) => d.slice(0, 1)); setHoras((h) => h.slice(0, 1).length ? h.slice(0, 1) : ['20:00']) }
    else setHorasDia(Object.fromEntries(dias.map((d) => [d, horasDia[d] ?? horas])))
  }
  // Al marcar un día nuevo, se le ponen las últimas horas que elegiste; luego las cambias para ese día.
  const cambiarDias = (nuevos: string[]) => {
    setDias(nuevos)
    if (como === 'votar') setHorasDia((h) => Object.fromEntries(nuevos.map((d) => [d, h[d] ?? ultimas])))
  }
  const cambiarHorasDia = (dia: string, h: string[]) => {
    setHorasDia((prev) => ({ ...prev, [dia]: h }))
    if (h.length) setUltimas(h)
  }
  const opciones = como === 'votar'
    ? opcionesPorDia(Object.fromEntries(dias.map((d) => [d, horasDia[d] ?? []])))
    : opcionesCita(dias, horas)
  const demasiadas = opciones.length > MAX_FECHAS

  async function enviar(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !opciones.length || demasiadas) return
    setEnviando(true)
    const { data, error: e } = await supabase.rpc('studio_meeting_propose', {
      p_title: titulo, p_description: temas, p_place: lugar, p_mode: modo, p_options: opciones.map((o) => o.iso),
      p_invitees: invitados ? [...new Set([member.id, ...invitados])] : null,
    })
    setEnviando(false)
    if (e || !data) { setError(errorReunion(e?.message)); return }
    avisar(opciones.length === 1 ? 'fijada' : 'propuesta', data as string)
    onCreada(data as string)
  }

  return (
    <form className="stack" onSubmit={enviar}>
      <button type="button" className="volver" onClick={onVolver}>‹ Reuniones</button>
      <header className="hero">
        <p className="eyebrow">Paso 1 de 3 · Proponer</p>
        <h1 className="titulo-grande">Nueva reunión</h1>
        <p className="muted">No empieza nada todavía: se avisa a todos y cada uno confirma o vota.</p>
      </header>
      <label>Nombre<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} /></label>

      <div className="seccion">
        <h2 className="seccion-titulo sin-margen">¿Cómo se decide la fecha?</h2>
        <div className="como-fecha" role="radiogroup" aria-label="Cómo se decide la fecha">
          <button type="button" role="radio" aria-checked={como === 'fija'} className={`como-opcion${como === 'fija' ? ' on' : ''}`} onClick={() => elegirComo('fija')}>
            <strong><Ic n="chincheta" /> Fecha fija</strong><span>Eliges día y hora y se avisa a todos para que confirmen.</span>
          </button>
          <button type="button" role="radio" aria-checked={como === 'votar'} className={`como-opcion${como === 'votar' ? ' on' : ''}`} onClick={() => elegirComo('votar')}>
            <strong><Ic n="voto" /> Que voten</strong><span>Propones varias fechas y cada uno vota cuál le viene. Luego fijas la ganadora.</span>
          </button>
        </div>
      </div>

      <div className="seccion">
        <h2 className="seccion-titulo sin-margen">{como === 'fija' ? '¿Qué día?' : '¿Qué días?'} <span>{como === 'fija' ? 'toca uno' : 'marca varios'}</span></h2>
        <Calendario marcados={dias} onCambiar={cambiarDias} varios={como === 'votar'} />
      </div>
      {como === 'fija' ? (
        <div className="seccion">
          <h2 className="seccion-titulo sin-margen">¿A qué hora? <span>una</span></h2>
          <Horas elegidas={horas} onCambiar={setHoras} varias={false} />
        </div>
      ) : (
        <div className="seccion">
          <h2 className="seccion-titulo sin-margen">¿A qué horas? <span>cada día las suyas</span></h2>
          {dias.length === 0 && <p className="muted small">Marca primero los días en el calendario.</p>}
          {[...dias].sort().map((dia) => (
            <div key={dia} className={`dia-horas${(horasDia[dia] ?? []).length ? '' : ' vacio'}`}>
              <div className="dia-horas-cabeza">
                <strong>{diaLargo(desdeLocal(`${dia}T12:00`))}</strong>
                <button type="button" className="mini" aria-label={`Quitar el ${diaLargo(desdeLocal(`${dia}T12:00`))}`} onClick={() => cambiarDias(dias.filter((d) => d !== dia))}>✕</button>
              </div>
              <Horas elegidas={horasDia[dia] ?? []} onCambiar={(h) => cambiarHorasDia(dia, h)} varias />
              {!(horasDia[dia] ?? []).length && <p className="small aviso-hora">Elige al menos una hora para este día.</p>}
            </div>
          ))}
        </div>
      )}

      {opciones.length > 0 && (
        <div className={`cita-resumen${demasiadas ? ' mal' : ''}`}>
          <strong>{opciones.length === 1 ? (como === 'votar' ? 'Solo hay una fecha: quedará fijada (marca más para votar)' : 'Quedará fijada y se avisará a todos') : `${opciones.length} fechas para votar`}</strong>
          <span className="muted small">{demasiadas ? `Como mucho ${MAX_FECHAS}. Quita algún día u hora.` : opciones.map((o) => `${diaLargo(o.iso)} ${o.hora}`).join(' · ')}</span>
        </div>
      )}

      <div className="seccion">
        <h2 className="seccion-titulo sin-margen">¿A quién citas?</h2>
        <ElegirCitados miembros={base.miembros} yo={member.id} valor={invitados} onCambiar={setInvitados} />
      </div>

      <div className="seccion">
        <h2 className="seccion-titulo sin-margen">¿Dónde?</h2>
        <div className="chips">
          <button type="button" className={modo === 'mixta' ? 'chip on' : 'chip'} onClick={() => setModo('mixta')}><Ic n="edificio" /> Estudio + <Ic n="casa" /> online</button>
          <button type="button" className={modo === 'online' ? 'chip on' : 'chip'} onClick={() => setModo('online')}><Ic n="casa" /> Solo online</button>
        </div>
        {modo === 'mixta' && <label>Lugar<input value={lugar} onChange={(e) => setLugar(e.target.value)} maxLength={80} /></label>}
        <p className="muted small">Quien no pueda venir entra desde casa por videollamada y opina en directo.</p>
      </div>
      <label>¿De qué vais a hablar? <span className="muted small">(opcional)</span>
        <textarea className="motivo" value={temas} onChange={(e) => setTemas(e.target.value)} maxLength={5000} placeholder="Fiesta de enero, cuota, sello…" />
      </label>
      {error && <p role="alert" className="alert">{error}</p>}
      <button className="button grande" disabled={enviando || !opciones.length || demasiadas || !titulo.trim()}>
        {enviando ? 'Enviando…' : opciones.length === 1 ? <><Ic n="chincheta" /> Fijar la reunión y avisar a todos</> : opciones.length ? <><Ic n="voto" /> Enviar las {opciones.length} fechas a votación</> : 'Marca al menos un día'}
      </button>
    </form>
  )
}
