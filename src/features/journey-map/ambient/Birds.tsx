import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

interface BirdSpec {
  radius: number
  height: number
  speed: number
  phase: number
  flap: number
  /** Pusat orbit [x, z]. */
  center: [number, number]
  /** Arah putaran: 1 searah jarum jam dari atas, -1 sebaliknya. */
  dir: 1 | -1
}

// Dua kawanan: kawanan utama mengelilingi pulau, kawanan kedua berputar
// berlawanan arah di atas hutan dan kota agar langit terasa lebih ramai.
const BIRDS: BirdSpec[] = [
  { radius: 15, height: 13, speed: 0.12, phase: 0.4, flap: 9, center: [0, 0], dir: 1 },
  { radius: 19, height: 15.5, speed: 0.09, phase: 2.6, flap: 10.5, center: [0, 0], dir: 1 },
  { radius: 23, height: 17, speed: 0.07, phase: 4.4, flap: 8, center: [0, 0], dir: 1 },
  { radius: 8, height: 11, speed: 0.16, phase: 1.2, flap: 11, center: [-5, 3], dir: -1 },
  { radius: 11.5, height: 13.5, speed: 0.13, phase: 3.8, flap: 9.5, center: [-5, 3], dir: -1 },
]

/**
 * Burung sederhana: dua sayap segitiga mengepak, terbang melingkar pelan
 * di atas pulau. Sepuluh mesh kecil total.
 */
export function Birds({ motionEnabled }: { motionEnabled: boolean }) {
  const groupRefs = useRef<(THREE.Group | null)[]>([])
  const wingRefs = useRef<(THREE.Mesh | null)[]>([])

  const wingGeometryRight = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(1.15, 0.34)
    geometry.translate(0.575, 0, 0)
    geometry.rotateX(-Math.PI / 2)
    return geometry
  }, [])
  const wingGeometryLeft = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(1.15, 0.34)
    geometry.translate(-0.575, 0, 0)
    geometry.rotateX(-Math.PI / 2)
    return geometry
  }, [])

  useFrame((state) => {
    const t = motionEnabled ? state.clock.elapsedTime : 0
    BIRDS.forEach((bird, index) => {
      const group = groupRefs.current[index]
      if (!group) return
      const angle = bird.phase + bird.dir * t * bird.speed
      group.position.set(
        bird.center[0] + Math.cos(angle) * bird.radius,
        bird.height + Math.sin(t * 0.7 + bird.phase) * 0.6,
        bird.center[1] + Math.sin(angle) * bird.radius,
      )
      // Hadap mengikuti arah terbang tangensial orbitnya.
      group.rotation.y = -angle + (bird.dir < 0 ? Math.PI : 0)
      const flap = Math.sin(t * bird.flap + bird.phase) * 0.55
      const right = wingRefs.current[index * 2]
      const left = wingRefs.current[index * 2 + 1]
      if (right) right.rotation.z = flap
      if (left) left.rotation.z = -flap
    })
  })

  return (
    <group>
      {BIRDS.map((bird, index) => (
        <group
          key={bird.phase}
          ref={(node) => {
            groupRefs.current[index] = node
          }}
        >
          <mesh
            geometry={wingGeometryRight}
            ref={(node) => {
              wingRefs.current[index * 2] = node
            }}
          >
            <meshBasicMaterial color="#21312B" side={THREE.DoubleSide} />
          </mesh>
          <mesh
            geometry={wingGeometryLeft}
            ref={(node) => {
              wingRefs.current[index * 2 + 1] = node
            }}
          >
            <meshBasicMaterial color="#21312B" side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
