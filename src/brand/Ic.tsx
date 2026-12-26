import * as I from './Iconos'

/** Iconos propios por nombre, para ponerlos dentro de un texto o de un botón. */
const ICONOS = {
  alerta: I.IconoAlerta, camara: I.IconoCamara, bocadillo: I.IconoBocadillo, bombilla: I.IconoBombilla, brillo: I.IconoBrillo, caja: I.IconoCaja,
  calendario: I.IconoCalendario, camiseta: I.IconoCamiseta, campana: I.IconoCampana, casa: I.IconoCasa, cascos: I.IconoCascos,
  check: I.IconoCheck, chincheta: I.IconoChincheta, cohete: I.IconoCohete, compartir: I.IconoCompartir, copiar: I.IconoCopiar,
  cruz: I.IconoCruz, debate: I.IconoDebate, diana: I.IconoDiana, dinero: I.IconoDinero, duda: I.IconoDuda, edificio: I.IconoEdificio,
  enlace: I.IconoEnlace, estrella: I.IconoEstrella, fiesta: I.IconoFiesta, foto: I.IconoFoto, gente: I.IconoGente, impresora: I.IconoImpresora,
  lupa: I.IconoLupa, mano: I.IconoMano, megafono: I.IconoMegafono, micro: I.IconoMicro, movil: I.IconoMovil, nota: I.IconoNota,
  ojo: I.IconoOjo, pausa: I.IconoPausa, pizarra: I.IconoPizarra, quizas: I.IconoQuizas, reloj: I.IconoReloj, senal: I.IconoSenal,
  sinver: I.IconoSinVer, tareas: I.IconoTareas, video: I.IconoVideo, vinilo: I.IconoVinilo, voto: I.IconoVoto,
}
export type NombreIcono = keyof typeof ICONOS

export function Ic({ n, className = '' }: { n: NombreIcono; className?: string }) {
  const Icono = ICONOS[n]
  return <Icono className={`ic ${className}`} />
}
