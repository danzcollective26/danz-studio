import { useMemo, useState, type ComponentType, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import { useMaterial, type Item, type Prestamo } from '../useMaterial'
import {
  CATEGORIAS, PLAZOS_RAPIDOS, cantidad, categoriaLabel, errorMaterial, fechaCorta, hoyMadrid, nivel, plazo, puntosDevolucion, sumarDias, diasEntre,
} from '../domain/material'
import { Anillo } from '../brand/Portada'
import { fotoMaterial } from '../domain/imagen'
import { useCapa } from '../atras'
import { SinConexion } from '../SinConexion'
import {
  IconoAltavoz, IconoBobina, IconoCaja, IconoCamara, IconoCamiseta, IconoCheck, IconoEstrella, IconoImpresora, IconoLlave, IconoVinilo,
} from '../brand/Iconos'

type Icono = ComponentType<{ className?: string }>
const ICONOS: Record<string, Icono> = {
  ropa: IconoCamiseta, '3d': IconoImpresora, filamento: IconoBobina, sonido: IconoAltavoz,
  video: IconoCamara, dj: IconoVinilo, estudio: IconoLlave, otro: IconoCaja,
}
const iconoDe = (categoria: string) => ICONOS[categoria] ?? IconoCaja

type Vista = { tipo: 'lista' } | { tipo: 'ficha'; id: string } | { tipo: 'nuevo' } | { tipo: 'puntos' }

export function Material({ member }: { member: Member }) {
  const datos = useMaterial(member.id)
  const [vista, setVista] = useState<Vista>({ tipo: 'lista' })
  // Con la flecha atrás también puede haber cosas nuevas: se vuelve a cargar.
  useCapa(vista.tipo !== 'lista', () => { setVista({ tipo: 'lista' }); void datos.recargar() })
  const [aviso, setAviso] = useState<string | null>(null)

  const volver = (texto?: string) => {
    setVista({ tipo: 'lista' })
    setAviso(texto ?? null)
    window.scrollTo(0, 0)
    void datos.recargar()
  }

  if (vista.tipo === 'ficha') {
    const item = datos.items.find((i) => i.id === vista.id)
    if (item) return <Ficha item={item} member={member} datos={datos} onVolver={volver} />
  }
  if (vista.tipo === 'nuevo') return <Nuevo member={member} onVolver={volver} />
  if (vista.tipo === 'puntos') return <Puntos member={member} datos={datos} onVolver={() => setVista({ tipo: 'lista' })} />

  return <Lista member={member} datos={datos} aviso={aviso} onCerrarAviso={() => setAviso(null)} onAbrir={(id) => { setAviso(null); setVista({ tipo: 'ficha', id }); window.scrollTo(0, 0) }} onNuevo={() => setVista({ tipo: 'nuevo' })} onPuntos={() => setVista({ tipo: 'puntos' })} onDevuelto={volver} />
}

type Datos = ReturnType<typeof useMaterial>

function Lista({ member, datos, aviso, onCerrarAviso, onAbrir, onNuevo, onPuntos, onDevuelto }: {
  member: Member; datos: Datos; aviso: string | null; onCerrarAviso: () => void; onAbrir: (id: string) => void; onNuevo: () => void; onPuntos: () => void; onDevuelto: (texto?: string) => void
}) {
  const [categoria, setCategoria] = useState<string>('todo')
  const [buscar, setBuscar] = useState('')
  const [soloLibre, setSoloLibre] = useState(false)
  const misPuntos = datos.puntosDe(member.id)
  const miNivel = nivel(misPuntos)
  const mios = datos.abiertos.filter((p) => p.member_id === member.id)

  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase()
    return datos.items.filter((i) => (categoria === 'todo' || i.category === categoria)
      && (!soloLibre || i.status === 'disponible')
      && (!q || i.name.toLowerCase().includes(q) || (i.location ?? '').toLowerCase().includes(q)))
  }, [datos.items, categoria, buscar, soloLibre])

  const categoriasConCosas = CATEGORIAS.filter((c) => datos.items.some((i) => i.category === c.id))

  return (
    <section className="stack material">
      <header className="hero">
        <p className="eyebrow">Lo que es de todos</p>
        <h1 className="titulo-grande">Material</h1>
      </header>

      {aviso && <button type="button" className="material-aviso" onClick={onCerrarAviso}>{aviso}</button>}

      <button type="button" className="marcador pop oscura confianza" onClick={onPuntos}>
        <Anillo valor={misPuntos} total={miNivel.siguiente ? misPuntos + miNivel.siguiente.faltan : misPuntos} />
        <span className="confianza-texto">
          <span className="eyebrow">Tu confianza</span>
          <span className="confianza-nivel">{miNivel.nombre}</span>
          <span className="muted small">{miNivel.siguiente ? `${miNivel.siguiente.faltan} puntos para ${miNivel.siguiente.nombre}` : 'Nivel máximo'} · Cómo funciona ›</span>
        </span>
      </button>

      {mios.length > 0 && (
        <div className="seccion">
          <h2 className="seccion-titulo">Lo tienes tú</h2>
          {mios.map((p) => <MiPrestamo key={p.id} prestamo={p} item={datos.items.find((i) => i.id === p.item_id)} onAbrir={onAbrir} onDevuelto={onDevuelto} />)}
        </div>
      )}

      <div className="seccion">
        <h2 className="seccion-titulo">
          Inventario
          <button type="button" className="ver-todo" onClick={onNuevo}>+ Añadir</button>
        </h2>
        {datos.error && <SinConexion onReintentar={() => void datos.recargar()} />}
        <input className="material-buscar" type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar: altavoz, chaqueta, PLA…" aria-label="Buscar material" />
        <div className="chips material-filtros">
          <button type="button" className={categoria === 'todo' ? 'chip on' : 'chip'} onClick={() => setCategoria('todo')}>Todo</button>
          {categoriasConCosas.map((c) => (
            <button key={c.id} type="button" className={categoria === c.id ? 'chip on' : 'chip'} onClick={() => setCategoria(c.id)}>{c.label}</button>
          ))}
          <button type="button" className={soloLibre ? 'chip on' : 'chip'} onClick={() => setSoloLibre(!soloLibre)}>Solo libre</button>
        </div>

        {datos.cargando ? <p className="muted">Cargando…</p> : datos.error && datos.items.length === 0 ? null : datos.items.length === 0 ? (
          <div className="card material-vacio">
            <IconoCaja className="material-vacio-icono" />
            <h3>Aún no hay nada</h3>
            <p className="muted">Empieza por lo que más se presta: altavoces, cámaras, ropa de las sesiones o el filamento de la impresora.</p>
            <button type="button" className="button" onClick={onNuevo}>Añadir lo primero</button>
          </div>
        ) : visibles.length === 0 ? <p className="muted">Nada coincide con la búsqueda.</p> : (
          <div className="baldosas material-baldosas">
            {visibles.map((item) => {
              const Icon = iconoDe(item.category)
              const prestamo = datos.abiertos.find((p) => p.item_id === item.id)
              const tono = item.consumable ? 'crema' : item.status === 'disponible' ? 'acido' : 'oscura'
              const detalle = item.consumable ? cantidad(item.quantity, item.unit)
                : prestamo ? (prestamo.member_id === member.id ? 'Tú' : datos.nombreDe(prestamo.member_id))
                : item.status === 'reparacion' ? 'Arreglo' : ''
              const tarde = prestamo && plazo(prestamo.due_on).estado === 'tarde'
              const foto = datos.fotoDe(item)
              return (
                <button key={item.id} type="button" className={`baldosa pop ${tono}${tarde ? ' tarde' : ''}${foto ? ' con-foto' : ''}`} onClick={() => onAbrir(item.id)}>
                  {foto ? <img src={foto} alt="" className="baldosa-foto" /> : <Icon className="baldosa-icono" />}
                  <span className="baldosa-nombre">{item.name}</span>
                  {detalle && <span className="baldosa-detalle">{detalle}</span>}
                </button>
              )
            })}
          </div>
        )}
        <p className="muted small leyenda">
          <span className="punto acido" /> Libre <span className="punto oscuro" /> Prestado o en arreglo <span className="punto crema" /> Se gasta
        </p>
      </div>
    </section>
  )
}

function MiPrestamo({ prestamo, item, onAbrir, onDevuelto }: { prestamo: Prestamo; item?: Item; onAbrir: (id: string) => void; onDevuelto: (texto?: string) => void }) {
  const [ocupado, setOcupado] = useState(false)
  const p = plazo(prestamo.due_on)
  const Icon = iconoDe(item?.category ?? 'otro')
  async function devolver() {
    if (!supabase) return
    setOcupado(true)
    const { data, error } = await supabase.rpc('studio_return_item', { p_loan: prestamo.id, p_note: null })
    setOcupado(false)
    onDevuelto(error ? errorMaterial(error.message) : textoPuntos(Number(data)))
  }
  return (
    <div className={`prestamo ${p.estado}`}>
      <button type="button" className="prestamo-cuerpo" onClick={() => item && onAbrir(item.id)}>
        <span className="prestamo-icono"><Icon /></span>
        <span className="prestamo-texto">
          <span className="prestamo-nombre">{item?.name ?? 'Material'}</span>
          <span className="prestamo-plazo">{p.texto} · {fechaCorta(prestamo.due_on)}</span>
        </span>
      </button>
      <button type="button" className="button prestamo-devolver" disabled={ocupado} onClick={() => void devolver()}>{ocupado ? '…' : 'Devolver'}</button>
    </div>
  )
}

function textoPuntos(puntos: number): string {
  if (puntos > 0) return `Devuelto a tiempo: +${puntos} puntos de confianza. ¡Gracias!`
  return `Devuelto con retraso: ${puntos} ${puntos === -1 ? 'punto' : 'puntos'}. La próxima, pide más días antes de que venza.`
}

function Ficha({ item, member, datos, onVolver }: { item: Item; member: Member; datos: Datos; onVolver: (texto?: string) => void }) {
  const hoy = hoyMadrid()
  const prestamo = datos.abiertos.find((p) => p.item_id === item.id)
  const esMio = prestamo?.member_id === member.id
  const puedeEditar = member.role === 'admin' || item.created_by === member.id || item.owner_member_id === member.id
  const Icon = iconoDe(item.category)
  const foto = datos.fotoDe(item)
  const historial = datos.prestamos.filter((p) => p.item_id === item.id && p.returned_at).slice(0, 8)
  const gastos = datos.movimientos.filter((m) => m.item_id === item.id).slice(0, 8)
  const [motivo, setMotivo] = useState('')
  const [fecha, setFecha] = useState(sumarDias(hoy, 3))
  const [nuevaFecha, setNuevaFecha] = useState(prestamo ? sumarDias(prestamo.due_on, 3) : hoy)
  const [importe, setImporte] = useState('')
  const [para, setPara] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function llamar(fn: string, args: Record<string, unknown>, exito: (data: unknown) => string) {
    if (!supabase) return
    setOcupado(true)
    setError(null)
    const { data, error: e } = await supabase.rpc(fn, args)
    setOcupado(false)
    if (e) { setError(errorMaterial(e.message)); return }
    onVolver(exito(data))
  }

  function llevar(event: FormEvent) {
    event.preventDefault()
    void llamar('studio_take_item', { p_item: item.id, p_reason: motivo, p_due: fecha }, () => `Te llevas «${item.name}» hasta el ${fechaCorta(fecha)}. Devuélvelo a tiempo y suma +2.`)
  }

  function moverStock(signo: 1 | -1) {
    const n = Number(importe.replace(',', '.'))
    if (!Number.isFinite(n) || n <= 0) { setError('Pon una cantidad mayor que cero.'); return }
    void llamar('studio_move_stock', { p_item: item.id, p_amount: signo * n, p_reason: para || (signo > 0 ? 'Reposición' : '') },
      (q) => `${signo > 0 ? 'Repuesto' : 'Apuntado'}: quedan ${cantidad(Number(q), item.unit)} de «${item.name}».`)
  }

  async function cambiarEstado(status: Item['status']) {
    if (!supabase) return
    setOcupado(true)
    const { error: e } = await supabase.from('studio_items').update({ status, updated_at: new Date().toISOString() }).eq('id', item.id)
    setOcupado(false)
    if (e) { setError(errorMaterial(e.message)); return }
    onVolver(status === 'baja' ? `«${item.name}» ya no aparece en el inventario.` : `«${item.name}»: ${status === 'reparacion' ? 'en arreglo' : 'disponible otra vez'}.`)
  }

  async function ponerFoto(file: File | undefined) {
    if (!supabase || !file) return
    setOcupado(true)
    let nueva: string
    try { nueva = await fotoMaterial(file) } catch { setOcupado(false); setError('Esa foto no se puede usar. Prueba con otra.'); return }
    const { error: e } = await supabase.from('studio_items').update({ photo_data: nueva, updated_at: new Date().toISOString() }).eq('id', item.id)
    setOcupado(false)
    if (e) { setError(errorMaterial(e.message)); return }
    setError(null)
    void datos.recargar()
  }

  const p = prestamo ? plazo(prestamo.due_on, hoy) : null
  const diasHasta = diasEntre(hoy, fecha)

  return (
    <section className="stack ficha">
      <button type="button" className="volver" onClick={() => onVolver()}>‹ Material</button>
      <div className={`ficha-cabecera cat-${item.category}`}>
        <span className="ficha-icono">{foto ? <img src={foto} alt="" /> : <Icon />}</span>
        <div>
          <p className="eyebrow">{categoriaLabel(item.category)} · {item.owner_member_id ? `de ${datos.nombreDe(item.owner_member_id)}` : 'del colectivo'}</p>
          <h1 className="ficha-nombre">{item.name}</h1>
          {item.location && <p className="muted small">Dónde está: {item.location}</p>}
        </div>
      </div>
      {item.description && <p className="ficha-descripcion">{item.description}</p>}

      {item.consumable ? (
        <div className="card ficha-bloque">
          <p className="eyebrow">Queda</p>
          <p className="ficha-cantidad">{cantidad(item.quantity, item.unit)}</p>
          <label>Cantidad ({item.unit})<input inputMode="decimal" value={importe} onChange={(e) => setImporte(e.target.value)} placeholder="Ej.: 200" /></label>
          <label>¿Para qué?<input value={para} onChange={(e) => setPara(e.target.value)} placeholder="Ej.: piezas para la expo" maxLength={2000} /></label>
          <div className="fila-botones">
            <button type="button" className="button" disabled={ocupado} onClick={() => moverStock(-1)}>Gastar</button>
            <button type="button" className="button ghost" disabled={ocupado} onClick={() => moverStock(1)}>Reponer</button>
          </div>
        </div>
      ) : prestamo && p ? (
        <div className={`card ficha-bloque prestado ${p.estado}`}>
          <p className="eyebrow">{esMio ? 'Lo tienes tú' : `Lo tiene ${datos.nombreDe(prestamo.member_id)}`}</p>
          <p className="ficha-motivo">«{prestamo.reason}»</p>
          <p className={`ficha-plazo ${p.estado}`}>{p.texto} · hasta el {fechaCorta(prestamo.due_on)}{prestamo.extensions ? ` · ampliado ${prestamo.extensions}×` : ''}</p>
          {esMio && (
            <>
              <button type="button" className="button" disabled={ocupado} onClick={() => void llamar('studio_return_item', { p_loan: prestamo.id, p_note: null }, (d) => textoPuntos(Number(d)))}>
                Devolver ahora {p.estado !== 'tarde' && <small>(+{puntosDevolucion(0)})</small>}
              </button>
              {p.estado !== 'tarde' && prestamo.extensions < 2 && (
                <div className="ficha-ampliar">
                  <label>¿Necesitas más días? Nueva fecha<input type="date" value={nuevaFecha} min={sumarDias(prestamo.due_on, 1)} max={sumarDias(hoy, 60)} onChange={(e) => setNuevaFecha(e.target.value)} /></label>
                  <button type="button" className="button ghost" disabled={ocupado} onClick={() => void llamar('studio_extend_loan', { p_loan: prestamo.id, p_due: nuevaFecha }, () => `Hecho: ahora vence el ${fechaCorta(nuevaFecha)}. Sin perder puntos.`)}>Pedir más días</button>
                </div>
              )}
            </>
          )}
          {!esMio && (member.role === 'admin' || item.owner_member_id === member.id) && (
            <button type="button" className="button ghost" disabled={ocupado} onClick={() => void llamar('studio_return_item', { p_loan: prestamo.id, p_note: `Recibido por ${member.display_name}` }, () => `Marcado como devuelto. Los puntos van a ${datos.nombreDe(prestamo.member_id)}.`)}>
              Ya me lo ha devuelto
            </button>
          )}
        </div>
      ) : item.status === 'reparacion' ? (
        <div className="card ficha-bloque"><p className="eyebrow">En arreglo</p><p className="muted">Ahora mismo no se puede llevar.</p></div>
      ) : (
        <form className="card ficha-bloque" onSubmit={llevar}>
          <p className="eyebrow">Está libre</p>
          <h2 className="ficha-sub">Me lo llevo</h2>
          <label>¿Para qué lo necesitas?<textarea className="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2} maxLength={2000} placeholder="Ej.: bolo del sábado en la Sala X" required /></label>
          <p className="ficha-label">¿Hasta cuándo?</p>
          <div className="chips">
            {PLAZOS_RAPIDOS.map((r) => {
              const f = sumarDias(hoy, r.dias)
              return <button key={r.dias} type="button" className={fecha === f ? 'chip on' : 'chip'} onClick={() => setFecha(f)}>{r.label}</button>
            })}
          </div>
          <label>O elige el día<input type="date" value={fecha} min={hoy} max={sumarDias(hoy, 60)} onChange={(e) => setFecha(e.target.value)} /></label>
          <p className="muted small">Hasta el {fechaCorta(fecha)} ({diasHasta === 0 ? 'hoy' : `${diasHasta} ${diasHasta === 1 ? 'día' : 'días'}`}). A tiempo suma +2; si vas justo, pide más días antes de que venza.</p>
          <button className="button" disabled={ocupado || motivo.trim().length < 3}>{ocupado ? 'Guardando…' : 'Me lo llevo'}</button>
        </form>
      )}

      {error && <p role="alert" className="alert">{error}</p>}

      {(historial.length > 0 || gastos.length > 0) && (
        <div className="seccion">
          <h2 className="seccion-titulo sin-margen">Historial</h2>
          <ul className="historial">
            {historial.map((h) => {
              const tarde = h.returned_at ? diasEntre(h.due_on, hoyMadrid(new Date(h.returned_at))) : 0
              return (
                <li key={h.id}>
                  <strong>{datos.nombreDe(h.member_id)}</strong> · {h.reason}
                  <span className="muted small"> · {fechaCorta(h.taken_at.slice(0, 10))} → {h.returned_at ? fechaCorta(hoyMadrid(new Date(h.returned_at))) : ''}{tarde > 0 ? ` (${tarde} d tarde)` : ''}</span>
                </li>
              )
            })}
            {gastos.map((g) => (
              <li key={g.id}><strong>{datos.nombreDe(g.member_id)}</strong> · {g.amount > 0 ? '+' : ''}{cantidad(g.amount, item.unit)} · {g.reason}<span className="muted small"> · {fechaCorta(g.created_at.slice(0, 10))}</span></li>
            ))}
          </ul>
        </div>
      )}

      {puedeEditar && !prestamo && (
        <div className="ficha-gestion">
          <label className="chip file-button">{item.has_photo ? 'Cambiar foto' : 'Poner foto'}<input type="file" accept="image/*" disabled={ocupado} onChange={(e) => void ponerFoto(e.target.files?.[0])} /></label>
          {item.status === 'reparacion'
            ? <button type="button" className="chip" disabled={ocupado} onClick={() => void cambiarEstado('disponible')}>Ya está arreglado</button>
            : !item.consumable && <button type="button" className="chip" disabled={ocupado} onClick={() => void cambiarEstado('reparacion')}>Necesita arreglo</button>}
          <button type="button" className="chip" disabled={ocupado} onClick={() => { if (window.confirm(`¿Quitar «${item.name}» del inventario?`)) void cambiarEstado('baja') }}>Quitar del inventario</button>
        </div>
      )}
    </section>
  )
}

/** Elegir foto: la cámara directa y, aparte, la galería (en Android y en iPhone cada una abre lo suyo). */
function ElegirFoto({ foto, onFoto, onError }: { foto: string | null; onFoto: (foto: string | null) => void; onError: (texto: string | null) => void }) {
  const [preparando, setPreparando] = useState(false)
  async function elegir(input: HTMLInputElement) {
    const file = input.files?.[0]
    if (!file) return
    setPreparando(true)
    try { onFoto(await fotoMaterial(file)); onError(null) } catch { onError('Esa foto no se puede usar. Prueba con otra.') }
    setPreparando(false)
    // Para poder elegir otra vez la misma foto.
    input.value = ''
  }
  return (
    <div className="foto-elegir">
      <label className={foto ? 'foto-hueco con-foto' : 'foto-hueco'}>
        {foto ? <img src={foto} alt="Foto elegida" /> : <><IconoCamara className="foto-icono" /><span>{preparando ? 'Preparando…' : 'Hacer foto'}</span></>}
        <input type="file" accept="image/*" capture="environment" aria-label={foto ? 'Repetir la foto' : 'Hacer foto'} onChange={(e) => void elegir(e.target)} />
      </label>
      <div className="foto-otras">
        <label className="chip file-button">Galería<input type="file" accept="image/*" aria-label="Elegir de la galería" onChange={(e) => void elegir(e.target)} /></label>
        {foto && <button type="button" className="chip" onClick={() => onFoto(null)}>Quitar foto</button>}
      </div>
    </div>
  )
}

/** Alta rápida (D087): foto, nombre y a por el siguiente. El tipo y el sitio se quedan puestos de uno a otro. */
function Nuevo({ member, onVolver }: { member: Member; onVolver: (texto?: string) => void }) {
  const [foto, setFoto] = useState<string | null>(null)
  const [nombre, setNombre] = useState('')
  const [categoria, setCategoria] = useState<string>('sonido')
  const [descripcion, setDescripcion] = useState('')
  const [lugar, setLugar] = useState('')
  const [mio, setMio] = useState(false)
  const [consumible, setConsumible] = useState(false)
  const [cant, setCant] = useState('')
  const [unidad, setUnidad] = useState('g')
  const [detalles, setDetalles] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hechos, setHechos] = useState<{ nombre: string; foto: string | null; categoria: string }[]>([])

  function elegirCategoria(id: string) {
    setCategoria(id)
    if (id === 'filamento') { setConsumible(true); setUnidad('g'); setDetalles(true) }
    else if (categoria === 'filamento') setConsumible(false)
  }

  async function guardar(event: FormEvent) {
    event.preventDefault()
    if (!supabase || ocupado || !nombre.trim()) return
    const n = Number(cant.replace(',', '.'))
    if (consumible && (!cant.trim() || !Number.isFinite(n) || n < 0)) { setDetalles(true); setError('Pon cuánto hay ahora.'); return }
    setOcupado(true)
    const { error: e } = await supabase.from('studio_items').insert({
      name: nombre.trim(), category: categoria, description: descripcion.trim() || null, location: lugar.trim() || null, photo_data: foto,
      owner_member_id: mio ? member.id : null, consumable: consumible, quantity: consumible ? n : null, unit: consumible ? unidad : null, created_by: member.id,
    })
    setOcupado(false)
    if (e) { setError(errorMaterial(e.message)); return }
    setHechos((cur) => [{ nombre: nombre.trim(), foto, categoria }, ...cur])
    setFoto(null); setNombre(''); setDescripcion(''); setCant(''); setError(null)
    // Se cierra el teclado para que quede a la vista «Hacer foto».
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    window.scrollTo(0, 0)
  }

  const terminar = () => {
    if ((foto || nombre.trim()) && !window.confirm('Lo que tienes a medias no se ha guardado. ¿Salir?')) return
    onVolver(hechos.length === 0 ? undefined : hechos.length === 1 ? `«${hechos[0].nombre}» ya está en el inventario.` : `${hechos.length} cosas nuevas en el inventario.`)
  }

  return (
    <form className="stack ficha" onSubmit={guardar}>
      <button type="button" className="volver" onClick={terminar}>‹ Material</button>
      <h1 className="titulo-grande">Añadir</h1>
      {hechos.length > 0 && (
        <div className="alta-hechos" role="status">
          <p><strong>{hechos.length === 1 ? '1 guardada' : `${hechos.length} guardadas`}.</strong> Última: {hechos[0].nombre}</p>
          <div className="alta-minis" aria-hidden="true">
            {hechos.slice(0, 6).map((h, i) => {
              const Icon = iconoDe(h.categoria)
              return h.foto ? <img key={hechos.length - i} src={h.foto} alt="" /> : <span key={hechos.length - i}><Icon /></span>
            })}
          </div>
        </div>
      )}
      <ElegirFoto foto={foto} onFoto={setFoto} onError={setError} />
      <label>¿Qué es?<input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} placeholder="Ej.: Altavoz JBL grande" enterKeyHint="done" required /></label>
      <div className="chips material-filtros" role="group" aria-label="Tipo">
        {CATEGORIAS.map((c) => (
          <button key={c.id} type="button" className={categoria === c.id ? 'chip on' : 'chip'} aria-pressed={categoria === c.id} onClick={() => elegirCategoria(c.id)}>{c.label}</button>
        ))}
      </div>
      {error && <p role="alert" className="alert">{error}</p>}
      <button className="button" disabled={ocupado || !nombre.trim()}>{ocupado ? 'Guardando…' : 'Guardar y otra'}</button>
      <button type="button" className="ver-todo" aria-expanded={detalles} onClick={() => setDetalles((v) => !v)}>{detalles ? 'Menos detalles' : 'Sitio, dueño y más detalles'}</button>
      {detalles && (
        <>
          <label>¿Dónde se guarda?<input value={lugar} onChange={(e) => setLugar(e.target.value)} maxLength={80} placeholder="Ej.: estudio, estantería de arriba" /></label>
          <label>Detalles<textarea className="motivo" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} maxLength={5000} rows={2} placeholder="Talla, cables que lleva, cómo cuidarlo…" /></label>
          <div className="interruptores">
            <button type="button" className={mio ? 'chip on' : 'chip'} onClick={() => setMio(!mio)} aria-pressed={mio}>{mio ? '✓ ' : ''}Es mío y lo presto</button>
            <button type="button" className={consumible ? 'chip on' : 'chip'} onClick={() => setConsumible(!consumible)} aria-pressed={consumible}>{consumible ? '✓ ' : ''}Se gasta (filamento, pilas…)</button>
          </div>
          {consumible && (
            <div className="fila-campos">
              <label>Cuánto hay<input inputMode="decimal" value={cant} onChange={(e) => setCant(e.target.value)} placeholder="1000" /></label>
              <label>Unidad<select value={unidad} onChange={(e) => setUnidad(e.target.value)}><option value="g">gramos</option><option value="rollos">rollos</option><option value="uds">unidades</option><option value="m">metros</option></select></label>
            </div>
          )}
          <p className="muted small sin-margen">El tipo, el sitio y el dueño se quedan puestos para la siguiente.</p>
        </>
      )}
      {hechos.length > 0 && <button type="button" className="button ghost" onClick={terminar}>He terminado</button>}
    </form>
  )
}

function Puntos({ member, datos, onVolver }: { member: Member; datos: Datos; onVolver: () => void }) {
  const puntos = datos.puntosDe(member.id)
  const n = nivel(puntos)
  const mios = datos.eventos.filter((e) => e.member_id === member.id)
  return (
    <section className="stack ficha">
      <button type="button" className="volver" onClick={onVolver}>‹ Material</button>
      <div className="puntos-cabecera">
        <Anillo valor={puntos} total={n.siguiente ? puntos + n.siguiente.faltan : puntos} className="anillo-grande" />
        <div>
          <p className="eyebrow">Tu nivel</p>
          <h1 className="titulo-grande">{n.nombre}</h1>
          <p className="muted">{n.texto}</p>
        </div>
      </div>
      <div className="card">
        <h2 className="ficha-sub">Cómo funcionan los puntos</h2>
        <ul className="reglas">
          <li><IconoEstrella className="regla-icono" /> Empiezas con 10 puntos.</li>
          <li><IconoCheck className="regla-icono" /> <span>Devuelves a tiempo: <strong>+2</strong>.</span></li>
          <li><span className="regla-num">−1</span> Uno o dos días tarde.</li>
          <li><span className="regla-num">−2</span> Hasta una semana tarde.</li>
          <li><span className="regla-num">−3</span> Más de una semana.</li>
          <li><IconoCheck className="regla-icono" /> Pedir más días antes de que venza no quita nada (hasta dos veces).</li>
          <li><IconoEstrella className="regla-icono" /> La cuota del estudio a tiempo y echar una mano también suman.</li>
        </ul>
        <p className="muted small">Niveles: Semilla (menos de 10), Brote (10), Flor (25) y Jardín (50). No es para castigar: es para que todo vuelva a su sitio y sepamos en quién apoyarnos.</p>
      </div>
      {mios.length > 0 && (
        <div className="seccion">
          <h2 className="seccion-titulo sin-margen">Tu historial</h2>
          <ul className="historial">
            {mios.map((e) => (
              <li key={e.id}><span className={e.points > 0 ? 'mas' : 'menos'}>{e.points > 0 ? `+${e.points}` : e.points}</span> {e.reason}<span className="muted small"> · {fechaCorta(e.created_at.slice(0, 10))}</span></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
