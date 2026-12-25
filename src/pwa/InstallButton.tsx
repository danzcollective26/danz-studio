import { useEffect, useState } from 'react'
import { clearInstallPrompt, getInstallPrompt, isIos, isStandalone, onInstallChange } from './install'

/** Botón «Instalar app». En Android abre el aviso del sistema; en iPhone explica los pasos. */
export function InstallButton() {
  const [installed, setInstalled] = useState(isStandalone)
  const [canPrompt, setCanPrompt] = useState(() => Boolean(getInstallPrompt()))
  const [help, setHelp] = useState(false)

  useEffect(() => onInstallChange(() => {
    setCanPrompt(Boolean(getInstallPrompt()))
    setInstalled(isStandalone())
  }), [])

  if (installed) return null

  async function install() {
    const pending = getInstallPrompt()
    if (!pending) {
      setHelp(true)
      return
    }
    try {
      await pending.prompt()
      await pending.userChoice
    } catch {
      setHelp(true)
    } finally {
      clearInstallPrompt()
    }
  }

  return (
    <div className="install">
      <button type="button" className="button ghost" onClick={() => void install()}>
        Instalar la app
      </button>
      {help && (
        <p className="muted install-help" role="status">
          {isIos()
            ? 'En iPhone: pulsa Compartir (el cuadrado con la flecha) y luego «Añadir a pantalla de inicio».'
            : canPrompt
              ? 'Si no aparece el aviso, abre el menú ⋮ del navegador y elige «Instalar app».'
              : 'Abre el menú ⋮ del navegador y elige «Instalar app» o «Añadir a pantalla de inicio».'}
        </p>
      )}
    </div>
  )
}
