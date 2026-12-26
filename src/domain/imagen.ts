/** Recorta una imagen en cuadrado y la reduce en el propio móvil (JPEG) antes de subirla. `max` es el largo que admite la base. */
async function cuadrada(file: File, lado: number, max: number): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const corte = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = lado
  canvas.height = lado
  canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - corte) / 2, (bitmap.height - corte) / 2, corte, corte, 0, 0, lado, lado)
  bitmap.close()
  // Si pesa demasiado para guardarla, se baja la calidad.
  for (const calidad of [0.82, 0.65, 0.45, 0.3]) {
    const data = canvas.toDataURL('image/jpeg', calidad)
    if (data.length <= max) return data
  }
  throw new Error('grande')
}

export const portadaCuadrada = (file: File) => cuadrada(file, 600, 290_000)
/** Foto de una cosa de Material: más pequeña, porque se ven muchas a la vez. */
export const fotoMaterial = (file: File) => cuadrada(file, 360, 59_000)
/** Foto de una idea de la Mesa. */
export const fotoIdea = (file: File) => cuadrada(file, 480, 59_000)
