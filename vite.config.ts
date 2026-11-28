import { defineConfig } from 'vite'
import { wefterDevtools } from '@wefterjs/devtools'

/** Vite config of the demo game. The dev server listens on the network so devices can load it. */
export default defineConfig({
  plugins: [wefterDevtools()],
  server: { host: '0.0.0.0', allowedHosts: true },
  resolve: { dedupe: ['@wefterjs/core'] },
})
