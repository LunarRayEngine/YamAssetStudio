import { isMap, isScalar, isNode } from 'yaml'
import { tree, type Field } from './envelope'
import { parseModel } from './read'
import { serialize } from './write'
import type { Asset } from '../domain/model'

export interface SourceDocument {
  text: string
  baseline: string
}
export function openDocument(text: string) {
  const asset = parseModel(text)
  return { asset, source: { text, baseline: serialize(asset) } }
}
const find = (fields: Field[], key: string) => fields.find((f) => f.key === key)
export function saveDocument(asset: Asset, source?: SourceDocument) {
  const canonical = serialize(asset)
  if (!source) return canonical
  if (source.baseline === canonical && asset.layers.every((l) => l.sourceId === l.id))
    return source.text
  const original = tree(source.text),
    before = tree(source.baseline),
    after = tree(canonical)
  const raw = original.text,
    eol = raw.match(/\r?\n/)?.[0] ?? '\n'
  const fresh = (a: number, b: number) => canonical.slice(a, b).replaceAll('\n', eol)
  function merge(
    old: Field[],
    base: Field[],
    next: Field[],
    start: number,
    end: number,
    path: string[],
  ): string {
    let out = '',
      cursor = start
    const ordered = path.length === 1 && path[0] === 'Layers'
    const layers = ordered || (path.length === 1 && path[0] === 'CornerGeometry')
    const origin = (key: string) =>
      layers ? asset.layers.find((l) => l.id === key)?.sourceId : key
    const write = (n: Field) => {
      const id = origin(n.key),
        o = id === undefined ? undefined : find(old, id),
        b = id === undefined ? undefined : find(base, id)
      const indent = '  '.repeat(path.length)
      if (!o) {
        // A padded one-column ID would otherwise read back as several legacy cells.
        const single =
          path[0] === 'Layers' &&
          n.key === 'gridsize' &&
          canonical.slice(n.value, n.end).startsWith('[1,')
        if (
          !single &&
          !layers &&
          b &&
          before.text.slice(b.value, b.end) === canonical.slice(n.value, n.end)
        )
          return ''
        return indent + fresh(n.start, n.stop)
      }
      // Rig sections contain nested sequences and aliases. Keep unchanged sections verbatim.
      if (!path.length && ['groups', 'animations'].includes(n.key)) {
        if (b && before.text.slice(b.value, b.end) === canonical.slice(n.value, n.end))
          return raw.slice(o.start, o.stop)
        return fresh(n.start, n.stop)
      }
      const mapping = isMap(o.node) && !o.node.flow
      const childrenStart = mapping ? raw.lastIndexOf('\n', o.value - 1) + 1 : o.value
      const prefix = raw.slice(o.start - indent.length, childrenStart)
      if (
        o.key === n.key &&
        b &&
        path.length === 0 &&
        n.key === 'brushes' &&
        before.text.slice(b.value, b.end) === canonical.slice(n.value, n.end)
      )
        return raw.slice(o.start, o.stop)
      const head = o.key === n.key ? prefix : indent + n.key + prefix.slice(prefix.indexOf(':'))
      if (n.children.length && mapping)
        return (
          head +
          merge(o.children, b?.children ?? [], n.children, childrenStart, o.stop, [...path, n.key])
        )
      if (b && before.text.slice(b.value, b.end) === canonical.slice(n.value, n.end))
        return head + raw.slice(o.value, o.stop)
      let value = fresh(n.value, n.end)
      if (isMap(o.node) && o.node.flow) {
        if (!n.children.length) throw Error('Expected mapping')
        // Inline layer and brush maps expand to block style on edit. Retain
        // engine fields that aren't part of the editable model.
        let block = indent + fresh(n.start, n.stop)
        for (const { key, value: extra } of o.node.items) {
          if (!isScalar(key) || !key.range || !isNode(extra) || !extra.range)
            throw Error('Unsupported inline field')
          if (find(o.children, String(key.value))) continue
          block += indent + '  ' + raw.slice(key.range[0], extra.range[1]) + eol
        }
        return block
      }
      if (value.startsWith('|') && raw[o.value] === '|')
        value = value.replace(/^\|/, raw.slice(o.value, o.end).split(/\r?\n/)[0])
      return head + value + raw.slice(o.end, o.stop)
    }
    const append = (s: string) => {
      if (!s) return
      if (out && out !== '\uFEFF' && !out.endsWith('\n')) out += eol
      out += s
    }
    let i = 0
    for (const o of old) {
      const position = o.start - path.length * 2
      if (raw.slice(position, o.start) !== '  '.repeat(path.length))
        throw Error('Cannot safely edit nonstandard YAML indentation')
      out += raw.slice(cursor, position)
      cursor = o.stop
      if (ordered) {
        // Existing layers retain relative order. Emit inserted layers before the next retained anchor.
        const anchor = next.findIndex((n) => n.key === o.key && origin(n.key) === o.key)
        while (i <= anchor) append(write(next[i++]))
      } else {
        const n = find(next, o.key)
        if (n) append(write(n))
      }
    }
    for (const n of ordered ? next.slice(i) : next.filter((n) => !find(old, n.key)))
      append(write(n))
    return out + raw.slice(cursor, end)
  }
  const last = original.fields.at(-1)!
  const result =
    merge(original.fields, before.fields, after.fields, 0, last.stop, []) + raw.slice(last.stop)
  // Never replace a file with a merge that changes the authored model.
  if (serialize(parseModel(result)) !== canonical) throw Error('Cannot safely merge this document')
  return result
}
