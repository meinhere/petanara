import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import type { LineMaterial, OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { AmbientLife } from './ambient/AmbientLife'
import { Flag } from './ambient/Flag'
import { attachTimeUniform, useTimeShader } from './ambient/motion'
import { STAGES, stageState } from '../stage-wizard/stages'
import { useAppStore, useReducedMotion } from '../../lib/store'
import type { StageId } from '../../lib/types'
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
  const reducedMotion = useReducedMotion()
  const swayShader = useTimeShader(reducedMotion)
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
  const reducedMotion = useReducedMotion()
  const night = useAppStore((state) => state.theme === 'night')

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (crystalMaterial.current) {
      crystalMaterial.current.emissiveIntensity = reducedMotion
        ? 0.35
        : 0.35 + Math.sin(t * 1.8) * 0.15
    }
    if (reducedMotion) return
    if (crystal.current) {
      crystal.current.rotation.y = t * 0.6
      crystal.current.position.y = pos.y + 1.9 + Math.sin(t * 1.4) * 0.12
    }
    if (boat.current) {
      boat.current.rotation.z = Math.sin(t * 0.9) * 0.05
      boat.current.position.y = 0.35 + Math.sin(t * 0.9 + 1) * 0.06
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
          <group ref={boat} position={[1.9, 0.35, 3.4]} rotation-y={0.5}>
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
            reducedMotion={reducedMotion}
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
            reducedMotion={reducedMotion}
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
            reducedMotion={reducedMotion}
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
  const reducedMotion = useReducedMotion()

  useFrame(({ clock }) => {
    if (!ring.current) return
    // Denyut hanya untuk node aktif dan dimatikan total pada reduced-motion.
    const s =
      state === 'current' && !reducedMotion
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
  const reducedMotion = useReducedMotion()
  const litMaterials = useRef<(LineMaterial | null)[]>([])

  // Dash jalur emas mengalir pelan menuju tahap berikutnya.
  useFrame(({ clock }) => {
    if (reducedMotion) return
    for (const material of litMaterials.current) {
      if (material) material.dashOffset = -clock.elapsedTime * 0.55
    }
  })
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
    </group>
  )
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
  const reducedMotion = useReducedMotion()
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
    if (reducedMotion) {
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
  }, [focusRequest, camera, reducedMotion])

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
    if (!reducedMotion && performance.now() - lastInteraction.current > 8000) {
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
 * (tanpa setState per frame), lalu menjepitnya ke viewport agar tidak pernah
 * terpotong di layar sempit — perbaikan bug label Menara Plot dari prototipe.
 */
function LabelProjector({ labelRefs }: { labelRefs: LabelRefs }) {
  const vector = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }) => {
    // Kartu pembuka menempati area bawah layar sempit; label dijepit ke area
    // di atasnya agar tidak tertutup dan tetap bisa diklik. Koordinat kartu
    // diubah ke koordinat kontainer peta (label diposisikan di dalamnya).
    const opening = document.querySelector('.opening-card')
    const shell = document.querySelector('.map-shell')
    const openingRect = opening?.getBoundingClientRect()
    const shellRect = shell?.getBoundingClientRect()
    const cardTop =
      openingRect && shellRect ? openingRect.top - shellRect.top : Number.POSITIVE_INFINITY
    const cardLeft = openingRect && shellRect ? openingRect.left - shellRect.left : 0
    const cardRight =
      openingRect && shellRect ? openingRect.right - shellRect.left : Number.NEGATIVE_INFINITY
    const rects: { el: HTMLButtonElement; x: number; y: number; w: number; h: number; maxY: number }[] =
      []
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
      const x = THREE.MathUtils.clamp(rawX, 8, Math.max(8, size.width - w - 8))
      let maxY = Math.max(8, size.height - h - 8)
      if (x < cardRight && x + w > cardLeft) {
        maxY = Math.max(8, Math.min(maxY, cardTop - h - 8))
      }
      const y = THREE.MathUtils.clamp(rawY, 8, maxY)
      rects.push({ el, x, y, w, h, maxY })
    }
    // Pisahkan label yang saling menempel: label bawah digeser utuh ke atas
    // label atas bila ruangnya cukup, selain itu ke bawahnya; bila arah
    // vertikal mentok (mis. terjepit kartu pembuka), geser mendatar menjauhi
    // pusat label atas. Cukup banyak lintasan agar rantai label rapat
    // (Gunung Dunia/Hutan Scene/Perpustakaan) terurai tuntas.
    rects.sort((a, b) => a.y - b.y)
    for (let pass = 0; pass < 10; pass++) {
      let moved = false
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i]
          const b = rects[j]
          if (!a || !b) continue
          const overlapX = a.x < b.x + b.w + 4 && b.x < a.x + a.w + 4
          const overlapY = a.y < b.y + b.h + 4 && b.y < a.y + a.h + 4
          if (!overlapX || !overlapY) continue
          moved = true
          const above = a.y - b.h - 6
          const below = a.y + a.h + 6
          if (above >= 8) {
            b.y = above
          } else if (below <= b.maxY) {
            b.y = below
          } else {
            const dir = b.x + b.w / 2 >= a.x + a.w / 2 ? 1 : -1
            const need = dir > 0 ? a.x + a.w + 6 - b.x : b.x + b.w + 6 - a.x
            b.x = THREE.MathUtils.clamp(
              b.x + dir * Math.max(need, 0),
              8,
              Math.max(8, size.width - b.w - 8),
            )
            b.y = THREE.MathUtils.clamp(b.y, 8, b.maxY)
          }
        }
      }
      if (!moved) break
    }
    for (const rect of rects) {
      rect.el.style.opacity = '1'
      rect.el.style.pointerEvents = 'auto'
      rect.el.style.transform = `translate(${rect.x}px, ${rect.y}px)`
    }
  })
  return null
}

export default function IslandScene({ labelRefs }: { labelRefs: LabelRefs }) {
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
      {STAGES.map((stage) => (
        <StageNodeMarker key={stage.id} id={stage.id} />
      ))}
      <CameraRig />
      <LabelProjector labelRefs={labelRefs} />
    </>
  )
}
