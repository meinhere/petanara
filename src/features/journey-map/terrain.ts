import * as THREE from 'three'

export const ISLAND_CAMERA: [number, number, number] = [0, 40, 52]
export const ISLAND_TARGET: [number, number, number] = [0, 1, -2]

/**
 * Tinggi terrain pulau sebagai fungsi murni (x, z) agar geometri, posisi node,
 * pohon, dan jalur selalu sepakat tentang bentuk pulau yang sama.
 */
export function heightAt(x: number, z: number): number {
  const r = Math.sqrt(x * x + z * z)
  const base = 6.4 * Math.exp(-((r / 25) ** 2))
  const gunung = 6.8 * Math.exp(-(((x + 10) ** 2 + (z + 14) ** 2) / 42))
  const gerbang = 3.8 * Math.exp(-(((x - 7) ** 2 + (z + 18) ** 2) / 34))
  const menara = 2.6 * Math.exp(-(((x - 15) ** 2 + (z + 9) ** 2) / 30))
  // Riak diredam menjauhi pusat agar tidak muncul gundukan pasir melayang di laut.
  const redamRiak = Math.exp(-((r / 30) ** 2))
  const riak =
    (0.55 * Math.sin(x * 0.34) * Math.cos(z * 0.29) + 0.3 * Math.sin((x + z) * 0.55)) * redamRiak
  return base + gunung + gerbang + menara + riak - 1.15
}

const SAND = new THREE.Color('#e8d29a')
const GRASS = new THREE.Color('#6fa85c')
const FOREST = new THREE.Color('#3e7c4f')
const ROCK = new THREE.Color('#9a8f7d')
const SNOW = new THREE.Color('#f4efe3')

export function terrainColor(height: number, slope: number, target: THREE.Color): THREE.Color {
  if (height < 0.32) return target.copy(SAND)
  if (slope > 0.62 && height > 1.4) return target.copy(ROCK)
  if (height < 2.3) return target.copy(GRASS).lerp(FOREST, Math.max(0, (height - 0.9) / 1.6))
  if (height < 4.4) return target.copy(FOREST).lerp(ROCK, (height - 3.1) / 1.6)
  if (height < 6.2) return target.copy(ROCK)
  return target.copy(SNOW)
}

export function buildTerrainGeometry(size = 72, segments = 96): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments)
  geometry.rotateX(-Math.PI / 2)
  const position = geometry.attributes.position
  if (!position) throw new Error('Geometri terrain tidak memiliki atribut posisi')
  const colors = new Float32Array(position.count * 3)
  const color = new THREE.Color()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const z = position.getZ(i)
    const h = heightAt(x, z)
    position.setY(i, h)
    const slope =
      Math.abs(heightAt(x + 0.7, z) - h) + Math.abs(heightAt(x, z + 0.7) - h)
    terrainColor(h, slope, color)
    colors[i * 3] = color.r
    colors[i * 3 + 1] = color.g
    colors[i * 3 + 2] = color.b
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

/** RNG deterministik agar pulau sama di setiap kunjungan dan mudah diuji. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
