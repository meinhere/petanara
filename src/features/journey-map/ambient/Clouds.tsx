import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useAppStore } from '../../../lib/store'
import { heightAt, seededRandom } from '../terrain'

interface Puff {
  cloud: number
  offset: THREE.Vector3
  scale: THREE.Vector3
}

interface Cloud {
  x0: number
  y: number
  z: number
  speed: number
  shadowScale: [number, number]
}

/**
 * Awan low-poly melayang: semua gumpalan dalam satu InstancedMesh
 * (satu draw call), pusat awan bergerak dan wrap-around di tepi langit.
 * Bayangan elips transparan di permukaan mengikuti tiap awan (satu
 * InstancedMesh lagi) agar gerakan langit terbaca juga di tanah/air.
 */
export function Clouds({
  motionEnabled,
  narrow,
}: {
  motionEnabled: boolean
  narrow: boolean
}) {
  const theme = useAppStore((state) => state.theme)
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const shadowRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const shadowGeometry = useMemo(() => {
    const geometry = new THREE.CircleGeometry(1, 20)
    geometry.rotateX(-Math.PI / 2)
    return geometry
  }, [])

  const { clouds, puffs } = useMemo(() => {
    const random = seededRandom(20261221)
    const cloudCount = narrow ? 4 : 7
    const cloudList: Cloud[] = []
    const puffList: Puff[] = []
    for (let c = 0; c < cloudCount; c++) {
      cloudList.push({
        x0: -60 + random() * 120,
        y: 17 + random() * 8,
        z: -34 + random() * 58,
        speed: 0.5 + random() * 0.6,
        shadowScale: [4.6 + random() * 2.4, 2.6 + random() * 1.4],
      })
      const puffCount = 3 + Math.floor(random() * 3)
      for (let p = 0; p < puffCount; p++) {
        puffList.push({
          cloud: c,
          offset: new THREE.Vector3(
            (random() - 0.5) * 4.4,
            (random() - 0.5) * 0.8,
            (random() - 0.5) * 2,
          ),
          scale: new THREE.Vector3(1.6 + random() * 1.8, 0.7 + random() * 0.5, 1.2 + random() * 1),
        })
      }
    }
    return { clouds: cloudList, puffs: puffList }
  }, [narrow])

  useFrame((state) => {
    const mesh = meshRef.current
    if (!mesh) return
    const t = motionEnabled ? state.clock.elapsedTime : 0
    const span = 140
    const cloudX = clouds.map(
      (cloud) => (((cloud.x0 + t * cloud.speed + span / 2) % span) + span) % span - span / 2,
    )
    puffs.forEach((puff, index) => {
      const cloud = clouds[puff.cloud]
      if (!cloud) return
      dummy.position.set(
        (cloudX[puff.cloud] ?? 0) + puff.offset.x,
        cloud.y + puff.offset.y,
        cloud.z + puff.offset.z,
      )
      dummy.scale.copy(puff.scale)
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      mesh.setMatrixAt(index, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true

    const shadow = shadowRef.current
    if (shadow) {
      clouds.forEach((cloud, index) => {
        // Bayangan digeser melawan arah matahari (28,42,18) dan menempel
        // sedikit di atas permukaan agar tidak tenggelam di lereng.
        const sx = (cloudX[index] ?? 0) - cloud.y * 0.5
        const sz = cloud.z - cloud.y * 0.3
        dummy.position.set(sx, Math.max(0.18, heightAt(sx, sz) + 0.18), sz)
        dummy.scale.set(cloud.shadowScale[0], 1, cloud.shadowScale[1])
        dummy.rotation.set(0, 0, 0)
        dummy.updateMatrix()
        shadow.setMatrixAt(index, dummy.matrix)
      })
      shadow.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group>
      <instancedMesh
        key={puffs.length}
        ref={meshRef}
        args={[undefined, undefined, puffs.length]}
        frustumCulled={false}
      >
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color={theme === 'night' ? '#8FA6B0' : '#FFFDF6'}
          roughness={1}
          flatShading
          transparent
          opacity={0.94}
        />
      </instancedMesh>
      <instancedMesh
        key={`bayangan-${clouds.length}`}
        ref={shadowRef}
        args={[shadowGeometry, undefined, clouds.length]}
        frustumCulled={false}
      >
        <meshBasicMaterial
          color="#083f4a"
          transparent
          opacity={theme === 'night' ? 0.12 : 0.16}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  )
}
