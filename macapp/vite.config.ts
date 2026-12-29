import { defineConfig } from 'vite'

// Packs the server and everything it uses into the app, so it runs without this folder.
export default defineConfig({
  ssr: { noExternal: true },
  build: { ssr: 'server/mac.ts', copyPublicDir: false },
})
