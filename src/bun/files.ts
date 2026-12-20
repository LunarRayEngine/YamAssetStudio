import { readFile, writeFile, rename, unlink } from 'node:fs/promises'
import type { FileRequest, WriteRequest } from '../shared/contracts/files'
function validate(path: string) {
  if (typeof path !== 'string' || !/\.(yaml|yml)$/i.test(path))
    throw Error('Choose a .yaml or .yml file')
}
export const methods = {
  async read({ path }: FileRequest) {
    validate(path)
    return readFile(path, 'utf8')
  },
  async write({ path, text }: WriteRequest) {
    validate(path)
    const temp = path + '.' + crypto.randomUUID() + '.tmp'
    try {
      await writeFile(temp, text, { flag: 'wx' })
      await rename(temp, path)
      return true
    } catch (e) {
      await unlink(temp).catch(() => {})
      throw e
    }
  },
}
