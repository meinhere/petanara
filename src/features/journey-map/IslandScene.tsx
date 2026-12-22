import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import type { LineMaterial, OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { AmbientLife } from './ambient/AmbientLife'
import { Flag } from './ambient/Flag'
import { attachTimeUniform, useTimeShader } from './ambient/motion'
import { STAGES, stageState } from '../stage-wizard/stages'
import { labelPriority, resolveLabelLayout, type LabelRectInput } from './labelLayout'
import { useAppStore, useMotionEnabled } from '../../lib/store'
import {
  CHAPTER_STATUSES,
  type ChapterStatus,
  type StageId,
} from '../../lib/types'
import {
  serialModeActive,
  serialPhasePosition,
  serialSummary,
  SERIAL_PHASE_COLORS,
  SERIAL_RING_RADIUS,
} from '../../lib/serial'
import {
  buildTerrainGeometry,
  heightAt,
  ISLAND_CAMERA,
  ISLAND_TARGET,
  seededRandom,
} from './terrain'

const UP = new THREE.Vector3(0, 1, 0)

function nodePosition(id: StageId): THREE.Vector3 {
  const stage = STAGES.find((item) => item.id === id)
  const [x, z] = stage ? stage.position : [0, 0]
  return new THREE.Vector3(x, heightAt(x, z), z)
}

function Terrain() {
  const geometry = useMemo(() => buildTerrainGeometry(), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial vertexColors flatShading roughness={0.95} metalness={0} />
    </mesh>
  )
}

interface ScatterItem {
  position: [number, number, number]
  scale: number
  rotation: number
  tint: number
}

function scatter(count: number, seed: number, accept: (h: number) => boolean): ScatterItem[] {
  const random = seededRandom(seed)
  const items: ScatterItem[] = []
  let guard = 0
  while (items.length < count && guard < count * 40) {
    guard++
    const angle = random() * Math.PI * 2
    const radius = 6 + random() * 24
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    const h = heightAt(x, z)
    if (!accept(h)) continue
    const nearNode = STAGES.some((stage) => {
      const dx = stage.position[0] - x
      const dz = stage.position[1] - z
      return dx * dx + dz * dz < 12
    })
    if (nearNode) continue
    items.push({
      position: [x, h, z],
      scale: 0.75 + random() * 0.7,
      rotation: random() * Math.PI * 2,
      tint: random(),
    })
  }
  return items
}

function InstancedTrees() {
  const trunks = useRef<THREE.InstancedMesh>(null)
  const crowns = useRef<THREE.InstancedMesh>(null)
  const motionEnabled = useMotionEnabled()
  const swayShader = useTimeShader(motionEnabled)
  const items = useMemo(() => scatter(240, 20261221, (h) => h > 0.55 && h < 4.6), [])

  useEffect(() => {
    const matrix = new THREE.Matrix4()
    const quaternion = new THREE.Quaternion()
    const euler = new THREE.Euler()
    const color = new THREE.Color()
    items.forEach((item, index) => {
      euler.set(0, item.rotation, 0)
      quaternion.setFromEuler(euler)
      matrix.compose(
        new THREE.Vector3(item.position[0], item.position[1] + 0.35 * item.scale, item.position[2]),
        quaternion,
        new THREE.Vector3(item.scale, item.scale, item.scale),
      )
      trunks.current?.setMatrixAt(index, matrix)
      matrix.compose(
        new THREE.Vector3(item.position[0], item.position[1] + 1.55 * item.scale, item.position[2]),
        quaternion,
        new THREE.Vector3(item.scale, item.scale, item.scale),
      )
      crowns.current?.setMatrixAt(index, matrix)
      color.set('#3e7c4f').offsetHSL(0, 0, (item.tint - 0.5) * 0.09)
      crowns.current?.setColorAt(index, color)
    })
    if (trunks.current) trunks.current.instanceMatrix.needsUpdate = true
    if (crowns.current) {
      crowns.current.instanceMatrix.needsUpdate = true
      if (crowns.current.instanceColor) crowns.current.instanceColor.needsUpdate = true
    }
  }, [items])

  return (
    <group>
      <instancedMesh ref={trunks} args={[undefined, undefined, items.length]}>
        <cylinderGeometry args={[0.13, 0.18, 0.75, 6]} />
        <meshStandardMaterial color="#7a5a3d" flatShading roughness={1} />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, items.length]}>
        <coneGeometry args={[0.95, 2.3, 7]} />
        <meshStandardMaterial
          flatShading
          roughness={0.95}
          customProgramCacheKey={() => 'petanara-tree-sway'}
          onBeforeCompile={(shader) => {
            attachTimeUniform(swayShader, shader)
            // Goyangan lembut di shader: fase dari posisi instance, bobot
            // membesar ke ujung tajuk. Tanpa update matriks per frame.
            shader.vertexShader = shader.vertexShader
              .replace('#include <common>', '#include <common>\nuniform float uTime;')
              .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                #ifdef USE_INSTANCING
                  float swayPhase = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
                  float swayWeight = clamp((position.y + 1.15) / 2.3, 0.0, 1.0);
                  transformed.x += sin(uTime * 1.25 + swayPhase) * 0.05 * swayWeight;
                  transformed.z += cos(uTime * 0.9 + swayPhase * 1.3) * 0.03 * swayWeight;
                #endif`,
              )
          }}
        />
      </instancedMesh>
    </group>
  )
}

function InstancedRocks() {
  const rocks = useRef<THREE.InstancedMesh>(null)
  const items = useMemo(() => scatter(70, 777, (h) => h > 0.25 && h < 6.4), [])

  useEffect(() => {
    const matrix = new THREE.Matrix4()
    const quaternion = new THREE.Quaternion()
    const euler = new THREE.Euler()
    items.forEach((item, index) => {
      euler.set(item.rotation, item.rotation * 2, 0)
      quaternion.setFromEuler(euler)
      matrix.compose(
        new THREE.Vector3(item.position[0], item.position[1] + 0.15, item.position[2]),
        quaternion,
        new THREE.Vector3(item.scale * 0.55, item.scale * 0.4, item.scale * 0.55),
      )
      rocks.current?.setMatrixAt(index, matrix)
    })
    if (rocks.current) rocks.current.instanceMatrix.needsUpdate = true
  }, [items])

  return (
    <instancedMesh ref={rocks} args={[undefined, undefined, items.length]}>
      <dodecahedronGeometry args={[0.7, 0]} />
      <meshStandardMaterial color="#9a8f7d" flatShading roughness={1} />
    </instancedMesh>
  )
}

function House({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  return (
    <group position={position} rotation-y={rotation}>
      <mesh position-y={0.55}>
        <boxGeometry args={[1.5, 1.1, 1.3]} />
        <meshStandardMaterial color="#f1e4c3" flatShading roughness={0.9} />
      </mesh>
      <mesh position-y={1.45} rotation-y={Math.PI / 4}>
        <coneGeometry args={[1.25, 0.85, 4]} />
        <meshStandardMaterial color="#c4664a" flatShading roughness={0.9} />
      </mesh>
      <mesh position-y={1.65}>
        <boxGeometry args={[0.2, 0.55, 0.2]} />
        <meshStandardMaterial color="#9a8f7d" flatShading roughness={1} />
      </mesh>
    </group>
  )
}

function Landmark({ id }: { id: StageId }) {
  const pos = nodePosition(id)
  const crystal = useRef<THREE.Mesh>(null)
  const crystalMaterial = useRef<THREE.MeshStandardMaterial>(null)
  const boat = useRef<THREE.Group>(null)
  const motionEnabled = useMotionEnabled()
  const night = useAppStore((state) => state.theme === 'night')

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (crystalMaterial.current) {
      crystalMaterial.current.emissiveIntensity = motionEnabled
        ? 0.35 + Math.sin(t * 1.8) * 0.15
        : 0.35
    }
    if (!motionEnabled) return
    if (crystal.current) {
      crystal.current.rotation.y = t * 0.6
      crystal.current.position.y = pos.y + 1.9 + Math.sin(t * 1.4) * 0.12
    }
    if (boat.current) {
      // Perahu berlayar pelan mengitari ujung dermaga (loop elips kecil)
      // sambil tetap mengangguk mengikuti gelombang.
      const angle = t * 0.22
      const rx = 2.5
      const rz = 1.6
      boat.current.position.x = 2.4 + Math.cos(angle) * rx
      boat.current.position.z = 4.9 + Math.sin(angle) * rz
      boat.current.position.y = 0.35 + Math.sin(t * 0.9 + 1) * 0.06
      boat.current.rotation.y = -Math.atan2(Math.cos(angle) * rz, -Math.sin(angle) * rx)
      boat.current.rotation.z = Math.sin(t * 0.9) * 0.05
    }
  })

  switch (id) {
    case 'dermaga-premis':
      return (
        <group position={[pos.x, pos.y, pos.z]}>
          <mesh position={[0, 0.25, 1.6]}>
            <boxGeometry args={[1.4, 0.18, 3.6]} />
            <meshStandardMaterial color="#8a6844" flatShading roughness={1} />
          </mesh>
          <mesh position={[-0.55, 0.55, 3.1]}>
            <cylinderGeometry args={[0.09, 0.09, 0.9, 6]} />
            <meshStandardMaterial color="#6f5233" flatShading roughness={1} />
          </mesh>
          <mesh position={[0.55, 0.55, 3.1]}>
            <cylinderGeometry args={[0.09, 0.09, 0.9, 6]} />
            <meshStandardMaterial color="#6f5233" flatShading roughness={1} />
          </mesh>
          <group ref={boat} position={[4.9, 0.35, 4.9]} rotation-y={-Math.PI / 2}>
            <mesh>
              <boxGeometry args={[1.7, 0.5, 0.8]} />
              <meshStandardMaterial color="#a9714b" flatShading roughness={1} />
            </mesh>
            <mesh position-y={0.8}>
              <coneGeometry args={[0.55, 1.1, 3]} />
              <meshStandardMaterial color="#f4efe3" flatShading roughness={0.9} />
            </mesh>
          </group>
        </group>
      )
    case 'gunung-dunia':
      return (
        <group position={[pos.x, pos.y, pos.z]}>
          <mesh position-y={1.1}>
            <cylinderGeometry args={[0.06, 0.06, 2.2, 6]} />
            <meshStandardMaterial color="#6f5233" flatShading roughness={1} />
          </mesh>
          <Flag
            motionEnabled={motionEnabled}
            position={[0.58, 1.85, 0]}
            size={[1.05, 0.55]}
            color="#c08a2d"
            anchor="side"
          />
          <mesh position={[0.8, 0.25, 0.6]}>
            <sphereGeometry args={[0.42, 7, 6]} />
            <meshStandardMaterial color="#9a8f7d" flatShading roughness={1} />
          </mesh>
        </group>
      )
    case 'kota-karakter':
      return (
        <group>
          <House position={[pos.x - 1.7, pos.y, pos.z + 0.6]} rotation={0.4} />
          <House position={[pos.x + 1.6, pos.y, pos.z - 0.4]} rotation={-0.3} />
          <House position={[pos.x + 0.2, pos.y, pos.z + 2.2]} rotation={0.1} />
          <House position={[pos.x - 0.4, pos.y, pos.z - 2.1]} rotation={0.9} />
        </group>
      )
    case 'menara-plot':
      return (
        <group position={[pos.x, pos.y, pos.z]}>
          <mesh position-y={2.1}>
            <cylinderGeometry args={[0.85, 1.1, 4.2, 8]} />
            <meshStandardMaterial color="#e9dcc0" flatShading roughness={0.9} />
          </mesh>
          <mesh position-y={4.85}>
            <coneGeometry args={[1.35, 1.5, 8]} />
            <meshStandardMaterial color="#b3402a" flatShading roughness={0.9} />
          </mesh>
          <mesh position={[0, 3.1, 0.92]}>
            <boxGeometry args={[0.42, 0.6, 0.08]} />
            <meshStandardMaterial
              color="#e3b34c"
              emissive="#e3b34c"
              emissiveIntensity={night ? 1.2 : 0.55}
            />
          </mesh>
          <mesh position-y={5.95}>
            <cylinderGeometry args={[0.05, 0.05, 1.1, 6]} />
            <meshStandardMaterial color="#6f5233" flatShading roughness={1} />
          </mesh>
          <Flag
            motionEnabled={motionEnabled}
            position={[0.56, 6.2, 0]}
            size={[1.05, 0.55]}
            color="#b3402a"
            anchor="side"
          />
        </group>
      )
    case 'hutan-scene':
      return (
        <group>
          {[
            [-1.8, 0.8, 1.25],
            [1.5, -0.6, 1.5],
            [0.4, 2.1, 1.05],
            [-0.8, -2.0, 1.35],
            [2.2, 1.6, 0.95],
          ].map(([dx, dz, s], i) => (
            <group key={i} position={[pos.x + (dx ?? 0), pos.y, pos.z + (dz ?? 0)]}>
              <mesh position-y={0.45 * (s ?? 1)}>
                <cylinderGeometry args={[0.16, 0.22, 0.9, 6]} />
                <meshStandardMaterial color="#7a5a3d" flatShading roughness={1} />
              </mesh>
              <mesh position-y={1.9 * (s ?? 1)}>
                <coneGeometry args={[1.15 * (s ?? 1), 2.7 * (s ?? 1), 7]} />
                <meshStandardMaterial color="#2f613c" flatShading roughness={0.95} />
              </mesh>
            </group>
          ))}
        </group>
      )
    case 'perpustakaan-draft':
      return (
        <group position={[pos.x, pos.y, pos.z]}>
          <mesh position-y={0.95}>
            <boxGeometry args={[2.6, 1.9, 2.1]} />
            <meshStandardMaterial color="#f1e4c3" flatShading roughness={0.9} />
          </mesh>
          <mesh position-y={2.15} scale={[1, 0.55, 1]}>
            <sphereGeometry args={[1.45, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#c08a2d" flatShading roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.75, 1.08]}>
            <boxGeometry args={[0.7, 1.5, 0.08]} />
            <meshStandardMaterial color="#083f4a" flatShading roughness={0.9} />
          </mesh>
          {[-0.85, 0.85].map((x) => (
            <mesh key={x} position={[x, 1.1, 1.08]}>
              <boxGeometry args={[0.34, 0.5, 0.06]} />
              <meshStandardMaterial
                color="#e3b34c"
                emissive="#e3b34c"
                emissiveIntensity={night ? 1.5 : 0.3}
              />
            </mesh>
          ))}
        </group>
      )
    case 'cermin-revisi':
      return (
        <group position={[pos.x, pos.y, pos.z]}>
          <mesh position-y={0.3}>
            <cylinderGeometry args={[0.9, 1.1, 0.6, 8]} />
            <meshStandardMaterial color="#9a8f7d" flatShading roughness={1} />
          </mesh>
          <mesh ref={crystal} position-y={1.9}>
            <octahedronGeometry args={[0.85, 0]} />
            <meshStandardMaterial
              ref={crystalMaterial}
              color="#3fb8a6"
              emissive="#3fb8a6"
              emissiveIntensity={0.35}
              flatShading
              roughness={0.25}
            />
          </mesh>
        </group>
      )
    case 'gerbang-terbit':
      return (
        <group position={[pos.x, pos.y, pos.z]} rotation-y={0.35}>
          <mesh position={[-1.25, 1.6, 0]}>
            <boxGeometry args={[0.65, 3.2, 0.65]} />
            <meshStandardMaterial color="#e9dcc0" flatShading roughness={0.9} />
          </mesh>
          <mesh position={[1.25, 1.6, 0]}>
            <boxGeometry args={[0.65, 3.2, 0.65]} />
            <meshStandardMaterial color="#e9dcc0" flatShading roughness={0.9} />
          </mesh>
          <mesh position-y={3.45}>
            <boxGeometry args={[3.4, 0.55, 0.75]} />
            <meshStandardMaterial color="#c08a2d" flatShading roughness={0.75} />
          </mesh>
          <Flag
            motionEnabled={motionEnabled}
            position={[0, 2.68, 0.42]}
            size={[1.7, 0.95]}
            color="#e3b34c"
            anchor="top"
          />
        </group>
      )
  }
}

function StageNodeMarker({ id }: { id: StageId }) {
  const completed = useAppStore((state) => state.data.completed)
  const selectStage = useAppStore((state) => state.selectStage)
  const state = stageState(completed, id)
  const pos = nodePosition(id)
  const ring = useRef<THREE.Mesh>(null)
  const motionEnabled = useMotionEnabled()

  useFrame(({ clock }) => {
    if (!ring.current) return
    // Denyut hanya untuk node aktif dan dimatikan total saat gerakan mati.
    const s =
      state === 'current' && motionEnabled
        ? 1 + Math.sin(clock.elapsedTime * 2.2) * 0.07
        : 1
    ring.current.scale.setScalar(s)
  })

  const colors: Record<typeof state, string> = {
    done: '#2f613c',
    current: '#0e6e6b',
    locked: '#8a94a0',
  }

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    selectStage(id)
  }

  return (
    <group position={[pos.x, pos.y + 0.18, pos.z]} onClick={handleClick}>
      <mesh ref={ring} rotation-x={-Math.PI / 2}>
        <torusGeometry args={[1.15, 0.09, 8, 32]} />
        <meshStandardMaterial
          color={state === 'current' ? '#e3b34c' : colors[state]}
          emissive={state === 'current' ? '#e3b34c' : '#000000'}
          emissiveIntensity={state === 'current' ? 0.45 : 0}
          flatShading
        />
      </mesh>
      <mesh position-y={0.35}>
        <sphereGeometry args={[0.34, 12, 10]} />
        <meshStandardMaterial color={colors[state]} flatShading roughness={0.6} />
      </mesh>
      {/* Bidang klik tak terlihat yang lebih besar agar mudah disentuh di HP. */}
      <mesh position-y={0.6} visible={false}>
        <sphereGeometry args={[1.5, 8, 8]} />
        <meshBasicMaterial />
      </mesh>
    </group>
  )
}

function PathSegments() {
  const completed = useAppStore((state) => state.data.completed)
  const motionEnabled = useMotionEnabled()
  const litMaterials = useRef<(LineMaterial | null)[]>([])
  const pulse = useRef<THREE.Mesh>(null)

  const segments = useMemo(() => {
    return STAGES.slice(0, -1).map((stage, index) => {
      const next = STAGES[index + 1]
      if (!next) return null
      const from = nodePosition(stage.id)
      const to = nodePosition(next.id)
      const points: THREE.Vector3[] = []
      for (let i = 0; i <= 18; i++) {
        const t = i / 18
        const x = THREE.MathUtils.lerp(from.x, to.x, t)
        const z = THREE.MathUtils.lerp(from.z, to.z, t)
        points.push(new THREE.Vector3(x, heightAt(x, z) + 0.32, z))
      }
      return { id: stage.id, points, lit: completed.includes(stage.id) }
    })
  }, [completed])

  // Polilin jalur emas yang sudah menyala, untuk denyut cahaya berjalan.
  const litPath = useMemo(() => {
    const points: THREE.Vector3[] = []
    for (const segment of segments) {
      if (!segment?.lit) continue
      for (const point of segment.points) {
        if (points.length === 0 || points[points.length - 1]?.distanceTo(point) !== 0) {
          points.push(point)
        }
      }
    }
    const cumulative: number[] = [0]
    for (let i = 1; i < points.length; i++) {
      cumulative.push((cumulative[i - 1] ?? 0) + (points[i - 1]?.distanceTo(points[i]!) ?? 0))
    }
    return { points, cumulative, total: cumulative[cumulative.length - 1] ?? 0 }
  }, [segments])

  // Dash jalur emas mengalir pelan dan denyut cahaya berjalan menyusurinya
  // menuju tahap berikutnya.
  useFrame(({ clock }) => {
    if (!motionEnabled) return
    const t = clock.elapsedTime
    for (const material of litMaterials.current) {
      if (material) material.dashOffset = -t * 0.55
    }
    if (pulse.current && litPath.total > 0) {
      const dist = (t * 2.4) % litPath.total
      let i = 1
      while (i < litPath.cumulative.length - 1 && (litPath.cumulative[i] ?? 0) < dist) i++
      const prev = litPath.points[i - 1]
      const next = litPath.points[i]
      if (prev && next) {
        const segLen = (litPath.cumulative[i] ?? 0) - (litPath.cumulative[i - 1] ?? 0)
        const frac = segLen > 0 ? (dist - (litPath.cumulative[i - 1] ?? 0)) / segLen : 0
        pulse.current.position.lerpVectors(prev, next, frac)
        pulse.current.position.y += 0.22
        pulse.current.scale.setScalar(1 + Math.sin(t * 4) * 0.18)
      }
    }
  })

  return (
    <group>
      {segments.map(
        (segment, index) =>
          segment && (
            <Line
              key={segment.id}
              ref={(node) => {
                litMaterials.current[index] = segment.lit
                  ? ((node as unknown as { material?: LineMaterial } | null)?.material ?? null)
                  : null
              }}
              points={segment.points}
              color={segment.lit ? '#e3b34c' : '#8a94a0'}
              lineWidth={segment.lit ? 3.4 : 2.2}
              dashed
              dashSize={0.85}
              gapSize={0.55}
              transparent
              opacity={segment.lit ? 1 : 0.75}
            />
          ),
      )}
      {motionEnabled && litPath.total > 0 && (
        <mesh ref={pulse}>
          <sphereGeometry args={[0.24, 10, 8]} />
          <meshStandardMaterial color="#fff3c4" emissive="#e3b34c" emissiveIntensity={2} />
        </mesh>
      )}
    </group>
  )
}


/**
 * Lapisan serial pascaterbit di pulau yang sama: lingkaran rutinitas
 * menyala mengelilingi pulau dengan empat penanda fase
 * Scene → Draft → Revisi → Terbit. Rutinitas harian adalah lingkaran,
 * bukan perjalanan sekali jalan, jadi tidak ada pulau kedua — fase bab
 * berikutnya berdenyut, klik penanda membuka panel serial terfokus.
 */
function SerialRing() {
  const completed = useAppStore((state) => state.data.completed)
  const project = useAppStore((state) => state.data.project)
  const openSerialPhase = useAppStore((state) => state.openSerialPhase)
  const motionEnabled = useMotionEnabled()
  const markers = useRef<(THREE.Group | null)[]>([])
  const pulse = useRef<THREE.Mesh>(null)

  const active = serialModeActive(completed.length)
  const nextStatus = useMemo(
    () => serialSummary(project).next?.status ?? null,
    [project],
  )

  const ringPoints = useMemo(() => {
    const points: THREE.Vector3[] = []
    for (let i = 0; i <= 96; i += 1) {
      const angle = (i / 96) * Math.PI * 2
      points.push(
        new THREE.Vector3(
          Math.cos(angle) * SERIAL_RING_RADIUS,
          1.15,
          Math.sin(angle) * SERIAL_RING_RADIUS,
        ),
      )
    }
    return points
  }, [])

  useFrame(({ clock }) => {
    if (!active) return
    const t = clock.elapsedTime
    CHAPTER_STATUSES.forEach((phase, index) => {
      const marker = markers.current[index]
      if (!marker) return
      const isNext = phase === nextStatus
      const scale =
        isNext && motionEnabled ? 1.25 + Math.sin(t * 2.4) * 0.12 : isNext ? 1.25 : 1
      marker.scale.setScalar(scale)
      if (motionEnabled) {
        const [x, y, z] = serialPhasePosition(phase)
        marker.position.set(x, y + Math.sin(t * 1.3 + index * 1.7) * 0.16, z)
      }
    })
    if (pulse.current && motionEnabled) {
      // Denyut cahaya menyusuri lingkaran rutinitas.
      const angle = t * 0.35
      pulse.current.position.set(
        Math.cos(angle) * SERIAL_RING_RADIUS,
        1.15,
        Math.sin(angle) * SERIAL_RING_RADIUS,
      )
      pulse.current.scale.setScalar(1 + Math.sin(t * 4) * 0.18)
    }
  })

  if (!active) return null

  return (
    <group>
      <Line
        points={ringPoints}
        color="#e3b34c"
        lineWidth={3}
        dashed
        dashSize={1.1}
        gapSize={0.7}
        transparent
        opacity={0.9}
      />
      {motionEnabled && (
        <mesh ref={pulse}>
          <sphereGeometry args={[0.3, 10, 8]} />
          <meshStandardMaterial color="#fff3c4" emissive="#e3b34c" emissiveIntensity={2} />
        </mesh>
      )}
      {CHAPTER_STATUSES.map((phase, index) => {
        const [x, y, z] = serialPhasePosition(phase)
        const isNext = phase === nextStatus
        return (
          <group
            key={phase}
            ref={(node) => {
              markers.current[index] = node
            }}
            position={[x, y, z]}
            onClick={(event: ThreeEvent<MouseEvent>) => {
              event.stopPropagation()
              openSerialPhase(phase)
            }}
          >
            <mesh position-y={-0.85}>
              <cylinderGeometry args={[0.16, 0.24, 1.7, 6]} />
              <meshStandardMaterial color="#7a5a3d" flatShading roughness={1} />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} position-y={-0.1}>
              <torusGeometry args={[0.85, 0.1, 8, 28]} />
              <meshStandardMaterial
                color={SERIAL_PHASE_COLORS[phase]}
                emissive={SERIAL_PHASE_COLORS[phase]}
                emissiveIntensity={isNext ? 0.75 : 0.25}
                flatShading
              />
            </mesh>
            <mesh position-y={0.55}>
              <octahedronGeometry args={[0.52, 0]} />
              <meshStandardMaterial
                color={SERIAL_PHASE_COLORS[phase]}
                emissive={SERIAL_PHASE_COLORS[phase]}
                emissiveIntensity={isNext ? 0.9 : 0.35}
                flatShading
                roughness={0.35}
              />
            </mesh>
            {/* Bidang klik besar agar mudah disentuh di HP. */}
            <mesh position-y={0.3} visible={false}>
              <sphereGeometry args={[1.7, 8, 8]} />
              <meshBasicMaterial />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

export type SerialLabelRefs = {
  current: Map<ChapterStatus, HTMLButtonElement>
}

interface CameraAnim {
  active: boolean
  t: number
  fromPos: THREE.Vector3
  toPos: THREE.Vector3
  fromTarget: THREE.Vector3
  toTarget: THREE.Vector3
}

function CameraRig() {
  const controls = useRef<OrbitControlsImpl>(null)
  const focusRequest = useAppStore((state) => state.focusRequest)
  const motionEnabled = useMotionEnabled()
  const { camera } = useThree()
  const anim = useRef<CameraAnim>({
    active: false,
    t: 0,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
  })
  const lastInteraction = useRef(0)
  const driftOffset = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    const ctrl = controls.current
    if (!ctrl) return
    lastInteraction.current = performance.now()
    let toPos: THREE.Vector3
    let toTarget: THREE.Vector3
    if (focusRequest.target === 'island') {
      toPos = new THREE.Vector3(...ISLAND_CAMERA)
      toTarget = new THREE.Vector3(...ISLAND_TARGET)
    } else {
      const node = nodePosition(focusRequest.target)
      const outward = new THREE.Vector3(node.x, 0, node.z)
      if (outward.lengthSq() < 0.01) outward.set(0, 0, 1)
      outward.normalize()
      toPos = node.clone().add(outward.multiplyScalar(13)).add(new THREE.Vector3(0, 9.5, 0))
      toTarget = node.clone().add(new THREE.Vector3(0, 1.1, 0))
    }
    if (!motionEnabled) {
      camera.position.copy(toPos)
      ctrl.target.copy(toTarget)
      ctrl.update()
      anim.current.active = false
      return
    }
    anim.current = {
      active: true,
      t: 0,
      fromPos: camera.position.clone(),
      toPos,
      fromTarget: ctrl.target.clone(),
      toTarget,
    }
  }, [focusRequest, camera, motionEnabled])

  useFrame((_, delta) => {
    const ctrl = controls.current
    if (!ctrl) return
    const current = anim.current
    if (current.active) {
      current.t = Math.min(1, current.t + delta / 1.05)
      const eased = 1 - Math.pow(1 - current.t, 3)
      camera.position.lerpVectors(current.fromPos, current.toPos, eased)
      ctrl.target.lerpVectors(current.fromTarget, current.toTarget, eased)
      ctrl.update()
      if (current.t >= 1) {
        current.active = false
        lastInteraction.current = performance.now()
      }
      return
    }
    // Kamera melayang sangat pelan setelah 8 detik tanpa interaksi;
    // berhenti seketika begitu pengguna menyeret atau memilih tahap.
    if (motionEnabled && performance.now() - lastInteraction.current > 8000) {
      driftOffset.copy(camera.position).sub(ctrl.target)
      driftOffset.applyAxisAngle(UP, delta * 0.03)
      camera.position.copy(ctrl.target).add(driftOffset)
      ctrl.update()
    }
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      minDistance={11}
      maxDistance={85}
      minPolarAngle={0.55}
      maxPolarAngle={1.28}
      target={ISLAND_TARGET}
      onStart={() => {
        anim.current.active = false
        lastInteraction.current = performance.now()
      }}
    />
  )
}

export interface LabelRefs {
  current: Map<StageId, HTMLButtonElement>
}

/**
 * Memproyeksikan label HTML ke layar setiap frame lewat mutasi DOM langsung
 * (tanpa setState per frame), menjepitnya ke viewport, lalu menatanya dengan
 * resolveLabelLayout: label dipisahkan, dan yang masih menimpa label lebih
 * penting disembunyikan pada frame itu (declutter prioritas). Hasilnya tidak
 * pernah ada dua label terlihat yang saling menimpa di sudut kamera mana pun.
 */
function LabelProjector({ labelRefs, serialLabelRefs }: { labelRefs: LabelRefs; serialLabelRefs?: SerialLabelRefs }) {
  const vector = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }) => {
    // Kartu pembuka dan strip chip menempati area bawah; label dijepit ke
    // area di atasnya agar tidak tertutup dan tetap bisa diklik. Koordinat
    // elemen diubah ke koordinat kontainer peta (label diposisikan di dalamnya).
    const shell = document.querySelector('.map-shell')
    const shellRect = shell?.getBoundingClientRect()
    const relTop = (el: Element | null) => {
      const rect = el?.getBoundingClientRect()
      // Elemen display:none (mis. strip chip di desktop) ber-rect nol dan
      // tidak boleh ikut menjepit label.
      return rect && shellRect && rect.height > 0
        ? rect.top - shellRect.top
        : Number.POSITIVE_INFINITY
    }
    const opening = document.querySelector('.opening-card')
    const openingRect = opening?.getBoundingClientRect()
    const cardTop = relTop(opening)
    const cardLeft = openingRect && shellRect ? openingRect.left - shellRect.left : 0
    const cardRight =
      openingRect && shellRect ? openingRect.right - shellRect.left : Number.NEGATIVE_INFINITY
    const stripTop = relTop(document.querySelector('.stage-chips'))

    const { data, selectedStageId } = useAppStore.getState()
    const inputs: (LabelRectInput & { el: HTMLButtonElement })[] = []
    for (const stage of STAGES) {
      const el = labelRefs.current.get(stage.id)
      if (!el) continue
      const pos = nodePosition(stage.id)
      vector.set(pos.x, pos.y + 3.4, pos.z).project(camera)
      if (vector.z > 1) {
        el.style.opacity = '0'
        el.style.pointerEvents = 'none'
        continue
      }
      const w = el.offsetWidth
      const h = el.offsetHeight
      const rawX = (vector.x * 0.5 + 0.5) * size.width - w / 2
      const rawY = (-vector.y * 0.5 + 0.5) * size.height - h
      const maxX = Math.max(8, size.width - w - 8)
      const x = THREE.MathUtils.clamp(rawX, 8, maxX)
      let maxY = Math.max(8, size.height - h - 8)
      if (x < cardRight && x + w > cardLeft) {
        maxY = Math.max(8, Math.min(maxY, cardTop - h - 8))
      }
      // Strip chip membentang penuh di bawah peta HP.
      maxY = Math.max(8, Math.min(maxY, stripTop - h - 8))
      inputs.push({
        el,
        id: stage.id,
        x,
        y: rawY,
        w,
        h,
        maxX,
        maxY,
        priority: labelPriority(stageState(data.completed, stage.id), selectedStageId === stage.id),
      })
    }
    // Label fase serial diproyeksikan sesudah label tahap; posisinya
    // tetap di lingkaran rutinitas dan tidak ikut declutter tahap.
    if (serialLabelRefs) {
      for (const phase of CHAPTER_STATUSES) {
        const el = serialLabelRefs.current.get(phase)
        if (!el) continue
        const [x, y, z] = serialPhasePosition(phase)
        vector.set(x, y + 1.9, z).project(camera)
        if (vector.z > 1) {
          el.style.opacity = '0'
          el.style.pointerEvents = 'none'
          continue
        }
        const w = el.offsetWidth
        const h = el.offsetHeight
        const px = THREE.MathUtils.clamp(
          (vector.x * 0.5 + 0.5) * size.width - w / 2,
          8,
          Math.max(8, size.width - w - 8),
        )
        const py = THREE.MathUtils.clamp(
          (-vector.y * 0.5 + 0.5) * size.height - h,
          8,
          Math.max(8, size.height - h - 8),
        )
        el.style.opacity = '1'
        el.style.pointerEvents = 'auto'
        el.style.transform = `translate(${px}px, ${py}px)`
      }
    }
    const placed = resolveLabelLayout(inputs)
    const byId = new Map(placed.map((rect) => [rect.id, rect]))
    for (const input of inputs) {
      const rect = byId.get(input.id)
      if (!rect) continue
      // Label terkunci tetap sedikit redup seperti gaya dasarnya.
      const locked = input.el.classList.contains('map-label-locked')
      input.el.style.opacity = rect.visible ? (locked ? '0.82' : '1') : '0'
      input.el.style.pointerEvents = rect.visible ? 'auto' : 'none'
      input.el.style.transform = `translate(${rect.x}px, ${rect.y}px)`
    }
  })
  return null
}

export default function IslandScene({ labelRefs, serialLabelRefs }: { labelRefs: LabelRefs; serialLabelRefs?: SerialLabelRefs }) {
  const theme = useAppStore((state) => state.theme)
  const night = theme === 'night'
  return (
    <>
      <color attach="background" args={[night ? '#0b1d24' : '#cde8ea']} />
      <fog attach="fog" args={[night ? '#0b1d24' : '#cde8ea', 95, 190]} />
      <hemisphereLight args={[night ? '#9db8c4' : '#eaf6ff', '#5c6b62', night ? 0.55 : 0.85]} />
      <directionalLight position={[28, 42, 18]} intensity={night ? 0.9 : 1.7} color="#fff2d8" />
      <Terrain />
      <AmbientLife />
      <InstancedTrees />
      <InstancedRocks />
      {STAGES.map((stage) => (
        <Landmark key={stage.id} id={stage.id} />
      ))}
      <PathSegments />
      <SerialRing />
      {STAGES.map((stage) => (
        <StageNodeMarker key={stage.id} id={stage.id} />
      ))}
      <CameraRig />
      <LabelProjector labelRefs={labelRefs} serialLabelRefs={serialLabelRefs} />
    </>
  )
}
