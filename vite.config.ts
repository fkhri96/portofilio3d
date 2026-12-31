import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'

/** Browsers send every name that ends in .localhost to this computer, so the address can carry a name of its own */
const NAME = 'ael-fullstack.localhost'

const named = (server: ViteDevServer | PreviewServer) => {
  const print = server.printUrls
  server.printUrls = () => {
    const urls = server.resolvedUrls
    if (urls) urls.local = urls.local.map((url) => url.replace('//localhost', `//${NAME}`))
    print()
  }
}

export default defineConfig({
  plugins: [react(), { name: 'alamat-nama', configureServer: named, configurePreviewServer: named }],
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          react: ['react', 'react-dom'],
        },
      },
    },
  },
})
