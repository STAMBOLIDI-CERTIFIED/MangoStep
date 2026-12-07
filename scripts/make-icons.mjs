import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

const crc32 = (buffer) => {
  let crc = 0xffffffff
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

const chunk = (type, data) => {
  const typeBuffer = Buffer.from(type, 'ascii')
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0)
  return Buffer.concat([length, typeBuffer, data, crc])
}

const encodePng = (width, height, rgba) => {
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const clamp01 = (v) => Math.max(0, Math.min(1, v))
const mix = (a, b, t) => a + (b - a) * t
const hex = (value) => {
  const n = parseInt(value.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const roundedRectSdf = (px, py, cx, cy, halfW, halfH, radius) => {
  const qx = Math.abs(px - cx) - (halfW - radius)
  const qy = Math.abs(py - cy) - (halfH - radius)
  const ax = Math.max(qx, 0)
  const ay = Math.max(qy, 0)
  return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - radius
}

const segmentDistance = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax
  const dy = by - ay
  const lengthSq = dx * dx + dy * dy
  const t = lengthSq === 0 ? 0 : clamp01(((px - ax) * dx + (py - ay) * dy) / lengthSq)
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

const render = (size, sample) => {
  const samples = size <= 32 ? 8 : 4
  const buffer = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const px = (x + (sx + 0.5) / samples) / size
          const py = (y + (sy + 0.5) / samples) / size
          const color = sample(px, py)
          if (!color) continue
          r += color[0]
          g += color[1]
          b += color[2]
          a += color[3]
        }
      }
      const total = samples * samples
      const index = (y * size + x) * 4
      buffer[index] = Math.round(r / total)
      buffer[index + 1] = Math.round(g / total)
      buffer[index + 2] = Math.round(b / total)
      buffer[index + 3] = Math.round(a / total)
    }
  }
  return encodePng(size, size, buffer)
}

const appIconSample = (px, py) => {
  const bg = roundedRectSdf(px, py, 0.5, 0.5, 0.46, 0.46, 0.22)
  if (bg > 0) return null
  const top = hex('#1A2029')
  const bottom = hex('#0C0F14')
  const t = clamp01(py)
  let color = [
    Math.round(mix(top[0], bottom[0], t)),
    Math.round(mix(top[1], bottom[1], t)),
    Math.round(mix(top[2], bottom[2], t)),
    255,
  ]
  if (bg > -0.012) {
    return [255, 255, 255, 18]
  }
  const accent = hex('#5B7CFF')
  const ring = Math.abs(Math.hypot(px - 0.5, py - 0.5) - 0.295)
  if (ring < 0.024) return [...accent, 255]
  const hand1 = segmentDistance(px, py, 0.5, 0.5, 0.5, 0.28)
  const hand2 = segmentDistance(px, py, 0.5, 0.5, 0.665, 0.545)
  if (hand1 < 0.018 || hand2 < 0.018) return [231, 234, 238, 255]
  if (Math.hypot(px - 0.5, py - 0.5) < 0.035) return [...accent, 255]
  return color
}

const traySample = (px, py) => {
  const ring = Math.abs(Math.hypot(px - 0.5, py - 0.5) - 0.34)
  if (ring < 0.075) return [0, 0, 0, 255]
  const hand1 = segmentDistance(px, py, 0.5, 0.5, 0.5, 0.25)
  const hand2 = segmentDistance(px, py, 0.5, 0.5, 0.68, 0.55)
  if (hand1 < 0.075 || hand2 < 0.075) return [0, 0, 0, 255]
  if (Math.hypot(px - 0.5, py - 0.5) < 0.09) return [0, 0, 0, 255]
  return null
}

const write = (relative, buffer) => {
  const full = path.join(root, relative)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, buffer)
  console.log(`[icons] ${relative} (${buffer.length} bytes)`)
}

write('build/icon.png', render(512, appIconSample))
write('resources/icons/trayTemplate.png', render(16, traySample))
write('resources/icons/trayTemplate@2x.png', render(32, traySample))
