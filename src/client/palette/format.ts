import { parse } from 'yaml'

export type MaterialOpacity = 'opaque' | 'cutout' | 'translucent'
export type MaterialFace = 'top' | 'sides' | 'bottom'
export type MaterialVariantName = 'inactive' | 'active'

export interface MaterialVariant {
  image: string
  faces: Partial<Record<MaterialFace, string>>
}

export interface PaletteMaterial {
  id: string
  name: string
  roughness: number
  opacity: MaterialOpacity
  hasActiveVariant: boolean
  inactive: MaterialVariant
  active: MaterialVariant
}

export interface MaterialPalette {
  version: 1
  sourcePath?: string
  label: string
  materials: Map<string, PaletteMaterial>
}

const VALID_OPACITIES = new Set<MaterialOpacity>(['opaque', 'cutout', 'translucent'])
const FACE_KEYS: readonly MaterialFace[] = ['top', 'sides', 'bottom']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validateDataUrl(value: unknown, context: string): string {
  if (typeof value !== 'string') throw Error(`Invalid image for ${context}: expected string`)
  const trimmed = value.trim()
  if (!trimmed.startsWith('data:image/'))
    throw Error(`Invalid image for ${context}: expected data:image/ URL`)
  const comma = trimmed.indexOf(',')
  if (comma === -1 || comma === trimmed.length - 1)
    throw Error(`Invalid image for ${context}: missing data payload`)
  return trimmed
}

function parseVariant(raw: unknown, context: string): MaterialVariant | undefined {
  if (raw === undefined || raw === null) return undefined
  if (!isRecord(raw)) throw Error(`Invalid variant for ${context}`)
  const faces: Partial<Record<MaterialFace, string>> = {}
  if (raw.faces !== undefined && raw.faces !== null) {
    if (!isRecord(raw.faces)) throw Error(`Invalid faces map for ${context}`)
    for (const face of FACE_KEYS) {
      const entry = raw.faces[face]
      if (entry !== undefined && entry !== null)
        faces[face] = validateDataUrl(entry, `${context}.faces.${face}`)
    }
  }
  let image: string | undefined
  if (raw.image !== undefined && raw.image !== null)
    image = validateDataUrl(raw.image, `${context}.image`)
  else image = faces.sides ?? faces.top ?? faces.bottom
  if (!image) throw Error(`Missing image for ${context}`)
  return { image, faces }
}

function basename(sourcePath?: string): string {
  if (!sourcePath) return 'Imported palette'
  const parts = sourcePath.split(/[\\/]/).filter(Boolean)
  return parts.at(-1) ?? 'Imported palette'
}

export function parsePalette(text: string, sourcePath?: string): MaterialPalette {
  let doc: unknown
  try {
    doc = parse(text)
  } catch (err) {
    throw Error(
      'Failed to parse palette YAML: ' + (err instanceof Error ? err.message : String(err)),
    )
  }
  if (!isRecord(doc)) throw Error('Palette YAML must be a mapping')
  if (Number(doc.version) !== 1) throw Error('Unsupported palette version: expected 1')
  if (!isRecord(doc.materials)) throw Error('Palette YAML must contain a materials mapping')

  const materials = new Map<string, PaletteMaterial>()
  for (const [rawId, entry] of Object.entries(doc.materials)) {
    const id = rawId.trim()
    if (!id) throw Error('Palette material ID cannot be empty')
    if (!isRecord(entry)) throw Error(`Material "${id}" must be a mapping`)

    const name =
      typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : id

    let roughness = 0.9
    if (typeof entry.roughness === 'number' && Number.isFinite(entry.roughness)) {
      roughness = Math.max(0, Math.min(1, entry.roughness))
    }

    let opacity: MaterialOpacity = 'opaque'
    if (typeof entry.opacity === 'string') {
      const lower = entry.opacity.trim().toLowerCase()
      if (VALID_OPACITIES.has(lower as MaterialOpacity)) opacity = lower as MaterialOpacity
    }

    const hasActiveVariant = Boolean(entry.hasActiveVariant)
    const parsedInactive = parseVariant(entry.inactive, `${id}.inactive`)
    const parsedActive = parseVariant(entry.active, `${id}.active`)
    const inactive = parsedInactive ?? parsedActive
    const active = parsedActive ?? parsedInactive
    if (!inactive || !active) throw Error(`Material "${id}" must define an inactive or active variant`)

    materials.set(id, {
      id,
      name,
      roughness,
      opacity,
      hasActiveVariant,
      inactive,
      active,
    })
  }

  return {
    version: 1,
    ...(sourcePath ? { sourcePath } : {}),
    label: basename(sourcePath),
    materials,
  }
}

export function faceKindForIndex(f: number): MaterialFace {
  if (f === 3) return 'top'
  if (f === 2) return 'bottom'
  return 'sides'
}

export function resolveMaterialImage(
  mat: PaletteMaterial,
  variant: MaterialVariantName,
  face: MaterialFace,
): string {
  const chosen = variant === 'active' ? mat.active : mat.inactive
  return chosen.faces[face] ?? chosen.image
}

export function resolveBrushMaterial(
  palette: MaterialPalette | null | undefined,
  brushSpec: string | undefined,
): PaletteMaterial | undefined {
  if (!palette || !brushSpec) return undefined
  return palette.materials.get(brushSpec.trim())
}
