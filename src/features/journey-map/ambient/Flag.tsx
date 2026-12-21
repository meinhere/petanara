import { useMemo } from 'react'
import * as THREE from 'three'
import { attachTimeUniform, useTimeShader } from './motion'

interface FlagProps {
  reducedMotion: boolean
  position: [number, number, number]
  size: [number, number]
  color: string
  /** 'side': berkibar dari tiang di sisi kiri. 'top': menggantung dari palang atas. */
  anchor: 'side' | 'top'
  rotationY?: number
}

/** Bendera/panji berombak: bidang tersegmentasi dengan gelombang vertex di shader. */
export function Flag({ reducedMotion, position, size, color, anchor, rotationY = 0 }: FlagProps) {
  const shaderRef = useTimeShader(reducedMotion)
  const [width, height] = size

  const geometry = useMemo(() => new THREE.PlaneGeometry(width, height, 10, 4), [width, height])

  return (
    <mesh geometry={geometry} position={position} rotation={[0, rotationY, 0]}>
      <meshStandardMaterial
        color={color}
        side={THREE.DoubleSide}
        roughness={0.85}
        customProgramCacheKey={() => `petanara-flag-${anchor}`}
        onBeforeCompile={(shader) => {
          attachTimeUniform(shaderRef, shader)
          const weight =
            anchor === 'side'
              ? `((position.x / ${width.toFixed(2)}) + 0.5)`
              : `(0.5 - (position.y / ${height.toFixed(2)}))`
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uTime;')
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
              float bobotKibar = ${weight};
              transformed.z += sin(position.x * 5.0 - uTime * 7.0) * 0.07 * bobotKibar
                + sin(position.y * 3.0 - uTime * 5.0) * 0.03 * bobotKibar;`,
            )
        }}
      />
    </mesh>
  )
}
