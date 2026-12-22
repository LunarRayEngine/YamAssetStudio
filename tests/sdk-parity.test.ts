import { test, expect } from 'bun:test'
import { parseModel as studio } from '../src/shared/formats/read'
import { serialize } from '../src/shared/formats/write'
import { generate } from '../src/client/features/presets'
import { parseModel as sdk } from '../SDK/TypeScript/src'
test('SDK matches studio on shared fixture, engine extensions and exported presets', async () => {
  for (const path of ['../SDK/TypeScript/tests/fixtures/arm.yml', 'engine.yaml']) {
    const text = await Bun.file(import.meta.dir + '/' + path).text()
    expect(sdk(text)).toEqual(studio(text))
  }
  for (const id of ['gate', 'pagoda']) {
    const text = serialize(generate(id))
    expect(serialize(sdk(text))).toBe(text)
  }
})
