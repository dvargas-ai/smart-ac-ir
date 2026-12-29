import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'

function offlineApp(): Plugin {
  return {
    name: 'brisa-offline-app',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const publicAssets = ['/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/badge-96.png']
        const buildAssets = Object.keys(bundle)
          .filter((name) => name === 'index.html' || name.startsWith('assets/'))
          .sort()
        const worker = readFileSync(new URL('./src/service-worker.js', import.meta.url), 'utf8')
        const version = createHash('sha256').update(worker)
        for (const name of buildAssets) {
          const asset = bundle[name]
          version.update(name).update(asset.type === 'asset' ? asset.source : asset.code)
        }
        for (const name of publicAssets) {
          version.update(readFileSync(new URL(`./public${name}`, import.meta.url)))
        }
        const cacheName = `brisa-app-${version.digest('hex').slice(0, 16)}`
        const base = this.environment.config.base
        const urls = [...buildAssets, ...publicAssets.map((name) => name.slice(1))].map((name) => base + name)
        this.emitFile({
          type: 'asset',
          fileName: 'service-worker.js',
          source: `const cacheName = ${JSON.stringify(cacheName)};\nconst appAssets = ${JSON.stringify(urls)};\nconst appBase = ${JSON.stringify(base)};\n${worker}`,
        })
      },
    },
  }
}

export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const env = loadEnv(mode, root, 'BRISA_')
  const clientEnv = { ...loadEnv(mode, root, 'VITE_'), ...loadEnv(mode, process.cwd(), 'VITE_') }
  const directBuild = mode === 'cloud-direct'
  const cloudBuild = mode === 'cloud' || directBuild
  const publicKey = clientEnv.VITE_SUPABASE_ANON_KEY
  if (directBuild && (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(clientEnv.VITE_SUPABASE_URL ?? '') || !publicKey)) {
    throw new Error('Configura la URL del proyecto Supabase y su clave pública antes de compilar para publicación directa.')
  }
  if (publicKey && !publicKey.startsWith('sb_publishable_')) {
    let role: unknown
    try { role = JSON.parse(Buffer.from(publicKey.split('.')[1], 'base64url').toString()).role }
    catch { /* La validación de abajo también cubre claves incompletas. */ }
    if (role !== 'anon') throw new Error('VITE_SUPABASE_ANON_KEY requiere una clave pública anon o publishable.')
  }
  const proxy = { '/api': { target: `http://127.0.0.1:${env.BRISA_PORT || 8765}`, ws: true } }
  return {
    base: mode === 'cloud' ? '/smart-ac-ir/' : '/',
    build: { outDir: mode === 'cloud' ? 'dist-cloud' : 'dist' },
    define: Object.fromEntries(['VITE_DATA_SOURCE', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_WEATHER_LAT', 'VITE_WEATHER_LON']
      .map(key => [`import.meta.env.${key}`, JSON.stringify(
        key === 'VITE_DATA_SOURCE' && cloudBuild ? 'supabase' : clientEnv[key] ?? (key === 'VITE_DATA_SOURCE' ? 'local' : ''),
      )])),
    plugins: [react(), tailwindcss(), offlineApp()],
    server: { proxy },
    preview: { proxy },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
