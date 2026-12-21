import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { STAGES } from '../../stage-wizard/stages'
import { heightAt, seededRandom } from '../terrain'
import { useTimeShader } from './motion'

/**
 * Daun jatuh sesekali di Hutan Scene: satu Points dengan siklus hidup
 * di shader (jatuh berputar pelan dari tajuk, memudar di tanah).
 */
export function Leaves({
  motionEnabled,
  narrow,
}: {
  motionEnabled: boolean
  narrow: boolean
}) {
  const shaderRef = useTimeShader(motionEnabled)

  const { geometry, material } = useMemo(() => {
    const hutan = STAGES.find((stage) => stage.id === 'hutan-scene')
    const [hx, hz] = hutan?.position ?? [-6, 2]
    const hy = heightAt(hx, hz)
    // Tajuk pohon landmark Hutan Scene (offset mengikuti IslandScene).
    const origins: [number, number, number][] = [
      [-1.8, 0.8],
      [1.5, -0.6],
      [0.4, 2.1],
      [-0.8, -2.0],
      [2.2, 1.6],
    ].map(([dx, dz]) => [hx + (dx ?? 0), hy + 3.1, hz + (dz ?? 0)])
    const perOrigin = narrow ? 3 : 5
    const random = seededRandom(31337)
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
        varying float vSeed;
        void main() {
          float life = fract(uTime * 0.07 + aSeed);
          vec3 pos = position;
          pos.y -= life * 2.9;
          pos.x += sin(aSeed * 30.0 + uTime * 0.9 + life * 6.0) * 0.45;
          pos.z += cos(aSeed * 23.0 + uTime * 0.7 + life * 5.0) * 0.35;
          vAlpha = sin(life * 3.14159) * 0.9;
          vSeed = aSeed;
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = 5.0 * (60.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        varying float vSeed;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p * vec2(1.0, 1.7));
          float alpha = vAlpha * smoothstep(0.5, 0.2, d);
          vec3 warna = mix(vec3(0.24, 0.49, 0.30), vec3(0.83, 0.62, 0.26), step(0.6, vSeed));
          gl_FragColor = vec4(warna, alpha);
        }
      `,
    })
    return { geometry: bufferGeometry, material: shaderMaterial }
  }, [narrow])

  useEffect(() => {
    shaderRef.current = material as unknown as typeof shaderRef.current
  }, [material, shaderRef])

  if (!motionEnabled) return null
  return <points geometry={geometry} material={material} frustumCulled={false} />
}
