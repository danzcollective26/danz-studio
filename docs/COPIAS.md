# Copias de seguridad (D064, D093)

| Copia | Dónde | Qué lleva | Cuánto dura |
|---|---|---|---|
| Cada noche | Dentro de Supabase | Toda la base, sin fotos ni audios de las notas | 14 copias |
| Cada domingo | Repositorio **privado** de GitHub, cifrada | La base sin lo privado, más fotos y audios de las notas «Para todos» | 14 días |
| Cuando quieras | Tu móvil u ordenador (Yo → Copias) | La base sin lo privado | La guardas tú |

«Sin lo privado»: sin chats con el agente, notas anónimas ni «solo yo», ni credenciales. Si se perdiera
Supabase entero, eso no se podría recuperar desde la copia de fuera.

## Cómo funciona la del domingo
1. El administrador pulsa «Crear llave» en Yo → Copias. El móvil crea dos llaves: la pública va a la base y la
   privada se descarga en un archivo. **La privada no se sube a ningún sitio**: ni a Git, ni al chat, ni a Supabase.
2. El domingo, `docs/copias/copia.yml` (instalado en el repositorio privado) llama a la función `copia`.
   No hay claves en GitHub: cada ejecución lleva un pase firmado por GitHub, y la función solo acepta el
   repositorio apuntado en `studio_offsite_backup.repository_id`, privado y desde `main`.
3. La función entrega cada archivo ya cifrado (RSA-OAEP 4096 y AES-GCM 256), también su nombre.
4. GitHub lo guarda como artefacto y lo borra a los 14 días. Nada entra en el historial de Git.
5. Yo → Copias enseña la última y avisa si hace más de 9 días.

Gratis mientras quepa en los 500 MB de artefactos del plan gratuito de GitHub. Si el total pasa de unos
150 MB por copia, hay que buscar otro sitio.

## Instalarla
1. Aplicar la migración `20261226130000` y publicar la función `copia` con `verify_jwt` desactivado
   (hace su propia comprobación).
2. Crear el repositorio privado y poner `docs/copias/copia.yml` en `.github/workflows/copia.yml`.
3. Apuntar el número del repositorio en `studio_offsite_backup.repository_id`.
4. El administrador crea su llave.
5. Lanzar «Copia semanal» a mano una vez y abrirla para comprobar que sirve.

## Abrir una copia
1. En el repositorio privado: Actions → la ejecución → descargar `copia-danz-studio` y descomprimir.
2. `node scripts/abrir-copia.mjs <llave.json> <carpeta descomprimida> <carpeta de salida>`
3. Salen `datos.json` (una lista por tabla) y `adjuntos/` con su ruta original del almacenamiento.
4. Al acabar, borrar la carpeta de salida: lleva datos personales.

Si se pierde la llave, las copias hechas no se pueden abrir: se crea otra y la del domingo siguiente ya vale.
