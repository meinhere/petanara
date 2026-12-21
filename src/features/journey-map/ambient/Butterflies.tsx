import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { STAGES } from '../../stage-wizard/stages'
import { heightAt } from '../terrain'

interface ButterflySpec {
  center: [number, number]
  phase: number
  speed: number
  color: string
}

/**
 * Kupu-kupu mengepak berkeliaran dekat Kota Karakter dan Hutan Scene.
 * Semua sayap dalam satu InstancedMesh (satu draw call): sayap kiri
 * memakai skala x negatif sebagai cermin sayap kanan.
 */
export function Butterflies({ motionEnabled }: { motionEnabled: boolean }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const prevPos = useRef<THREE.Vector3[]>([])

  const butterflies = useMemo<ButterflySpec[]>(() => {
    const kota = STAGES.find((stage) => stage.id === 'kota-karakter')?.position ?? [2, 8]
    const hutan = STAGES.find((stage) => stage.id === 'hutan-scene')?.position ?? [-6, 2]
    return [
      { center: [kota[0], kota[1]], phase: 0.7, speed: 0.32, color: '#e08a3c' },
      { center: [hutan[0], hutan[1]], phase: 2.9, speed: 0.27, color: '#3fb8a6' },
      { center: [kota[0] - 2, kota[1] + 2], phase: 5.1, speed: 0.38, color: '#e3b34c' },
    ]
  }, [])

  const wingGeometry = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(0.38, 0.3)
    geometry.translate(0.19, 0, 0)
    geometry.rotateX(-Math.PI / 2)
    return geometry
  }, [])

  useEffect(() => {
    const color = new THREE.Color()
    butterflies.forEach((butterfly, index) => {
      color.set(butterfly.color)
      meshRef.current?.setColorAt(index * 2, color)
      meshRef.current?.setColorAt(index * 2 + 1, color)
    })
    if (meshRef.current?.instanceColor) meshRef.current.instanceColor.needsUpdate = true
    prevPos.current = butterflies.map(() => new THREE.Vector3())
  }, [butterflies])

  useFrame((state) => {
    const mesh = meshRef.current
    if (!mesh) return
    const t = motionEnabled ? state.clock.elapsedTime : 0
    butterflies.forEach((butterfly, index) => {
      const [cx, cz] = butterfly.center
      const x = cx + Math.sin(t * butterfly.speed + butterfly.phase) * 2.7
      const z = cz + Math.sin(t * butterfly.speed * 1.4 + butterfly.phase * 1.7) * 2.3
      const y = heightAt(cx, cz) + 1.5 + Math.sin(t * 1.25 + butterfly.phase) * 0.35
      const prev = prevPos.current[index] ?? new THREE.Vector3(x, y, z)
      const heading = Math.atan2(z - prev.z, x - prev.x)
      prev.set(x, y, z)
      const flap = Math.sin(t * 13 + butterfly.phase) * 0.75
      // Sayap kanan.
      dummy.position.set(x, y, z)
      dummy.rotation.set(0, -heading, flap)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(index * 2, dummy.matrix)
      // Sayap kiri: cermin lewat skala x negatif.
      dummy.rotation.set(0, -heading, -flap)
      dummy.scale.set(-1, 1, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(index * 2 + 1, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh
      ref={meshRef}
      args={[wingGeometry, undefined, butterflies.length * 2]}
      frustumCulled={false}
    >
      <meshBasicMaterial side={THREE.DoubleSide} />
    </instancedMesh>
  )
}
