import ts from 'typescript'
import { join } from 'node:path'

// Emit ESM declarations beside the bundle. Each relative type import resolves
// to a sibling .d.mts even under NodeNext outside a package.
const dir = import.meta.dir
const program = ts.createProgram([join(dir, 'src/index.ts')], {
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  declaration: true,
  emitDeclarationOnly: true,
  strict: true,
  skipLibCheck: true,
  types: ['bun'],
  outDir: join(dir, 'dist'),
})
const diagnostics = ts.getPreEmitDiagnostics(program)
if (diagnostics.length)
  throw Error(
    diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n')).join('\n'),
  )
const writes: Promise<number>[] = []
const result = program.emit(undefined, (file, text) => {
  const name = file.endsWith('index.d.ts')
    ? 'yamasset.d.mts'
    : file.split(/[\\/]/).pop()!.replace('.d.ts', '.d.mts')
  if (name === 'envelope.d.mts' || name === 'rig-format.d.mts') return
  writes.push(
    Bun.write(join(dir, 'dist', name), text.replace(/(['"])(\.\/[a-z-]+)\1/g, '$1$2.mjs$1')),
  )
})
if (result.emitSkipped) throw Error('Declaration emit failed')
await Promise.all(writes)
