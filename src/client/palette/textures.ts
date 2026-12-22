import {
  type MaterialFace,
  type MaterialOpacity,
  type MaterialPalette,
  type MaterialVariantName,
  type PaletteMaterial,
  resolveMaterialImage,
} from './format'

export type DecodedImage = ImageBitmap | HTMLImageElement

export function shadeFactor(roughness: number, light: number): number {
  const gloss = 1 - Math.max(0, Math.min(1, roughness))
  if (light === 0) return 1.04 + 0.14 * gloss
  if (light === 1) return 0.9 - 0.04 * gloss
  return 0.78 - 0.08 * gloss
}

export function applyOpacityAlpha(alpha: number, opacity: MaterialOpacity): number {
  if (opacity === 'opaque') return 255
  if (opacity === 'cutout') return alpha >= 128 ? 255 : 0
  return alpha
}

export function computeAffineMatrix(
  src: readonly [number, number][],
  dst: readonly { x: number; y: number }[],
): [number, number, number, number, number, number] | null {
  const [s0, s1, s2] = src
  const [d0, d1, d2] = dst
  const x0 = s0[0],
    y0 = s0[1]
  const x1 = s1[0],
    y1 = s1[1]
  const x2 = s2[0],
    y2 = s2[1]
  const det = x0 * (y1 - y2) - y0 * (x1 - x2) + (x1 * y2 - x2 * y1)
  if (!Number.isFinite(det) || Math.abs(det) < 1e-8) return null

  const inv = 1 / det
  const a = (d0.x * (y1 - y2) - y0 * (d1.x - d2.x) + (d1.x * y2 - d2.x * y1)) * inv
  const c = (x0 * (d1.x - d2.x) - d0.x * (x1 - x2) + (x1 * d2.x - x2 * d1.x)) * inv
  const e = (x0 * (y1 * d2.x - y2 * d1.x) - y0 * (x1 * d2.x - x2 * d1.x) + d0.x * (x1 * y2 - x2 * y1)) * inv

  const b = (d0.y * (y1 - y2) - y0 * (d1.y - d2.y) + (d1.y * y2 - d2.y * y1)) * inv
  const d = (x0 * (d1.y - d2.y) - d0.y * (x1 - x2) + (x1 * d2.y - x2 * d1.y)) * inv
  const f = (x0 * (y1 * d2.y - y2 * d1.y) - y0 * (x1 * d2.y - x2 * d1.y) + d0.y * (x1 * y2 - x2 * y1)) * inv

  if (![a, b, c, d, e, f].every(Number.isFinite)) return null
  return [a, b, c, d, e, f]
}

function collectUniqueUrls(palette: MaterialPalette): Set<string> {
  const urls = new Set<string>()
  for (const mat of palette.materials.values()) {
    for (const variant of [mat.inactive, mat.active]) {
      urls.add(variant.image)
      if (variant.faces.top) urls.add(variant.faces.top)
      if (variant.faces.sides) urls.add(variant.faces.sides)
      if (variant.faces.bottom) urls.add(variant.faces.bottom)
    }
  }
  return urls
}

function isImageBitmap(img: DecodedImage): img is ImageBitmap {
  return typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap
}

async function decodeDataUrl(url: string): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function' && typeof fetch === 'function') {
    const res = await fetch(url)
    const blob = await res.blob()
    return createImageBitmap(blob)
  }
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(Error('Failed to decode palette texture'))
    img.src = url
  })
}

export class PaletteTextureCache {
  private palette: MaterialPalette | null = null
  private generation = 0
  private images = new Map<string, DecodedImage>()
  private shaded = new Map<string, HTMLCanvasElement>()

  constructor(private onUpdate: () => void) {}

  get loadedCount(): number {
    return this.images.size
  }

  get shadedCount(): number {
    return this.shaded.size
  }

  setPalette(palette: MaterialPalette | null): void {
    if (palette === this.palette) return
    this.dispose()
    if (!palette) return
    this.palette = palette
    const gen = this.generation
    const urls = [...collectUniqueUrls(palette)]
    if (!urls.length) return

    let remaining = urls.length
    let anyLoaded = false
    const finishOne = (loaded: boolean) => {
      if (loaded) anyLoaded = true
      remaining--
      if (gen === this.generation && remaining === 0 && anyLoaded) this.onUpdate()
    }

    for (const url of urls) {
      void decodeDataUrl(url).then(
        (img) => {
          if (gen !== this.generation) {
            if (isImageBitmap(img)) img.close()
            return
          }
          this.images.set(url, img)
          finishOne(true)
        },
        () => {
          finishOne(false)
        },
      )
    }
  }

  getTexture(
    mat: PaletteMaterial,
    variant: MaterialVariantName,
    face: MaterialFace,
    light: number,
  ): HTMLCanvasElement | null {
    const url = resolveMaterialImage(mat, variant, face)
    const base = this.images.get(url)
    if (!base) return null

    const roughKey = Math.round(mat.roughness * 100)
    const key = `${url}|${mat.opacity}|${roughKey}|${light}`
    const existing = this.shaded.get(key)
    if (existing) return existing

    const width = base.width
    const height = base.height
    if (!width || !height) return null

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    ctx.drawImage(base, 0, 0)
    const imgData = ctx.getImageData(0, 0, width, height)
    const data = imgData.data
    const factor = shadeFactor(mat.roughness, light)
    const opacity = mat.opacity

    for (let i = 0; i < data.length; i += 4) {
      data[i] = Math.min(255, Math.round(data[i] * factor))
      data[i + 1] = Math.min(255, Math.round(data[i + 1] * factor))
      data[i + 2] = Math.min(255, Math.round(data[i + 2] * factor))
      data[i + 3] = applyOpacityAlpha(data[i + 3], opacity)
    }
    ctx.putImageData(imgData, 0, 0)
    this.shaded.set(key, canvas)
    return canvas
  }

  dispose(): void {
    this.generation++
    for (const img of this.images.values()) {
      if (isImageBitmap(img)) img.close()
    }
    this.images.clear()
    for (const canvas of this.shaded.values()) {
      canvas.width = 0
      canvas.height = 0
    }
    this.shaded.clear()
    this.palette = null
  }
}
