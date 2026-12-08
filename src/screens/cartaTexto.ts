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
