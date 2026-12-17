import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'

const [host, port, certificate, privateKey] = process.argv.slice(2)
const root = fileURLToPath(new URL('../', import.meta.url))
const server = await preview({
  root,
  preview: {
    host,
    port: Number(port),
    strictPort: true,
    https: { cert: readFileSync(certificate), key: readFileSync(privateKey) },
  },
})
server.printUrls()
