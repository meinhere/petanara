import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { attachTimeUniform, useTimeShader } from './motion'

/**
 * Air bergerak: bidang air dengan gelombang vertex halus (shader),
 * warna dangkal ke dalam menurut jarak dari pulau, kilau berjalan,
 * plus dua cincin buih pantai yang berdenyut pelan.
 */
export function AnimatedWater({
  motionEnabled,
  night,
}: {
  motionEnabled: boolean
  night: boolean
}) {
  const shaderRef = useTimeShader(motionEnabled)
  const foamOuter = useRef<THREE.MeshBasicMaterial>(null)
  const foamInner = useRef<THREE.MeshBasicMaterial>(null)
  const foamOuterMesh = useRef<THREE.Mesh>(null)

  const geometry = useMemo(() => {
    const plane = new THREE.PlaneGeometry(240, 240, 44, 44)
    plane.rotateX(-Math.PI / 2)
    return plane
  }, [])

  useFrame((state) => {
    if (!motionEnabled) return
    const t = state.clock.elapsedTime
    if (foamOuter.current) foamOuter.current.opacity = 0.26 + 0.12 * Math.sin(t * 0.8)
    if (foamInner.current) foamInner.current.opacity = 0.2 + 0.1 * Math.sin(t * 0.8 + 1.6)
    if (foamOuterMesh.current) {
      const scale = 1 + 0.008 * Math.sin(t * 0.8)
      foamOuterMesh.current.scale.set(scale, 1, scale)
    }
  })

  return (
    <group>
      <mesh key={night ? 'malam' : 'siang'} geometry={geometry} position={[0, 0, 0]}>
        <meshStandardMaterial
          color="#ffffff"
          roughness={0.4}
          metalness={0.05}
          flatShading
          customProgramCacheKey={() => 'petanara-water'}
          onBeforeCompile={(shader) => {
            attachTimeUniform(shaderRef, shader)
            shader.uniforms.uShallow = {
              value: new THREE.Color(night ? '#1d5a73' : '#3FA7C4'),
            }
            shader.uniforms.uDeep = { value: new THREE.Color(night ? '#0d3d55' : '#166B8F') }
            shader.vertexShader = shader.vertexShader
              .replace(
                '#include <common>',
                '#include <common>\nuniform float uTime;\nvarying vec3 vWorldPos;',
              )
              .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                transformed.y += sin(position.x * 0.22 + uTime * 0.9) * 0.07
                  + cos(position.z * 0.19 + uTime * 0.7) * 0.07
                  + sin((position.x + position.z) * 0.09 + uTime * 0.45) * 0.05;
                vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
              )
            shader.fragmentShader = shader.fragmentShader
              .replace(
                '#include <common>',
                '#include <common>\nuniform float uTime;\nuniform vec3 uShallow;\nuniform vec3 uDeep;\nvarying vec3 vWorldPos;',
              )
              .replace(
                '#include <color_fragment>',
                `#include <color_fragment>
                float distPulau = length(vWorldPos.xz);
                diffuseColor.rgb = mix(uShallow, uDeep, smoothstep(26.0, 85.0, distPulau));
                float kilau = sin(distPulau * 1.4 - uTime * 1.1 + sin(atan(vWorldPos.z, vWorldPos.x) * 6.0) * 0.6);
                diffuseColor.rgb += smoothstep(0.75, 1.0, kilau) * 0.05;`,
              )
          }}
        />
      </mesh>
      {/* Buih tepi pantai: cincin tipis berdenyut mengikuti garis pantai. */}
      <mesh ref={foamOuterMesh} position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[30.5, 33.6, 64]} />
        <meshBasicMaterial
          ref={foamOuter}
          color="#F7F0DE"
          transparent
          opacity={0.26}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[28.2, 30.4, 64]} />
        <meshBasicMaterial
          ref={foamInner}
          color="#FFFDF6"
          transparent
          opacity={0.2}
          depthWrite={false}
        />
      </mesh>
    </group>
  )
}
