import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // Las librerías van aparte: al publicar un cambio, el móvil no las vuelve a bajar.
        codeSplitting: { groups: [{ name: 'librerias', test: /node_modules/ }] },
      },
    },
  },
})
