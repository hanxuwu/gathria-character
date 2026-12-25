import { GIFEncoder, quantize } from 'gifenc'

const width = 384, height = 576
const matte = [251, 249, 244]
const pause = () => new Promise(resolve => setTimeout(resolve, 0))

// Share a single color lookup across the entire animation. A given RGB value
// always maps to the same entry regardless of which pose first uses it.
function mapper(palette) {
  const cache = new Int16Array(64 ** 3).fill(-1)
  const indices = new Uint8Array(width * height)
  return pixels => {
    for (let i = 0, j = 0; i < pixels.length; i += 4, j++) {
      const r = pixels[i] >> 2, g = pixels[i + 1] >> 2, b = pixels[i + 2] >> 2
      const key = (r << 12) | (g << 6) | b
      if (cache[key] < 0) {
        let best = Infinity
        for (let k = 0; k < palette.length; k++) {
          const color = palette[k]
          const dr = 4 * r + 1.5 - color[0]
          const dg = 4 * g + 1.5 - color[1]
          const db = 4 * b + 1.5 - color[2]
          const error = dr * dr + dg * dg + db * db
          if (error < best) {
            best = error
            cache[key] = k
          }
        }
      }
      indices[j] = cache[key]
    }
    return indices
  }
}

export async function makeGif({ draw, count, fps = 24, progress = () => {} }) {
  if (!Number.isInteger(count) || count < 1 || !Number.isFinite(fps) || fps <= 0 || fps > 100) {
    throw new RangeError('Invalid GIF frame count or frame rate')
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const frames = []
  const samples = new Uint8Array(Math.ceil(width * height / 71) * count * 4)
  let used = 0
  progress(0)
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = 'rgb(' + matte.join(',') + ')'
    ctx.fillRect(0, 0, width, height)
    ctx.save()
    ctx.beginPath()
    ctx.scale(width / 512, height / 768)
    draw(ctx, i / count)
    ctx.restore()
    const pixels = ctx.getImageData(0, 0, width, height).data
    frames.push(pixels)
    // Stagger the sample grid and reserve the exact matte separately.
    for (let j = 4 * ((i * 19) % 71); j < pixels.length; j += 4 * 71) {
      if (pixels[j] === matte[0] && pixels[j + 1] === matte[1] && pixels[j + 2] === matte[2]) continue
      samples[used++] = pixels[j]
      samples[used++] = pixels[j + 1]
      samples[used++] = pixels[j + 2]
      samples[used++] = 255
    }
    progress(.5 * (i + 1) / count)
    if (i % 4 === 3) await pause()
  }
  const palette = [matte, ...(used ? quantize(samples.slice(0, used), 255) : [[0, 0, 0]])]
  const encode = mapper(palette)
  const gif = GIFEncoder()
  const ticks = n => Math.round(n * 100 / fps)
  for (let i = 0; i < count; i++) {
    gif.writeFrame(encode(frames[i]), width, height, {
      palette: i === 0 ? palette : undefined, repeat: 0, dispose: 1,
      delay: 10 * (ticks(i + 1) - ticks(i))
    })
    frames[i] = null
    progress(.5 + .5 * (i + 1) / count)
    if (i % 4 === 3) await pause()
  }
  gif.finish()
  return new Blob([gif.bytesView()], { type: 'image/gif' })
}
