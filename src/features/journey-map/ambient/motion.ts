import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as THREE from 'three'

export interface TimeShader {
  uniforms: { uTime: { value: number } }
}

/**
 * Uniform waktu untuk shader ambient. Diperbarui lewat ref di useFrame
 * (tanpa setState per frame); saat reduced-motion waktunya membeku di 0
 * sehingga scene menjadi statis.
 */
export function useTimeShader(reducedMotion: boolean) {
  const shaderRef = useRef<TimeShader | null>(null)
  useFrame((state) => {
    if (shaderRef.current) {
      shaderRef.current.uniforms.uTime.value = reducedMotion ? 0 : state.clock.elapsedTime
    }
  })
  return shaderRef
}

/** Pasang uniform uTime ke shader material dan simpan referensinya. */
export function attachTimeUniform(
  shaderRef: React.MutableRefObject<TimeShader | null>,
  shader: THREE.WebGLProgramParametersWithUniforms,
) {
  shader.uniforms.uTime = { value: 0 }
  shaderRef.current = shader as unknown as TimeShader
}
