import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { heightAt, seededRandom } from '../terrain'
import { useTimeShader } from './motion'

/**
 * Kunang-kunang Atlas Malam: titik cahaya hangat melayang dan berkelip
 * di atas vegetasi pulau. Satu Points; saat gerakan mati waktunya beku
 * sehingga titik-titiknya diam (tetap terlihat sebagai cahaya statis).
 */
export function Fireflies({
  motionEnabled,
  narrow,
}: {
  motionEnabled: boolean
  narrow: boolean
}) {
  const shaderRef = useTimeShader(motionEnabled)

  const { geometry, material } = useMemo(() => {
    const random = seededRandom(20261222)
    const count = narrow ? 26 : 44
    const positions: number[] = []
    const seeds: number[] = []
    let guard = 0
    while (seeds.length < count && guard < count * 40) {
      guard++
      const angle = random() * Math.PI * 2
      const radius = 5 + random() * 21
      const x = Math.cos(angle) * radius
      const z = Math.sin(angle) * radius
      const h = heightAt(x, z)
      if (h < 0.45 || h > 5) continue
      positions.push(x, h + 0.8 + random() * 1.7, z)
      seeds.push(random())
    }
    const bufferGeometry = new THREE.BufferGeometry()
    bufferGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    bufferGeometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1))

    const shaderMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          vec3 pos = position;
          pos.x += sin(uTime * 0.35 + aSeed * 40.0) * 0.7;
          pos.y += sin(uTime * 0.55 + aSeed * 27.0) * 0.3;
          pos.z += cos(uTime * 0.3 + aSeed * 33.0) * 0.7;
          float twinkle = 0.5 + 0.5 * sin(uTime * 1.6 + aSeed * 50.0);
          vAlpha = 0.25 + pow(twinkle, 2.0) * 0.85;
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = (2.6 + twinkle * 2.2) * (60.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float alpha = vAlpha * smoothstep(0.5, 0.05, d);
          gl_FragColor = vec4(1.0, 0.85, 0.45, alpha);
        }
      `,
    })
    return { geometry: bufferGeometry, material: shaderMaterial }
  }, [narrow])

  useEffect(() => {
    shaderRef.current = material as unknown as typeof shaderRef.current
  }, [material, shaderRef])

  return <points geometry={geometry} material={material} frustumCulled={false} />
}
