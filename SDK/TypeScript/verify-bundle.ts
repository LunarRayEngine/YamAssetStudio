import { mkdtemp, copyFile, rm, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ts from 'typescript'
import * as source from './src'
const cwd = await mkdtemp(join(tmpdir(), 'yamasset-'))
try {
  const dist = join(import.meta.dir, 'dist')
  await copyFile(join(dist, 'yamasset.mjs'), join(cwd, 'yamasset.mjs'))
  const api = Object.keys(source).sort()
  const consumer = `import * as sdk from './yamasset.mjs'
import type {VoxelMeshData} from './yamasset.mjs'
class Mesh extends sdk.VoxelAsset<number>{
 protected createMesh(data:VoxelMeshData){return sdk.worldCorners(data,0,0,0)[7][1]}
}
const asset:Mesh=await Mesh.load('arm.yml')
const height:number=asset.toMesh()
if(height!==1||asset.toMeshes().size!==2||asset.toUngroupedMesh()!==1||asset.getPose('turn',1).size!==2)throw Error('Invalid bundled model')
if(JSON.stringify(Object.keys(sdk).sort())!==JSON.stringify(${JSON.stringify(api)}))throw Error('Export mismatch')
`
  await copyFile(join(import.meta.dir, 'tests/fixtures/arm.yml'), join(cwd, 'arm.yml'))
  const entry = join(cwd, 'consumer.mts')
  await Bun.write(entry, consumer)
  const result = Bun.spawnSync([process.execPath, '--no-install', 'consumer.mts'], {
    cwd,
    stdout: 'inherit',
    stderr: 'inherit',
  })
  if (result.exitCode !== 0) throw Error('Bundle runtime failed')
  for (const f of await readdir(dist))
    if (f.endsWith('.d.mts')) await copyFile(join(dist, f), join(cwd, f))
  const program = ts.createProgram([entry], {
    strict: true,
    noEmit: true,
    types: [],
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
  })
  const errors = ts.getPreEmitDiagnostics(program)
  if (errors.length)
    throw Error(
      ts.formatDiagnostics(errors, {
        getCanonicalFileName: (f) => f,
        getCurrentDirectory: () => cwd,
        getNewLine: () => '\n',
      }),
    )
  console.log('Standalone runtime, exports and NodeNext declaration checks passed')
} finally {
  await rm(cwd, { recursive: true, force: true })
}
