import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { EditorSettings } from '../shared/contracts/files'

function settingsPath(): string {
  const home = os.homedir()
  if (process.platform === 'win32') {
    const base = process.env.APPDATA || path.join(home, 'AppData', 'Roaming')
    return path.join(base, 'YamAssetStudio', 'settings.json')
  }
  if (process.platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', 'YamAssetStudio', 'settings.json')
  }
  const base = process.env.XDG_CONFIG_HOME || path.join(home, '.config')
  return path.join(base, 'YamAssetStudio', 'settings.json')
}

export function sanitizeSettings(raw: unknown): EditorSettings {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const obj = raw as Record<string, unknown>
  const out: EditorSettings = {}
  if (typeof obj.palettePath === 'string' && obj.palettePath.trim()) {
    out.palettePath = obj.palettePath.trim()
  }
  if (obj.materialVariant === 'inactive' || obj.materialVariant === 'active') {
    out.materialVariant = obj.materialVariant
  }
  return out
}

export const settingsMethods = {
  async loadSettings(): Promise<EditorSettings> {
    try {
      const text = await readFile(settingsPath(), 'utf8')
      return sanitizeSettings(JSON.parse(text))
    } catch {
      return {}
    }
  },
  async saveSettings(payload: EditorSettings): Promise<boolean> {
    const validated = sanitizeSettings(payload)
    const file = settingsPath()
    await mkdir(path.dirname(file), { recursive: true })
    const temp = file + '.' + crypto.randomUUID() + '.tmp'
    try {
      await writeFile(temp, JSON.stringify(validated, null, 2), { flag: 'wx' })
      await rename(temp, file)
      return true
    } catch (e) {
      await unlink(temp).catch(() => {})
      throw e
    }
  },
}
