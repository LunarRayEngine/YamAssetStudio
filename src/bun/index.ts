import { create, events, registerMethodMap } from 'buntralino'
import { methods } from './files'
registerMethodMap(methods)
events.on('close', (name: string) => {
  if (name === 'main') process.exit()
})
const host = process.argv.find((arg) => arg.startsWith('--vitehost='))?.split('=')[1]
await create(host ?? '/', { name: 'main', injectGlobals: true })
