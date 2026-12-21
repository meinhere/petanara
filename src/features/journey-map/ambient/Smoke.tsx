import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { STAGES } from '../../stage-wizard/stages'
import { heightAt, seededRandom } from '../terrain'
import { useTimeShader } from './motion'

/**
 * Asap cerobong rumah Kota Karakter: satu Points dengan siklus hidup
 * partikel dihitung di shader (naik, membesar, memudar, tertiup angin).
 */
export function Smoke({
  motionEnabled,
  narrow,
}: {
  motionEnabled: boolean
  narrow: boolean
}) {
  const shaderRef = useTimeShader(motionEnabled)

  const { geometry, material } = useMemo(() => {
    const kota = STAGES.find((stage) => stage.id === 'kota-karakter')
    const [kx, kz] = kota?.position ?? [2, 8]
    const ky = heightAt(kx, kz)
    // Posisi cerobong mengikuti tiga rumah pertama di landmark Kota Karakter
    // (cerobong berada di puncak atap rumah, y sekitar +1.85).
    const origins: [number, number, number][] = [
      [kx - 1.7, ky + 1.85, kz + 0.6],
      [kx + 1.6, ky + 1.85, kz - 0.4],
      [kx + 0.2, ky + 1.85, kz + 2.2],
    ]
    const perOrigin = narrow ? 9 : 18
    const random = seededRandom(777)
    const positions: number[] = []
    const seeds: number[] = []
    origins.forEach((origin) => {
      for (let i = 0; i < perOrigin; i++) {
        positions.push(origin[0], origin[1], origin[2])
        seeds.push(random())
      }
    })
    const bufferGeometry = new THREE.BufferGeometry()
    bufferGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    bufferGeometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1))

    const shaderMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          float life = fract(uTime * 0.12 + aSeed);
          vec3 pos = position;
          pos.y += life * 3.2;
          pos.x += sin(aSeed * 40.0 + uTime * 0.7) * 0.25 * life + life * life * 0.9;
          pos.z += cos(aSeed * 31.0 + uTime * 0.5) * 0.18 * life;
          vAlpha = (1.0 - life) * 0.34 * smoothstep(0.0, 0.15, life);
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = mix(7.0, 30.0, life) * (60.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float alpha = vAlpha * smoothstep(0.5, 0.15, d);
          gl_FragColor = vec4(0.93, 0.91, 0.85, alpha);
        }
      `,
    })
    return { geometry: bufferGeometry, material: shaderMaterial }
  }, [narrow])

  // Daftarkan uniform material ini ke pembaruan waktu bersama.
  useEffect(() => {
    shaderRef.current = material as unknown as typeof shaderRef.current
  }, [material, shaderRef])

  if (!motionEnabled) return null
  return <points geometry={geometry} material={material} frustumCulled={false} />
}
