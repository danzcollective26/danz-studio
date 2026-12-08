// Textos derivados de la carta (puros, probados con node:test).

/** «Querido Jokeino Balaklava,» → «Jokeino Balaklava» para el sobre. */
export function envelopeName(title: string, fallback: string): string {
  const clean = title.replace(/^(queridos?|queridas?|hola)\s+/i, '').replace(/[,.:;!]+\s*$/, '').trim()
  return clean && clean.length <= 40 ? clean : fallback
}

/** «Cosa y toda la familia DANZ» → firma «Cosa» y línea «y toda la familia DANZ». */
export function splitSignature(signature: string): [string, string] {
  const at = signature.indexOf(' y ')
  return at > 0 ? [signature.slice(0, at), signature.slice(at + 1)] : [signature, '']
}

/** Los párrafos que empiezan por «P.D.» van después de la firma, escritos a mano. */
export function isPostscript(paragraph: string): boolean {
  return /^\s*p\.?\s?d\.?(\s|:)/i.test(paragraph)
}

/** Pequeña variación determinista por palabra (giro, altura y carga de tinta) para que
 *  el texto parezca escrito a mano y no repetido por una máquina. */
export function inkJitter(word: string, index: number): { r: number; y: number; o: number } {
  let h = 2166136261 ^ index
  for (const ch of word) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  const n = (shift: number) => ((h >>> shift) & 255) / 255
  return {
    r: Math.round((n(0) - 0.5) * 2.4 * 100) / 100,
    y: Math.round((n(8) - 0.5) * 2.2 * 100) / 100,
    o: Math.round((0.84 + n(16) * 0.16) * 100) / 100,
  }
}
