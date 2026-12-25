/** Recorta una imagen en cuadrado y la reduce en el propio móvil (JPEG de 600 px) antes de subirla. */
export async function portadaCuadrada(file: File, lado = 600): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const corte = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = lado
  canvas.height = lado
  canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - corte) / 2, (bitmap.height - corte) / 2, corte, corte, 0, 0, lado, lado)
  // Si pesa demasiado para guardarla, se baja la calidad.
  for (const calidad of [0.82, 0.65, 0.45]) {
    const data = canvas.toDataURL('image/jpeg', calidad)
    if (data.length <= 290_000) return data
  }
  throw new Error('grande')
}
