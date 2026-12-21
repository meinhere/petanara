import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

interface JumpSpec {
  from: [number, number]
  to: [number, number]
  period: number
  offset: number
  scale: number
}

const JUMPS: JumpSpec[] = [
  { from: [-35, 16], to: [-32, 20.5], period: 5.2, offset: 0, scale: 1.35 },
  { from: [34, 14], to: [37.5, 10], period: 6.1, offset: 2.1, scale: 1.1 },
  { from: [18, -33], to: [22.5, -30], period: 4.6, offset: 3.4, scale: 1.5 },
]
const JUMP_DURATION = 0.95

interface ShadowSpec {
  radius: number
  speed: number
  phase: number
  center: [number, number]
}

const SHADOWS: ShadowSpec[] = [
  { radius: 39, speed: 0.055, phase: 0.8, center: [0, 2] },
  { radius: 44, speed: -0.042, phase: 2.9, center: [0, 0] },
  { radius: 47, speed: 0.036, phase: 5.1, center: [-2, 4] },
  { radius: 41, speed: -0.06, phase: 4.2, center: [2, -2] },
]

interface ShipSpec {
  radius: number
  speed: number
  phase: number
  scale: number
}

const SHIPS: ShipSpec[] = [
  // Fase awal menempatkan kapal di laut yang terlihat dari pandangan
  // pulau utuh (depan-kiri dan belakang-kanan), lalu berlayar berlawanan.
  { radius: 58, speed: 0.03, phase: 2.0, scale: 1.15 },
  { radius: 68, speed: -0.024, phase: 5.5, scale: 1.4 },
]

function colorize(geometry: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const position = geometry.attributes.position
  const count = position ? position.count : 0
  const c = new THREE.Color(color)
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r
    colors[i * 3 + 1] = c.g
    colors[i * 3 + 2] = c.b
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

function triangle(
  points: [number, number, number][],
  color: string,
): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(points.flat()), 3),
  )
  geometry.setAttribute(
    'uv',
    new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0]), 2),
  )
  geometry.setIndex([0, 1, 2])
  geometry.computeVertexNormals()
  return colorize(geometry, color)
}

/** Geometri ikan sederhana menghadap +x: badan lonjong + ekor pipih. */
function buildFishGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(0.5, 10, 8)
  body.scale(1.7, 0.5, 0.34)
  const tail = new THREE.ConeGeometry(0.34, 0.6, 4)
  tail.rotateZ(Math.PI / 2)
  tail.scale(1, 1, 0.28)
  tail.translate(-0.95, 0, 0)
  const merged = mergeGeometries([body, tail])
  if (!merged) throw new Error('Geometri ikan gagal digabung')
  return merged
}

/**
 * Kapal layar low-poly sebagai satu geometri vertex-color (lambung,
 * haluan, tiang, layar segitiga perkamen, bendera kecil) agar tiap kapal
 * hanya satu draw call. Menghadap +x.
 */
function buildShipGeometry(): THREE.BufferGeometry {
  const hull = new THREE.BoxGeometry(3.4, 0.7, 1.15)
  hull.translate(0, 0.45, 0)
  colorize(hull, '#8a5a34')
  const bow = new THREE.ConeGeometry(0.58, 1.3, 4)
  bow.rotateY(Math.PI / 4)
  bow.rotateZ(-Math.PI / 2)
  bow.scale(1, 1, 0.85)
  bow.translate(2.25, 0.45, 0)
  colorize(bow, '#7a4e2c')
  const stern = new THREE.BoxGeometry(0.7, 0.5, 1.0)
  stern.translate(-1.55, 0.95, 0)
  colorize(stern, '#a9714b')
  const mast = new THREE.CylinderGeometry(0.06, 0.09, 3.6, 6)
  mast.translate(0.05, 2.3, 0)
  colorize(mast, '#6f5233')
  const sail = triangle(
    [
      [0.08, 3.85, 0],
      [0.08, 1.15, 0],
      [-1.7, 1.3, 0],
    ],
    '#f4efe3',
  )
  const flag = triangle(
    [
      [0.08, 4.15, 0],
      [0.85, 3.98, 0],
      [0.08, 3.82, 0],
    ],
    '#b3402a',
  )
  const merged = mergeGeometries([hull, bow, stern, mast, sail, flag])
  if (!merged) throw new Error('Geometri kapal gagal digabung')
  return merged
}

/**
 * Kehidupan laut: tiga ikan melompat bergantian dengan cincin cipratan,
 * bayangan ikan berenang melingkar di bawah permukaan, dan dua kapal
 * layar berlayar lambat mengitari pulau berlawanan arah dengan jejak
 * buih tipis. Total 6 draw call (ikan, cipratan, bayangan, 2 kapal,
 * jejak instanced). Semua lewat mutasi matriks instance di useFrame.
 */
export function SeaLife({ motionEnabled }: { motionEnabled: boolean }) {
  const fishRef = useRef<THREE.InstancedMesh>(null)
  const splashRef = useRef<THREE.InstancedMesh>(null)
  const shadowRef = useRef<THREE.InstancedMesh>(null)
  const wakeRef = useRef<THREE.InstancedMesh>(null)
  const shipRefs = useRef<(THREE.Mesh | null)[]>([])

  const fishGeometry = useMemo(() => buildFishGeometry(), [])
  const shipGeometry = useMemo(() => buildShipGeometry(), [])
  const splashGeometry = useMemo(() => {
    const ring = new THREE.RingGeometry(0.32, 0.5, 24)
    ring.rotateX(-Math.PI / 2)
    return ring
  }, [])
  const wakeGeometry = useMemo(() => {
    const plane = new THREE.PlaneGeometry(1, 1)
    plane.rotateX(-Math.PI / 2)
    return plane
  }, [])

  useEffect(() => {
    const color = new THREE.Color()
    const tints = ['#bfe3ea', '#9fd0dc', '#d7eef2']
    tints.forEach((tint, index) => {
      color.set(tint)
      fishRef.current?.setColorAt(index, color)
    })
    if (fishRef.current?.instanceColor) fishRef.current.instanceColor.needsUpdate = true
  }, [])

  useEffect(
    () => () => {
      fishGeometry.dispose()
      shipGeometry.dispose()
      splashGeometry.dispose()
      wakeGeometry.dispose()
    },
    [fishGeometry, shipGeometry, splashGeometry, wakeGeometry],
  )

  useFrame((state) => {
    const t = motionEnabled ? state.clock.elapsedTime : 0
    const matrix = new THREE.Matrix4()
    const quaternion = new THREE.Quaternion()
    const euler = new THREE.Euler()
    const position = new THREE.Vector3()
    const scale = new THREE.Vector3()

    // --- Ikan melompat + cipratan ---
    JUMPS.forEach((jump, index) => {
      const cycle = motionEnabled ? (t + jump.offset) % jump.period : jump.period
      const p = cycle / JUMP_DURATION
      const jumping = motionEnabled && p < 1
      const dx = jump.to[0] - jump.from[0]
      const dz = jump.to[1] - jump.from[1]
      const dist = Math.hypot(dx, dz)
      if (jumping) {
        const arc = Math.sin(Math.PI * p)
        position.set(
          jump.from[0] + dx * p,
          0.05 + arc * 1.9,
          jump.from[1] + dz * p,
        )
        const pitch = Math.atan((Math.PI * 1.9 * Math.cos(Math.PI * p)) / dist)
        euler.set(0, -Math.atan2(dz, dx), pitch, 'YXZ')
        quaternion.setFromEuler(euler)
        scale.setScalar(jump.scale)
      } else {
        position.set(jump.from[0], -1.2, jump.from[1])
        quaternion.identity()
        scale.setScalar(0.001)
      }
      matrix.compose(position, quaternion, scale)
      fishRef.current?.setMatrixAt(index, matrix)

      // Cincin cipratan di titik keluar (p kecil) dan titik masuk (p besar).
      const startScale = jumping && p < 0.3 ? 0.6 + p * 4 : 0.001
      position.set(jump.from[0], 0.09, jump.from[1])
      quaternion.identity()
      scale.set(startScale, 1, startScale)
      matrix.compose(position, quaternion, scale)
      splashRef.current?.setMatrixAt(index * 2, matrix)
      const endScale = jumping && p > 0.7 ? 0.6 + (p - 0.7) * 5 : 0.001
      position.set(jump.to[0], 0.09, jump.to[1])
      scale.set(endScale, 1, endScale)
      matrix.compose(position, quaternion, scale)
      splashRef.current?.setMatrixAt(index * 2 + 1, matrix)
    })
    if (fishRef.current) fishRef.current.instanceMatrix.needsUpdate = true
    if (splashRef.current) splashRef.current.instanceMatrix.needsUpdate = true

    // --- Bayangan ikan berenang melingkar ---
    SHADOWS.forEach((shadow, index) => {
      const angle = shadow.phase + t * shadow.speed
      const radius = shadow.radius + Math.sin(t * 0.3 + shadow.phase) * 1.5
      position.set(
        shadow.center[0] + Math.cos(angle) * radius,
        0.07,
        shadow.center[1] + Math.sin(angle) * radius,
      )
      const vx = -Math.sin(angle) * Math.sign(shadow.speed)
      const vz = Math.cos(angle) * Math.sign(shadow.speed)
      euler.set(0, -Math.atan2(vz, vx), 0)
      quaternion.setFromEuler(euler)
      scale.set(1.5, 0.08, 0.55)
      matrix.compose(position, quaternion, scale)
      shadowRef.current?.setMatrixAt(index, matrix)
    })
    if (shadowRef.current) shadowRef.current.instanceMatrix.needsUpdate = true

    // --- Kapal layar + jejak buih ---
    SHIPS.forEach((ship, index) => {
      const angle = ship.phase + t * ship.speed
      const x = Math.cos(angle) * ship.radius
      const z = Math.sin(angle) * ship.radius
      const dir = Math.sign(ship.speed)
      const vx = -Math.sin(angle) * dir
      const vz = Math.cos(angle) * dir
      const yaw = -Math.atan2(vz, vx)
      const bob = motionEnabled ? Math.sin(t * 0.8 + ship.phase) * 0.09 : 0
      const mesh = shipRefs.current[index]
      if (mesh) {
        mesh.position.set(x, 0.1 + bob, z)
        mesh.rotation.set(
          motionEnabled ? Math.sin(t * 0.7 + ship.phase) * 0.045 : 0,
          yaw,
          motionEnabled ? Math.sin(t * 0.55 + ship.phase * 2) * 0.02 : 0,
          'YXZ',
        )
        mesh.scale.setScalar(ship.scale)
      }
      // Jejak buih tipis di belakang lambung, searah gerak kapal.
      const forwardX = Math.cos(yaw)
      const forwardZ = -Math.sin(yaw)
      position.set(x - forwardX * 3.4 * ship.scale, 0.06, z - forwardZ * 3.4 * ship.scale)
      euler.set(0, yaw, 0)
      quaternion.setFromEuler(euler)
      scale.set(5.2 * ship.scale, 1, 1.15 * ship.scale)
      matrix.compose(position, quaternion, scale)
      wakeRef.current?.setMatrixAt(index, matrix)
    })
    if (wakeRef.current) wakeRef.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      <instancedMesh ref={fishRef} args={[fishGeometry, undefined, JUMPS.length]}>
        <meshStandardMaterial flatShading roughness={0.45} metalness={0.15} />
      </instancedMesh>
      <instancedMesh ref={splashRef} args={[splashGeometry, undefined, JUMPS.length * 2]}>
        <meshBasicMaterial color="#FFFDF6" transparent opacity={0.55} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={shadowRef} args={[fishGeometry, undefined, SHADOWS.length]}>
        <meshBasicMaterial color="#0d3d55" transparent opacity={0.34} depthWrite={false} />
      </instancedMesh>
      {SHIPS.map((ship, index) => (
        <mesh
          key={ship.phase}
          geometry={shipGeometry}
          ref={(node) => {
            shipRefs.current[index] = node
          }}
        >
          <meshStandardMaterial vertexColors flatShading roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <instancedMesh ref={wakeRef} args={[wakeGeometry, undefined, SHIPS.length]}>
        <meshBasicMaterial color="#FFFDF6" transparent opacity={0.22} depthWrite={false} />
      </instancedMesh>
    </group>
  )
}
