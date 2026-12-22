import * as THREE from 'three'
import { bookColor } from '../../lib/cover'

/**
 * Tekstur buku 3D: sampul unggahan pengguna bila ada, selain itu
 * sampul bawaan yang digambar dari judul + warna khas buku.
 */

export function textureFromDataUrl(dataUrl: string): THREE.Texture {
  const texture = new THREE.TextureLoader().load(dataUrl)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function wrapTitle(
  context: CanvasRenderingContext2D,
  title: string,
  maxWidth: number,
): string[] {
  const words = title.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word
    if (context.measureText(candidate).width > maxWidth && line) {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)
  return lines.slice(0, 5)
}

/** Sampul bawaan depan/belakang dari judul dan warna khas buku. */
export function defaultCoverTexture(
  title: string,
  side: 'front' | 'back',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 768
  const context = canvas.getContext('2d')!
  const color = bookColor(title)
  context.fillStyle = color
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.strokeStyle = 'rgba(244,239,227,0.75)'
  context.lineWidth = 4
  context.strokeRect(28, 28, canvas.width - 56, canvas.height - 56)
  context.fillStyle = '#f4efe3'
  context.textAlign = 'center'
  if (side === 'front') {
    context.font = '600 54px Georgia, serif'
    const lines = wrapTitle(context, title.trim() || 'Tanpa judul', 400)
    lines.forEach((line, index) => {
      context.fillText(line, canvas.width / 2, 250 + index * 68)
    })
    context.font = '28px Georgia, serif'
    context.fillText('PetaNara', canvas.width / 2, canvas.height - 90)
  } else {
    context.font = 'italic 34px Georgia, serif'
    context.fillText('Sampul belakang', canvas.width / 2, canvas.height / 2 - 20)
    context.font = '26px Georgia, serif'
    context.fillText('belum diunggah', canvas.width / 2, canvas.height / 2 + 30)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** Punggung bawaan: warna khas + judul tegak. */
export function defaultSpineTexture(title: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 768
  const context = canvas.getContext('2d')!
  context.fillStyle = bookColor(title)
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = 'rgba(244,239,227,0.9)'
  context.fillRect(10, 0, 3, canvas.height)
  context.fillRect(canvas.width - 13, 0, 3, canvas.height)
  context.save()
  context.translate(canvas.width / 2, canvas.height / 2)
  context.rotate(-Math.PI / 2)
  context.fillStyle = '#f4efe3'
  context.textAlign = 'center'
  context.font = '600 40px Georgia, serif'
  const text = (title.trim() || 'Tanpa judul').slice(0, 42)
  context.fillText(text, 0, 14, canvas.height - 90)
  context.restore()
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function coverTexture(
  dataUrl: string | null,
  title: string,
  side: 'front' | 'back' | 'spine',
): THREE.Texture {
  if (dataUrl) return textureFromDataUrl(dataUrl)
  return side === 'spine'
    ? defaultSpineTexture(title)
    : defaultCoverTexture(title, side)
}
