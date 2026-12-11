import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

// Tablas con más de un camino hacia studio_members (autor + tabla de votos o lecturas):
// al pedir el nombre hay que decir qué relación usar, o la consulta falla entera.
const AMBIGUAS = ['studio_board_items', 'studio_announcements']

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? archivos(p) : /\.(ts|tsx)$/.test(n) ? [p] : []
  })
}

test('las consultas a tablas ambiguas indican qué relación con studio_members usan', () => {
  for (const f of [...archivos('src'), ...archivos('supabase/functions')]) {
    const texto = readFileSync(f, 'utf8')
    for (const tabla of AMBIGUAS) {
      const re = new RegExp(`from\\('${tabla}'\\)[\\s\\S]{0,40}?\\.select\\('([^']*)'`, 'g')
      for (const m of texto.matchAll(re)) {
        assert.ok(!/studio_members\(/.test(m[1]), `${f}: ${tabla} usa studio_members( sin indicar la relación`)
      }
    }
  }
})
