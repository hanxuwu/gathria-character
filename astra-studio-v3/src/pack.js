import { zipSync, strToU8 } from 'fflate'

const clips = { idle: 48, walk: 18, run: 18, jump: 28 }
const fps = 24, frameWidth = 512, frameHeight = 768, columns = 7, rows = 4
const perPage = columns * rows
const zipOptions = () => ({ level: 0, mtime: new Date(2000, 0, 1) })
const json = value => strToU8(JSON.stringify(value, null, 2))

async function renderPage(sheet, cells, draw, progress) {
  const canvas = document.createElement('canvas')
  canvas.width = sheet.width
  canvas.height = sheet.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  try {
    for (const { rect, action, phase } of cells) {
      ctx.save()
      ctx.translate(rect.x, rect.y)
      ctx.beginPath()
      ctx.rect(0, 0, frameWidth, frameHeight)
      ctx.clip()
      ctx.beginPath()
      draw(ctx, action, phase)
      ctx.restore()
      progress(rect.id + 1)
      if ((rect.id + 1) % columns === 0) await new Promise(resolve => setTimeout(resolve, 0))
    }
    const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!png) throw new Error('PNG 导出失败')
    return new Uint8Array(await png.arrayBuffer())
  } finally {
    canvas.width = canvas.height = 0
  }
}

export async function makePack({ draw, name, id, progress = () => {} }) {
  if (!globalThis.crypto?.subtle) throw new Error('请在本地文件、localhost 或 HTTPS 中导出角色包')
  progress(0)
  const cells = [], animations = {}
  for (const [action, count] of Object.entries(clips)) {
    const frames = []
    for (let i = 0; i < count; i++) {
      const index = cells.length
      const rect = {
        id: index, page: Math.floor(index / perPage),
        x: index % columns * frameWidth, y: Math.floor(index % perPage / columns) * frameHeight,
        width: frameWidth, height: frameHeight
      }
      cells.push({ rect, action, phase: i / count })
      frames.push(index)
    }
    animations[action] = { frames, fps, loop: action !== 'jump' }
  }
  const pages = Array.from({ length: Math.ceil(cells.length / perPage) }, (_, page) => ({
    file: page ? `spritesheet-${page}.png` : 'spritesheet.png',
    width: frameWidth * columns, height: frameHeight * rows, frameWidth, frameHeight, columns, rows
  }))
  const manifest = {
    format: 'gathria-character-pack', schemaVersion: 3, name, generator: 'Astra Studio',
    spritesheet: pages[0], additionalSheets: pages.slice(1),
    frames: cells.map(c => c.rect), animations,
    anchor: { x: 256, y: 710, units: 'pixels', origin: 'top-left' },
    facing: { native: 'right', right: 'none', left: 'mirror-x' },
    scale: { pixelArt: false, integerOnly: false, recommended: 0.5 },
    capabilities: { renderMode: 'baked', editableAppearance: false },
    configuration: 'character.json'
  }

  // Snapshot the actual generated source. Its exact entries survive in the final ZIP.
  const files = { 'manifest.json': json(manifest) }
  for (const [page, sheet] of pages.entries()) {
    files[sheet.file] = await renderPage(sheet, cells.filter(c => c.rect.page === page), draw,
      completed => progress(0.94 * completed / cells.length))
  }
  const source = zipSync(files, zipOptions())
  if (source.length > 64 * 1024 * 1024) throw new Error('角色包超出 64 MiB 限制')
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', source))
  const sha256 = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('')
  const provenance = [
    'Astra Studio generated this original character from a procedural rig and canvas artwork.',
    'The source is an in-memory snapshot of the rendered poses. It contains manifest.json followed by all PNG pages in page order.',
    'To reproduce its SHA-256, ZIP those unchanged files using fflate zipSync with level 0 and mtime new Date(2000, 0, 1).',
    'Source SHA-256 ' + sha256
  ].join('\n')
  files['character.json'] = json({
    format: 'gathria-baked-character', schemaVersion: 1, name, characterId: id,
    source: { kind: 'unified-archive', name: 'astra-poses.zip', sha256 },
    provenance,
    derivation: {
      method: 'Sequential native pose samples at 24 fps in idle, walk, run and jump order.',
      frames: cells.map(({ rect }) => ({
        frameId: rect.id, sourceFrame: rect.id, timeSeconds: rect.id / fps
      }))
    }
  })
  files['PROVENANCE.txt'] = strToU8(provenance)
  files['INTEGRATION.md'] = strToU8(
    '# Astra Studio · CharacterPack V3\n\nLoad manifest.json and all four PNG pages in order. Use each frame’s page index and native 512×768 rectangle. Place (256, 710) at the character origin. Mirror horizontally around this anchor for left-facing poses. Use smooth scaling.\n\nFollow animation frame order at 24 fps. Loop idle, walk and run. Play jump once and hold its last frame until switching actions. Jump height is already present in the artwork. The ZIP contains baked poses for playback.\n'
  )
  const archive = zipSync(files, zipOptions())
  if (archive.length > 64 * 1024 * 1024) throw new Error('角色包超出 64 MiB 限制')
  progress(1)
  return new Blob([archive], { type: 'application/zip' })
}
