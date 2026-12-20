import { isNode, isMap, isScalar, parseDocument, type Node } from 'yaml'
export interface Field {
  node: Node
  key: string
  start: number
  value: number
  end: number
  stop: number
  children: Field[]
}
export interface Tree {
  text: string
  fields: Field[]
  doc: ReturnType<typeof parseDocument>
}
const owned = ['gridsize', 'brushes', 'Layers', 'CornerGeometry', 'groups', 'animations']
function known(path: string[], key: string) {
  if (!path.length) return owned.includes(key)
  switch (path[0]) {
    case 'Layers':
      return (
        path.length === 1 || (path.length === 2 && ['name', 'gridsize', 'content'].includes(key))
      )
    case 'brushes':
      return path.length === 1 && /^\d+$/.test(key)
    case 'CornerGeometry':
      return (
        path.length === 1 ||
        (path.length === 2 && /^\d+,\d+$/.test(key)) ||
        (path.length === 3 && key === 'corners')
      )
    default:
      return false
  }
}
export function tree(text: string): Tree {
  const doc = parseDocument(text, { schema: 'failsafe', uniqueKeys: true })
  if (doc.errors.length) throw doc.errors[0]
  if (!isMap(doc.contents) || doc.contents.flow) throw Error('Expected a block mapping')
  function fields(node: Node, path: string[]): Field[] {
    if (!isMap(node)) return []
    const result: Field[] = [],
      seen = new Set<string>()
    for (const { key, value } of node.items) {
      if (!isScalar(key) || !key.range) continue
      let name = String(key.value)
      if (!path.length) name = owned.find((k) => k.toLowerCase() === name.toLowerCase()) ?? name
      if (!known(path, name)) continue
      if (!isNode(value) || !value.range) throw Error('Missing ' + name)
      if (path[0] === 'brushes') name = String(Number(name))
      if (path[0] === 'CornerGeometry' && path.length === 2)
        name = name.split(',').map(Number).join(',')
      if (seen.has(name)) throw Error('Duplicate field ' + name)
      seen.add(name)
      const [start, end, stop] = value.range
      result.push({
        node: value,
        key: name,
        start: key.range[0],
        value: start,
        end,
        stop,
        children: fields(value, [...path, name]),
      })
    }
    return result
  }
  return { doc, text, fields: fields(doc.contents, []) }
}
