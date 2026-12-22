import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame } from '@react-three/fiber'
import type { BookCovers } from '../../lib/types'
import { bookColor } from '../../lib/cover'
import { coverTexture } from './bookTextures'

/**
 * Penampil buku 3D: kotak buku bertekstur sampul depan, belakang, dan
 * punggung unggahan pengguna (sisi halaman krem polos). Seret untuk
 * memutar, tombol untuk putar otomatis dan zoom — bekerja di HP.
 */

const PAGES_COLOR = '#f1e8d2'

function BookMesh({
  title,
  covers,
  rotation,
  autoRotate,
  zoom,
}: {
  title: string
  covers: BookCovers
  rotation: { x: number; y: number }
  autoRotate: boolean
  zoom: number
}) {
  const group = useRef<THREE.Group>(null)
  const spin = useRef(0)

  const materials = useMemo(() => {
    const spine = coverTexture(covers.spine, title, 'spine')
    const front = coverTexture(covers.front, title, 'front')
    const back = coverTexture(covers.back, title, 'back')
    const pages = new THREE.MeshStandardMaterial({
      color: PAGES_COLOR,
      roughness: 0.95,
    })
    const edge = new THREE.MeshStandardMaterial({
      color: bookColor(title),
      roughness: 0.85,
    })
    // Urutan sisi BoxGeometry: +x halaman, -x punggung, +y atas,
    // -y bawah, +z sampul depan, -z sampul belakang.
    return [
      pages,
      new THREE.MeshStandardMaterial({ map: spine, roughness: 0.85 }),
      pages,
      edge,
      new THREE.MeshStandardMaterial({ map: front, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ map: back, roughness: 0.8 }),
    ]
  }, [covers, title])

  useEffect(
    () => () => {
      for (const material of materials) {
        material.map?.dispose()
        material.dispose()
      }
    },
    [materials],
  )

  useFrame((_, delta) => {
    if (!group.current) return
    if (autoRotate) spin.current += delta * 0.7
    group.current.rotation.set(rotation.x, rotation.y + spin.current, 0)
    group.current.scale.setScalar(zoom)
  })

  return (
    <group ref={group}>
      <mesh material={materials}>
        <boxGeometry args={[1.55, 2.3, 0.34]} />
      </mesh>
      {/* Garis halaman halus di sisi terbuka. */}
      <mesh position={[0.79, 0, 0]}>
        <boxGeometry args={[0.02, 2.18, 0.3]} />
        <meshStandardMaterial color="#e3d5b8" roughness={1} />
      </mesh>
    </group>
  )
}

export default function BookViewer3D({
  title,
  covers,
}: {
  title: string
  covers: BookCovers
}) {
  const [rotation, setRotation] = useState({ x: 0.08, y: -0.55 })
  const [autoRotate, setAutoRotate] = useState(false)
  const [zoom, setZoom] = useState(1)
  const drag = useRef<{ x: number; y: number } | null>(null)

  return (
    <div className="book-viewer">
      <div
        className="book-viewer-canvas"
        data-testid="book-viewer-3d"
        role="img"
        aria-label={`Buku 3D ${title}. Seret untuk memutar dan melihat sampul depan, punggung, dan belakang.`}
        onPointerDown={(event) => {
          drag.current = { x: event.clientX, y: event.clientY }
          ;(event.target as HTMLElement).setPointerCapture?.(event.pointerId)
        }}
        onPointerMove={(event) => {
          if (!drag.current) return
          const dx = event.clientX - drag.current.x
          const dy = event.clientY - drag.current.y
          drag.current = { x: event.clientX, y: event.clientY }
          setRotation((current) => ({
            x: THREE.MathUtils.clamp(current.x + dy * 0.008, -0.9, 0.9),
            y: current.y + dx * 0.012,
          }))
        }}
        onPointerUp={() => {
          drag.current = null
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
      >
        <Canvas dpr={[1, 2]} camera={{ fov: 40, position: [0, 0.4, 5.4] }}>
          <color attach="background" args={['#17333a']} />
          <hemisphereLight args={['#eaf6ff', '#5c6b62', 0.9]} />
          <directionalLight position={[4, 6, 6]} intensity={1.6} color="#fff2d8" />
          <directionalLight position={[-5, 2, -4]} intensity={0.5} />
          <BookMesh
            title={title}
            covers={covers}
            rotation={rotation}
            autoRotate={autoRotate}
            zoom={zoom}
          />
        </Canvas>
      </div>
      <div className="book-viewer-controls">
        <button
          type="button"
          className="btn btn-secondary"
          aria-pressed={autoRotate}
          onClick={() => setAutoRotate((value) => !value)}
        >
          {autoRotate ? 'Berhenti memutar' : 'Putar otomatis'}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          aria-label="Perkecil buku"
          onClick={() => setZoom((value) => Math.max(0.7, value - 0.15))}
        >
          −
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          aria-label="Perbesar buku"
          onClick={() => setZoom((value) => Math.min(1.45, value + 0.15))}
        >
          +
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setRotation({ x: 0.08, y: -0.55 })}
        >
          Lihat depan
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setRotation({ x: 0.08, y: Math.PI - 0.55 })}
        >
          Lihat belakang
        </button>
      </div>
      <p className="book-viewer-hint">Seret buku untuk memutarnya.</p>
    </div>
  )
}
