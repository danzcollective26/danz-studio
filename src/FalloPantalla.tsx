import { Component, type ReactNode } from 'react'
import { anotarFallo } from './estreno'

/** Si una pantalla no se puede bajar o falla al pintarse, se dice y se ofrece recargar; el menú sigue funcionando. */
export class FalloPantalla extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false }

  static getDerivedStateFromError() { return { fallo: true } }

  componentDidCatch(error: Error) { anotarFallo(`Pantalla: ${error.message}`) }

  render() {
    if (!this.state.fallo) return this.props.children
    return (
      <div className="card sin-conexion" role="alert">
        <p><strong>No se ha podido abrir esta pantalla.</strong> Revisa la conexión y recarga: lo que tengas guardado sigue ahí.</p>
        <button type="button" className="button" onClick={() => window.location.reload()}>Recargar</button>
      </div>
    )
  }
}
