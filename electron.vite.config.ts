import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

const shared = resolve(__dirname, 'src/shared')

export default defineConfig({
  main: {
    resolve: { alias: { '@shared': shared } }
  },
  preload: {
    resolve: { alias: { '@shared': shared } }
  },
  renderer: {
    resolve: {
      alias: {
        '@shared': shared,
        '@renderer': resolve(__dirname, 'src/renderer/src')
      }
    },
    plugins: [react()],
    build: {
      rollupOptions: {
        input: {
          // The operator window (the control screen).
          index: resolve(__dirname, 'src/renderer/index.html'),
          // Audience and Stage output windows share one page; the role comes from the URL.
          output: resolve(__dirname, 'src/renderer/output.html')
        }
      }
    }
  }
})
