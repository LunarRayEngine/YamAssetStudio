import { createServer } from 'vite'

// Own the desktop lifetime outside Vite's reloadable configuration.
const server = await createServer()
try {
  await server.listen()
  server.printUrls()
  const host = server.resolvedUrls?.local[0]
  if (!host) throw new Error('No loopback URL for the desktop window')
  await Bun.$`bun src/bun/index.ts --vitehost=${host}`
} finally {
  await server.close()
}
