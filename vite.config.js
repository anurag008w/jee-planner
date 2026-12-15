import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'

// The version the app shows in Settings comes from here. package.json is the
// single source of truth: the release workflow syncs it to the release tag
// before building, so the shown version can never drift from the release.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const appVersion = String(process.env.VITE_APP_VERSION || pkg.version).replace(/^v/, '')

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
  },
})
