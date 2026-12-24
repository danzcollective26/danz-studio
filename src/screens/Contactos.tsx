import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import {
  TIPOS, enlaceWhatsapp, limpiarEmail, limpiarInstagram, limpiarTelefono, limpiarWeb, media, textoEstrellas, tipoLabel,
} from '../domain/contactos'
import { haceCuanto } from '../domain/comunicados'
import { useCapa } from '../atras'
import { SinConexion } from '../SinConexion'

type Contacto = {
  id: string; name: string; kind: string; company: string | null; city: string | null; phone: string | null; email: string | null
  instagram: string | null; website: string | null; notes: string | null; known_by: string | null; created_by: string | null
}
type Valoracion = { contact_id: string; member_id: string; stars: number; comment: string | null; updated_at: string }
type MiembroBreve = { id: string; display_name: string }

function useContactos() {
  const [contactos, setContactos] = useState<Contacto[]>([])
  const [valoraciones, setValoraciones] = useState<Valoracion[]>([])
  const [miembros, setMiembros] = useState<MiembroBreve[]>([])
  const [cargando, setCargando] = useState(Boolean(supabase))
  const [error, setError] = useState(false)
  const recargar = useCallback(async () => {
    if (!supabase) return
    const [c, v, m] = await Promise.all([
      supabase.from('studio_contacts').select('id, name, kind, company, city, phone, email, instagram, website, notes, known_by, created_by').order('name'),
      supabase.from('studio_contact_reviews').select('contact_id, member_id, stars, comment, updated_at').order('updated_at', { ascending: false }),
      supabase.from('studio_members').select('id, display_name').eq('active', true).neq('role', 'vip').order('display_name'),
    ])
    const fallo = Boolean(c.error || v.error || m.error)
    setError(fallo)
    if (fallo) { setCargando(false); return }
    setContactos((c.data ?? []) as Contacto[])
    setValoraciones((v.data ?? []) as Valoracion[])
    setMiembros((m.data ?? []) as MiembroBreve[])
    setCargando(false)
  }, [])
  useEffect(() => { void recargar() }, [recargar])
  const nombre = useCallback((id: string | null) => miembros.find((m) => m.id === id)?.display_name ?? 'Alguien', [miembros])
  const mediaDe = useCallback((id: string) => media(valoraciones.filter((v) => v.contact_id === id).map((v) => v.stars)), [valoraciones])
  return { contactos, valoraciones, miembros, cargando, error, recargar, nombre, mediaDe }
}
type Datos = ReturnType<typeof useContactos>
type Vista = { tipo: 'lista' } | { tipo: 'ficha'; id: string } | { tipo: 'editar'; id: string | null }

export function Contactos({ member, onVolver }: { member: Member; onVolver: () => void }) {
  const datos = useContactos()
  const [vista, setVista] = useState<Vista>({ tipo: 'lista' })
  useCapa(vista.tipo !== 'lista', () => setVista({ tipo: 'lista' }))
  const ir = (v: Vista) => { setVista(v); window.scrollTo(0, 0) }

  if (vista.tipo === 'editar') {
    const c = vista.id ? datos.contactos.find((x) => x.id === vista.id) ?? null : null
    return <Editar member={member} contacto={c} miembros={datos.miembros} onListo={(id) => { void datos.recargar(); ir(id ? { tipo: 'ficha', id } : { tipo: 'lista' }) }} />
  }
  if (vista.tipo === 'ficha') {
    const c = datos.contactos.find((x) => x.id === vista.id)
    if (c) return <Ficha contacto={c} member={member} datos={datos} onVolver={() => ir({ tipo: 'lista' })} onEditar={() => ir({ tipo: 'editar', id: c.id })} />
  }
  return <Lista datos={datos} onVolver={onVolver} onAbrir={(id) => ir({ tipo: 'ficha', id })} onNuevo={() => ir({ tipo: 'editar', id: null })} />
}

function Lista({ datos, onVolver, onAbrir, onNuevo }: { datos: Datos; onVolver: () => void; onAbrir: (id: string) => void; onNuevo: () => void }) {
  const [tipo, setTipo] = useState('todo')
  const [buscar, setBuscar] = useState('')
  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase()
    return datos.contactos.filter((c) => (tipo === 'todo' || c.kind === tipo)
      && (!q || [c.name, c.company, c.city, c.notes].some((t) => t?.toLowerCase().includes(q))))
  }, [datos.contactos, tipo, buscar])
  const tiposConGente = TIPOS.filter((t) => datos.contactos.some((c) => c.kind === t.id))

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Inicio</button>
      <header className="hero">
        <p className="eyebrow">La red del colectivo</p>
        <h1 className="titulo-grande">Contactos</h1>
      </header>
      <button type="button" className="button" onClick={onNuevo}>+ Añadir contacto</button>
      <input type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar: nombre, ciudad, empresa…" aria-label="Buscar contactos" />
      {tiposConGente.length > 1 && (
        <div className="chips material-filtros">
          <button type="button" className={tipo === 'todo' ? 'chip on' : 'chip'} onClick={() => setTipo('todo')}>Todos</button>
          {tiposConGente.map((t) => <button key={t.id} type="button" className={tipo === t.id ? 'chip on' : 'chip'} onClick={() => setTipo(t.id)}>{t.label}</button>)}
        </div>
      )}
      {datos.cargando && <p className="muted">Cargando…</p>}
      {datos.error && <SinConexion onReintentar={() => void datos.recargar()} />}
      {!datos.cargando && !datos.error && datos.contactos.length === 0 && (
        <div className="card">
          <p className="muted">Fotógrafos, salas, promotores, talleres, proveedores… Apunta con quién habéis trabajado, quién lo conoce y qué tal fue. Así cualquiera sabe a quién llamar.</p>
        </div>
      )}
      <ul className="contactos">
        {visibles.map((c) => {
          const m = datos.mediaDe(c.id)
          const n = datos.valoraciones.filter((v) => v.contact_id === c.id).length
          return (
            <li key={c.id}>
              <button type="button" className="contacto-fila" onClick={() => onAbrir(c.id)}>
                <span className="contacto-inicial" aria-hidden="true">{c.name.trim().charAt(0).toUpperCase()}</span>
                <span className="contacto-texto">
                  <strong>{c.name}</strong>
                  <span className="muted small">{[tipoLabel(c.kind), c.company, c.city].filter(Boolean).join(' · ')}</span>
                  <span className={`estrellas${m === null ? ' vacias' : ''}`}>{textoEstrellas(m)}{n ? ` (${n})` : ''}</span>
                </span>
                <span className="pista-flecha" aria-hidden="true">›</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Estrellas({ valor, onCambio }: { valor: number; onCambio: (n: number) => void }) {
  return (
    <div className="selector-estrellas" role="radiogroup" aria-label="Valoración">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={valor === n} aria-label={`${n} de 5`} className={n <= valor ? 'on' : ''} onClick={() => onCambio(n)}>★</button>
      ))}
    </div>
  )
}

function Ficha({ contacto: c, member, datos, onVolver, onEditar }: { contacto: Contacto; member: Member; datos: Datos; onVolver: () => void; onEditar: () => void }) {
  const mia = datos.valoraciones.find((v) => v.contact_id === c.id && v.member_id === member.id)
  const [estrellas, setEstrellas] = useState(mia?.stars ?? 0)
  const [comentario, setComentario] = useState(mia?.comment ?? '')
  const [estado, setEstado] = useState<string | null>(null)
  const otras = datos.valoraciones.filter((v) => v.contact_id === c.id)
  const m = datos.mediaDe(c.id)
  const wa = enlaceWhatsapp(c.phone)

  async function valorar(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !estrellas) return
    const fila = { stars: estrellas, comment: comentario.trim() || null, updated_at: new Date().toISOString() }
    const { error } = mia
      ? await supabase.from('studio_contact_reviews').update(fila).eq('contact_id', c.id).eq('member_id', member.id)
      : await supabase.from('studio_contact_reviews').insert({ contact_id: c.id, member_id: member.id, stars: fila.stars, comment: fila.comment })
    setEstado(error ? 'No se ha podido guardar.' : 'Guardado. ¡Gracias!')
    if (!error) void datos.recargar()
  }

  async function borrar() {
    if (!supabase || !window.confirm(`¿Borrar a ${c.name} de los contactos?`)) return
    const { error } = await supabase.from('studio_contacts').delete().eq('id', c.id)
    if (!error) { void datos.recargar(); onVolver() }
  }

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Contactos</button>
      <div className="contacto-cabecera">
        <span className="contacto-inicial grande" aria-hidden="true">{c.name.trim().charAt(0).toUpperCase()}</span>
        <div>
          <p className="eyebrow">{tipoLabel(c.kind)}{c.city ? ` · ${c.city}` : ''}</p>
          <h1 className="ficha-nombre">{c.name}</h1>
          {c.company && <p className="muted small">{c.company}</p>}
          <p className={`estrellas${m === null ? ' vacias' : ''}`}>{textoEstrellas(m)}{otras.length ? ` · ${otras.length} ${otras.length === 1 ? 'valoración' : 'valoraciones'}` : ''}</p>
        </div>
      </div>

      <div className="acciones-contacto">
        {c.phone && <a className="accion" href={`tel:${c.phone.replace(/[^0-9+]/g, '')}`}>Llamar</a>}
        {wa && <a className="accion" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
        {c.email && <a className="accion" href={`mailto:${c.email}`}>Correo</a>}
        {c.instagram && <a className="accion" href={`https://instagram.com/${c.instagram}`} target="_blank" rel="noopener noreferrer">Instagram</a>}
        {c.website && <a className="accion" href={c.website} target="_blank" rel="noopener noreferrer">Web</a>}
      </div>

      {(c.known_by || c.notes) && (
        <div className="card stack">
          {c.known_by && <p className="contacto-conoce">Lo conoce <strong>{datos.nombre(c.known_by)}</strong>: pregúntale antes de escribir.</p>}
          {c.notes && <p className="ficha-descripcion">{c.notes}</p>}
        </div>
      )}

      <form className="card stack" onSubmit={valorar}>
        <h2 className="ficha-sub">{mia ? 'Tu valoración' : '¿Has trabajado con él o ella?'}</h2>
        <Estrellas valor={estrellas} onCambio={setEstrellas} />
        <label>Qué tal fue<textarea className="motivo" value={comentario} onChange={(e) => setComentario(e.target.value)} maxLength={5000} placeholder="Opcional: puntualidad, precio, trato, calidad…" /></label>
        <button className="button" disabled={!estrellas}>{mia ? 'Actualizar' : 'Guardar valoración'}</button>
        {estado && <p className="muted small" role="status">{estado}</p>}
      </form>

      {otras.length > 0 && (
        <div className="seccion">
          <h2 className="seccion-titulo sin-margen">Lo que dice el colectivo</h2>
          <ul className="historial">
            {otras.map((v) => (
              <li key={v.member_id}>
                <span className="estrellas">{'★'.repeat(v.stars)}{'☆'.repeat(5 - v.stars)}</span> <strong>{v.member_id === member.id ? 'Tú' : datos.nombre(v.member_id)}</strong>
                <span className="muted small"> · {haceCuanto(v.updated_at)}</span>
                {v.comment && <p className="valoracion-texto">{v.comment}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="ficha-gestion">
        <button type="button" className="chip" onClick={onEditar}>Editar datos</button>
        {(c.created_by === member.id || member.role === 'admin') && <button type="button" className="chip" onClick={() => void borrar()}>Borrar contacto</button>}
      </div>
      <p className="muted small">Solo lo ve el colectivo. Pide permiso antes de guardar los datos de alguien que no los ha hecho públicos.</p>
    </section>
  )
}

function Editar({ member, contacto, miembros, onListo }: { member: Member; contacto: Contacto | null; miembros: MiembroBreve[]; onListo: (id: string | null) => void }) {
  const [f, setF] = useState({
    name: contacto?.name ?? '', kind: contacto?.kind ?? 'foto_video', company: contacto?.company ?? '', city: contacto?.city ?? '',
    phone: contacto?.phone ?? '', email: contacto?.email ?? '', instagram: contacto?.instagram ?? '', website: contacto?.website ?? '',
    notes: contacto?.notes ?? '', known_by: contacto?.known_by ?? member.id,
  })
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const cambiar = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  async function guardar(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !f.name.trim()) return
    const phone = f.phone.trim() ? limpiarTelefono(f.phone) : null
    const email = f.email.trim() ? limpiarEmail(f.email) : null
    const instagram = f.instagram.trim() ? limpiarInstagram(f.instagram) : null
    const website = f.website.trim() ? limpiarWeb(f.website) : null
    if (f.phone.trim() && !phone) return setError('Revisa el teléfono.')
    if (f.email.trim() && !email) return setError('Revisa el correo.')
    if (f.instagram.trim() && !instagram) return setError('Revisa el usuario de Instagram.')
    if (f.website.trim() && !website) return setError('Revisa la web.')
    const fila = {
      name: f.name.trim(), kind: f.kind, company: f.company.trim() || null, city: f.city.trim() || null, phone, email, instagram, website,
      notes: f.notes.trim() || null, known_by: f.known_by || null,
    }
    setOcupado(true)
    const res = contacto
      ? await supabase.from('studio_contacts').update({ ...fila, updated_at: new Date().toISOString() }).eq('id', contacto.id).select('id').single()
      : await supabase.from('studio_contacts').insert({ ...fila, created_by: member.id }).select('id').single()
    setOcupado(false)
    if (res.error || !res.data) return setError('No se ha podido guardar.')
    onListo(res.data.id)
  }

  return (
    <form className="stack" onSubmit={guardar}>
      <button type="button" className="volver" onClick={() => onListo(contacto?.id ?? null)}>‹ {contacto ? contacto.name : 'Contactos'}</button>
      <h1 className="titulo-grande">{contacto ? 'Editar' : 'Nuevo contacto'}</h1>
      <label>Nombre<input value={f.name} onChange={cambiar('name')} maxLength={80} required autoFocus={!contacto} placeholder="Persona o sitio" /></label>
      <p className="ficha-label">Tipo</p>
      <div className="chips">{TIPOS.map((t) => <button key={t.id} type="button" className={f.kind === t.id ? 'chip on' : 'chip'} onClick={() => setF({ ...f, kind: t.id })}>{t.label}</button>)}</div>
      <div className="fila-campos">
        <label>Empresa<input value={f.company} onChange={cambiar('company')} maxLength={80} placeholder="Opcional" /></label>
        <label>Ciudad<input value={f.city} onChange={cambiar('city')} maxLength={60} placeholder="Opcional" /></label>
      </div>
      <div className="fila-campos">
        <label>Teléfono<input value={f.phone} onChange={cambiar('phone')} inputMode="tel" placeholder="600 000 000" /></label>
        <label>Instagram<input value={f.instagram} onChange={cambiar('instagram')} placeholder="@usuario" /></label>
      </div>
      <label>Correo<input value={f.email} onChange={cambiar('email')} inputMode="email" placeholder="Opcional" /></label>
      <label>Web<input value={f.website} onChange={cambiar('website')} placeholder="Opcional" /></label>
      <label>¿Quién lo conoce?
        <select value={f.known_by} onChange={cambiar('known_by')}>
          <option value="">Nadie en concreto</option>
          {miembros.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
        </select>
      </label>
      <label>Notas<textarea className="motivo" value={f.notes} onChange={cambiar('notes')} maxLength={10000} placeholder="Precios, cómo trabaja, para qué lo llamamos…" /></label>
      {error && <p role="alert" className="alert">{error}</p>}
      <button className="button" disabled={ocupado || !f.name.trim()}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
    </form>
  )
}
