/** Aviso de que algo no se ha podido cargar (D083): nunca se enseña «vacío» o «al día» si no lo sabemos. */
export function SinConexion({ onReintentar }: { onReintentar: () => void }) {
  return (
    <div className="card sin-conexion" role="alert">
      <p><strong>No se ha podido cargar.</strong> Puede que falten cosas: revisa la conexión y prueba otra vez.</p>
      <button type="button" className="button ghost" onClick={onReintentar}>Reintentar</button>
    </div>
  )
}
