import { useEffect, useState, type ComponentType } from 'react'
import { YeppoFlor, type Gesto } from '../brand/YeppoFlor'
import { IconoCaja, IconoCara, IconoMegafono, IconoPizarra, IconoPluma, IconoNota } from '../brand/Iconos'

// v2: al añadir agenda, sello, contactos, comunicados y avisos, se vuelve a enseñar a todos una vez.
const CLAVE = 'danz-studio-guia-v2'

// Sale sola como mucho dos veces; después solo desde «Ver la guía» en Inicio.
const MAX_SOLA = 2
export function guiaVista(): boolean {
  try {
    if (localStorage.getItem(CLAVE) === 'vista') return true
    return Number(localStorage.getItem(`${CLAVE}-veces`) ?? 0) >= MAX_SOLA
  } catch { return false }
}
/** Cuenta una aparición automática de la guía. */
export function contarGuia() {
  try {
    const veces = Number(localStorage.getItem(`${CLAVE}-veces`) ?? 0) + 1
    localStorage.setItem(`${CLAVE}-veces`, String(veces))
  } catch { /* modo privado */ }
}
function marcarVista() {
  try { localStorage.setItem(CLAVE, 'vista') } catch { /* modo privado: se volverá a mostrar */ }
}

type Paso = { gesto: Gesto; Icon?: ComponentType<{ className?: string }>; titulo: string; texto: string; puntos?: [string, string][]; pronto?: boolean }

function pasos(nombre: string): Paso[] {
  return [
    {
      gesto: 'guino',
      titulo: `¡Epa, ${nombre}!`,
      texto: 'Soy Yeppo, la flor de DANZ. Esto es DANZ Studio: la casa por dentro del colectivo. La DANZ App es para la gente de fuera; esta es solo para nosotros.',
    },
    {
      gesto: 'feliz', Icon: IconoPluma,
      titulo: 'Suelta lo que tengas en la cabeza',
      texto: 'Una idea, una duda, un plan a las tres de la mañana: apúntalo en Notas. No hace falta que esté bonito, yo te ayudo a ordenarlo.',
      puntos: [['Escribe', 'una nota en segundos.'], ['Dicta', 'con el micro si vas con prisa.'], ['Comparte', 'un mensaje o un audio de WhatsApp directo a la app.']],
    },
    {
      gesto: 'curioso', Icon: IconoNota,
      titulo: 'Tú decides quién lo ve',
      texto: 'Cada nota tiene su nivel. Si algo de lo que escribes en privado puede sentarle mal a alguien, te lo digo solo a ti y con calma.',
      puntos: [['Para todos', 'la ve todo el colectivo.'], ['Anónima', 'la idea puede subir a la Mesa, pero nunca digo que es tuya.'], ['Solo yo', 'no la ve nadie más. La Mesa no la toca.']],
    },
    {
      gesto: 'feliz', Icon: IconoPizarra,
      titulo: 'La mesa y las reuniones',
      texto: 'Junto las notas que van hacia el mismo sitio y las subo a la pizarra. Yo ordeno y propongo; las decisiones las tomáis vosotros, en reunión.',
      puntos: [['Pizarra', 'Nuevas, En debate, Aceptadas y Aparcadas.'], ['Reuniones', 'orden del día, temporizador que avisa si os pasáis y acuerdos que llegan como misión.'], ['Acta', 'lista para pegar en el grupo de WhatsApp.']],
    },
    {
      gesto: 'calma', Icon: IconoCara,
      titulo: 'Y para ti, un oído',
      texto: 'Tu agente personal está para pensar en voz alta, desahogarte, preparar una conversación difícil o aclararte antes de una reunión. Lo tienes en la pestaña «Agente» y en la app solo lo ves tú, ni los administradores (para contestarte, se envía a la IA de Claude). Tocando tu inicial, arriba a la derecha en Inicio, le cambias el nombre y el tono. Y si algún día pesa mucho, te animaré a hablarlo con alguien de confianza o con un profesional.',
    },
    {
      gesto: 'sorpresa', Icon: IconoMegafono,
      titulo: 'Enterarte de todo sin perseguir a nadie',
      texto: 'Lo importante llega solo a tu móvil, una vez al día como mucho. Actívalo tocando tu inicial en Inicio → «Avisos en el móvil». Y si alguien abre una llamada del colectivo, te avisa para unirte.',
      puntos: [['Comunicados', 'avisos para todos con ✓ enviado, ✓✓ abierto y ✓✓ leído. Pulsa «Leído, entendido».'], ['Agenda', 'bolos, fiestas, sesiones y lanzamientos. Di si vas y añádelo a tu calendario.'], ['Recordatorios', 'devoluciones, reuniones y misiones nuevas.']],
    },
    {
      gesto: 'feliz', Icon: IconoCaja,
      titulo: 'Lo que es de todos',
      texto: 'Todo lo del colectivo, ordenado y a mano:',
      puntos: [['Material', 'llévate algo diciendo para qué y hasta cuándo. A tiempo suma confianza.'], ['Contactos', 'fotógrafos, salas, talleres… con quién los conoce y sus estrellas.'], ['Sello', 'cada lanzamiento con sus fases y sus tareas con fecha.'], ['Misiones', 'pequeños encargos en Inicio para echar una mano.']],
    },
    {
      gesto: 'guino',
      titulo: 'Tu primer paso',
      texto: 'Instala la app, activa los avisos y escribe tu primera nota, aunque sea un «hola». Estas primeras semanas, Cosa ve qué secciones se usan y lee lo que dejéis en «Opinión» (en «Todo DANZ», en Inicio) para mejorar la app; tus chats conmigo y tus notas «Solo yo» no los ve nadie. Si te pierdes, toca «Guía» en Inicio y vuelvo.',
    },
  ]
}

/** Texto que se va escribiendo, como si Yeppo hablara. Un toque lo completa. */
function useEscritura(texto: string) {
  const reducido = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [n, setN] = useState(reducido ? texto.length : 0)
  useEffect(() => {
    if (reducido) { setN(texto.length); return }
    setN(0)
    const t = window.setInterval(() => setN((v) => { if (v >= texto.length) { window.clearInterval(t); return v } return v + 2 }), 22)
    return () => window.clearInterval(t)
  }, [texto, reducido])
  return { visible: texto.slice(0, n), hecho: n >= texto.length, completar: () => setN(texto.length) }
}

export function Guia({ nombre, onClose, onPrimeraNota }: { nombre: string; onClose: () => void; onPrimeraNota: () => void }) {
  const lista = pasos(nombre)
  const [i, setI] = useState(0)
  const paso = lista[i]
  const ultimo = i === lista.length - 1
  const { visible, hecho, completar } = useEscritura(paso.texto)
  const cerrar = (accion: () => void) => { marcarVista(); accion() }

  return (
    <div className="guia" role="dialog" aria-modal="true" aria-label="Guía de DANZ Studio">
      <div className="guia-arriba">
        <div className="guia-puntos" aria-label={`Paso ${i + 1} de ${lista.length}`}>
          {lista.map((_, k) => <span key={k} className={k === i ? 'on' : k < i ? 'hecho' : ''} />)}
        </div>
        {!ultimo && <button type="button" className="guia-saltar" onClick={() => cerrar(onClose)}>Saltar</button>}
      </div>

      <div className="guia-escena" key={i}>
        <YeppoFlor gesto={paso.gesto} hablando={!hecho} className="guia-yeppo" />
        <div className="guia-bocadillo" onClick={completar}>
          <p className="eyebrow">Yeppo{paso.pronto && <span className="guia-pronto">Muy pronto</span>}</p>
          <h1 className="guia-titulo">
            {paso.Icon && <paso.Icon className="guia-icono" />}
            {paso.titulo}
          </h1>
          <p className="guia-texto" aria-hidden="true"><span className="guia-fantasma">{paso.texto}</span><span className="guia-escrito">{visible}{!hecho && <span className="guia-cursor" />}</span></p>
          <span className="sr-only">{paso.texto}</span>
          {paso.puntos && (
            <ul className={hecho ? 'guia-lista on' : 'guia-lista'}>
              {paso.puntos.map(([a, b]) => <li key={a}><strong>{a}</strong> {b}</li>)}
            </ul>
          )}
        </div>
      </div>

      <div className="guia-botones">
        {i > 0 && <button type="button" className="button ghost" onClick={() => setI(i - 1)}>Atrás</button>}
        {ultimo ? (
          <>
            <button type="button" className="button" onClick={() => cerrar(onPrimeraNota)}>Escribir mi primera nota</button>
            <button type="button" className="button ghost" onClick={() => cerrar(onClose)}>Ir a Inicio</button>
          </>
        ) : (
          <button type="button" className="button" onClick={() => (hecho ? setI(i + 1) : completar())}>Siguiente</button>
        )}
      </div>
    </div>
  )
}
