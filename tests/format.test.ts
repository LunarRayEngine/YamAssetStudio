import { expect, test } from 'bun:test'
import { generate } from '../src/client/features/presets'
import { parseModel } from '../src/shared/formats/read'
import { serialize } from '../src/shared/formats/write'
import { openDocument, saveDocument } from '../src/shared/formats/document'
import { restructure } from '../src/shared/domain/layers'
const fixture = await Bun.file(import.meta.dir + '/engine.yaml').text()
const hashes = await Bun.file(import.meta.dir + '/presets.sha256').text()
for (const line of hashes.trim().split(/\r?\n/)) {
  const [key, digest] = line.split(' ')
  test(key + ' matches reference bytes and round trips', () => {
    const text = serialize(generate(key))
    expect(new Bun.CryptoHasher('sha256').update(text).digest('hex')).toBe(digest)
    expect(serialize(parseModel(text))).toBe(text)
  })
}
test('source preservation, edits, copy, removal and repeated save', () => {
  for (const text of [
    fixture,
    fixture.replaceAll('\r\n', '\n'),
    fixture.replace('content: |', 'content: |- # cells'),
  ]) {
    const { asset, source } = openDocument(text)
    expect(saveDocument(asset, source)).toBe(text)
    asset.layers[0].rows[1][1] = 5
    const edited = saveDocument(asset, source)
    expect(edited).toBe(text.replace('03:00:00:03', '03:05:00:03'))
    const copied = restructure(asset, 0, 'copy').asset
    const output = saveDocument(copied, source)
    expect(output.split('CollisionEnabled')).toHaveLength(3)
    const reopened = openDocument(output)
    expect(saveDocument(restructure(reopened.asset, 1, 'delete').asset, reopened.source)).toBe(
      edited,
    )
  }
})
test('legacy cells and invalid grids', () => {
  const legacy = 'Layers:\n  a:\n    content: |\n      #_19\n'
  expect(() => parseModel(legacy)).toThrow()
  expect(parseModel(legacy.replace('9', '8')).layers[0].rows).toEqual([[3, 0, 1, 8]])
  for (const bad of [
    fixture.replace('[4, 4]', '[4, 2]'),
    fixture.replace('03:03', '10:03'),
    fixture + '\nLayers: {}',
    'Layers: []',
    fixture.replace('03:03', '03:a'),
  ])
    expect(() => parseModel(bad)).toThrow()
})
test('extensions on deformed cells and copied geometry survive independent edits', () => {
  const input = serialize(generate('pagoda')).replace(
    '      corners:',
    '      Physics: {hardness: 3} # untouched\n      corners:',
  )
  const { asset, source } = openDocument(input)
  asset.brushes.set(9, 'gold')
  const output = saveDocument(asset, source)
  expect(output).toContain('      Physics: {hardness: 3} # untouched')
  const split = restructure(asset, 0, 'copy').asset
  const copy = saveDocument(split, source)
  expect(copy.match(/Physics:/g)).toHaveLength(2)
})
test('reusing a deleted ID never revives its extensions', () => {
  const { asset, source } = openDocument(fixture.replace('foundation', 'layer_0'))
  const added = restructure(asset, 0, 'add').asset
  const removed = restructure(added, 0, 'delete').asset
  const recreated = restructure(removed, 0, 'add').asset
  const output = saveDocument(recreated, source)
  expect(output).not.toContain('CollisionEnabled')
  expect(output).toContain('OnSpawn')
})
test('unknown fields before and between known fields, comments, CRLF and no final newline', () => {
  const input = fixture
    .trimEnd()
    .replace('    name:', '    Script: |-\n      print("hello")\n    name:')
    .replace('    gridsize:', '    Enabled: false\n    gridsize:')
    .replace(/\r?\n/g, '\r\n')
  const { asset, source } = openDocument(input)
  asset.layers[0].rows[0][0] = 4
  expect(saveDocument(asset, source)).toBe(input.replace('03:03', '04:03'))
})

test('brush map metadata, implicit defaults, large IDs and single-column grids', () => {
  const text =
    'brushes:\n  MaterialInfo: {author: engine}\n  108: "copper+iron" # keep\nLayers:\n  body:\n    gridsize: [1, 1]\n    content: |\n      108\n'
  const { asset, source } = openDocument(text)
  expect(asset.layers[0].rows).toEqual([[108]])
  asset.brushes.set(108, 'marble')
  expect(saveDocument(asset, source)).toBe(text.replace('copper+iron', 'marble'))
})
test('rejects malformed geometry and invalid material references', () => {
  const text = serialize(generate('pagoda'))
  for (const bad of [
    text.replace('        - [0, 0, 0]', '        - [2, 0, 0]'),
    text.replace('3: "stone"', '3: "lava"'),
    text.replace('    content: |', '    content: bad'),
    text.replace('  0: null', '  0: sand'),
    text.replace('  0: null', '  1: duplicate'),
  ])
    expect(() => parseModel(bad)).toThrow()
})

test('editing a single legacy character adds the size needed to disambiguate padded IDs', () => {
  const { asset, source } = openDocument('Layers:\n  foundation:\n    content: |\n      #\n')
  asset.layers[0].rows[0][0] = 1
  expect(parseModel(saveDocument(asset, source)).layers[0].rows).toEqual([[1]])
})
