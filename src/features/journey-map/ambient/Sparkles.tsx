import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { STAGES } from '../../stage-wizard/stages'
import { heightAt, seededRandom } from '../terrain'
import { useTimeShader } from './motion'

/** Percikan emas kecil yang berkelip sesekali di sekitar kristal Cermin Revisi. */
export function Sparkles({
  motionEnabled,
  narrow,
}: {
  motionEnabled: boolean
  narrow: boolean
}) {
  const shaderRef = useTimeShader(motionEnabled)

  const { geometry, material } = useMemo(() => {
    const cermin = STAGES.find((stage) => stage.id === 'cermin-revisi')
    const [cx, cz] = cermin?.position ?? [-11, 9]
    const cy = heightAt(cx, cz) + 1.5
    const count = narrow ? 9 : 16
    const random = seededRandom(4242)
    const positions: number[] = []
    const seeds: number[] = []
    for (let i = 0; i < count; i++) {
      positions.push(
        cx + (random() - 0.5) * 2.4,
        cy + (random() - 0.5) * 1.8,
        cz + (random() - 0.5) * 2.4,
      )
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
          pos.y += sin(uTime * 0.8 + aSeed * 20.0) * 0.15;
          float twinkle = 0.5 + 0.5 * sin(uTime * 2.2 + aSeed * 40.0);
          vAlpha = pow(twinkle, 3.0) * 0.9;
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = (3.0 + twinkle * 3.0) * (60.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float alpha = vAlpha * smoothstep(0.5, 0.05, d);
          gl_FragColor = vec4(0.89, 0.70, 0.30, alpha);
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
