// Abre una copia semanal (D093): node scripts/abrir-copia.mjs <llave.json> <carpeta con los .danz> <carpeta de salida>
// Necesita Node 22.18 o posterior. La salida lleva datos personales: fuera de este repositorio y borrarla al acabar.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { abrir } from '../supabase/functions/copia/logic.ts'

const [llave, entrada, salida] = process.argv.slice(2)
if (!salida) { console.error('Uso: node scripts/abrir-copia.mjs <llave.json> <carpeta con los .danz> <carpeta de salida>'); process.exit(2) }
const { privada } = JSON.parse(readFileSync(llave, 'utf8'))
const base = resolve(salida)
let bien = 0
for (const nombre of readdirSync(entrada).filter((n) => n.endsWith('.danz')).sort()) {
  const { archivo, contenido } = await abrir(new Uint8Array(readFileSync(join(entrada, nombre))), privada)
  const destino = resolve(base, archivo.nombre)
  // El nombre viene de dentro del archivo: nunca se escribe fuera de la carpeta de salida.
  if (!destino.startsWith(base + sep)) throw new Error(`nombre no válido en ${nombre}`)
  mkdirSync(dirname(destino), { recursive: true })
  writeFileSync(destino, contenido)
  bien += 1
}
if (!bien) { console.error('No hay archivos .danz en esa carpeta.'); process.exit(1) }
const datos = JSON.parse(readFileSync(join(base, 'datos.json'), 'utf8'))
console.log(`${bien} archivos abiertos. Copia del ${datos.exported_at}, con ${Object.keys(datos.tables).length} tablas.`)
