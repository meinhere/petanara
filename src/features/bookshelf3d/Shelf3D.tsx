import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, type ThreeEvent } from '@react-three/fiber'
import type { LocalBookSummary } from '../../lib/repository'
import { bookColor } from '../../lib/cover'
import { coverTexture } from './bookTextures'

/**
 * Rak buku 3D: rak kayu low-poly berisi satu buku per proyek lokal.
 * Punggung menampilkan sampul punggung unggahan atau judul pada warna
 * khas buku; buku aktif tertarik keluar. Klik buku non-aktif untuk
 * berpindah lewat jalur aman yang sama dengan rak 2D.
 */

const BOOKS_PER_SHELF = 6
const MAX_shelfWidth = 7.6

function bookWidth(book: LocalBookSummary): number {
  // Buku lebih tebal seiring kata, dibatasi agar rak tetap rapi.
  return Math.min(0.78, 0.42 + book.wordCount / 9000)
}

function ShelfBook({
  book,
  position,
  onOpen,
}: {
  book: LocalBookSummary
  position: [number, number, number]
  onOpen: (id: string) => void
}) {
  const width = bookWidth(book)
  const materials = useMemo(() => {
    const spine = coverTexture(book.coverSpine, book.title, 'spine')
    const side = new THREE.MeshStandardMaterial({
      color: bookColor(book.title),
      roughness: 0.85,
    })
    const pages = new THREE.MeshStandardMaterial({
      color: '#f1e8d2',
      roughness: 0.95,
    })
    // +z menghadap pembaca: itulah punggung buku di rak.
    return [
      side,
      side,
      pages,
      side,
      new THREE.MeshStandardMaterial({ map: spine, roughness: 0.85 }),
      side,
    ]
  }, [book.coverSpine, book.title])

  useEffect(
    () => () => {
      for (const material of materials) {
        material.map?.dispose()
        material.dispose()
      }
    },
    [materials],
  )

  return (
    <group
      position={[position[0], position[1], position[2] + (book.active ? 0.55 : 0)]}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        event.stopPropagation()
        if (!book.active) onOpen(book.id)
      }}
    >
      <mesh material={materials}>
        <boxGeometry args={[width, 2.25, 1.55]} />
      </mesh>
      {book.active && (
        <mesh position={[0, 1.32, 0.8]} rotation-x={-Math.PI / 2}>
          <torusGeometry args={[0.34, 0.055, 8, 24]} />
          <meshStandardMaterial
            color="#e3b34c"
            emissive="#e3b34c"
            emissiveIntensity={0.8}
            flatShading
          />
        </mesh>
      )}
    </group>
  )
}

function ShelfScene({
  books,
  onOpen,
}: {
  books: LocalBookSummary[]
  onOpen: (id: string) => void
}) {
  const rows = Math.max(1, Math.ceil(books.length / BOOKS_PER_SHELF))
  const placed = useMemo(() => {
    const result: { book: LocalBookSummary; position: [number, number, number] }[] =
      []
    for (let row = 0; row < rows; row += 1) {
      const rowBooks = books.slice(row * BOOKS_PER_SHELF, (row + 1) * BOOKS_PER_SHELF)
      const totalWidth =
        rowBooks.reduce((sum, book) => sum + bookWidth(book), 0) +
        Math.max(0, rowBooks.length - 1) * 0.14
      let x = -totalWidth / 2
      const y = (rows - 1 - row) * 2.85 - ((rows - 1) * 2.85) / 2
      for (const book of rowBooks) {
        const width = bookWidth(book)
        result.push({ book, position: [x + width / 2, y, 0] })
        x += width + 0.14
      }
    }
    return result
  }, [books, rows])

  const widestRow = Math.max(
    ...Array.from({ length: rows }, (_, row) => {
      const rowBooks = books.slice(row * BOOKS_PER_SHELF, (row + 1) * BOOKS_PER_SHELF)
      return (
        rowBooks.reduce((sum, book) => sum + bookWidth(book), 0) +
        Math.max(0, rowBooks.length - 1) * 0.14
      )
    }),
  )
  const shelfWidth = Math.min(MAX_shelfWidth, Math.max(3.4, widestRow + 1.4))
  const shelfYs = Array.from({ length: rows }, (_, row) => {
    const y = (rows - 1 - row) * 2.85 - ((rows - 1) * 2.85) / 2
    return y - 1.22
  })
  const frameHeight = rows * 2.85 + 0.5

  return (
    <group>
      {/* Rangka rak kayu */}
      {[-shelfWidth / 2, shelfWidth / 2].map((x) => (
        <mesh key={x} position={[x, 0, -0.1]}>
          <boxGeometry args={[0.28, frameHeight, 1.9]} />
          <meshStandardMaterial color="#7a5a3d" flatShading roughness={1} />
        </mesh>
      ))}
      <mesh position={[0, frameHeight / 2, -0.1]}>
        <boxGeometry args={[shelfWidth + 0.3, 0.28, 1.9]} />
        <meshStandardMaterial color="#8a6844" flatShading roughness={1} />
      </mesh>
      <mesh position={[0, 0, -0.95]}>
        <boxGeometry args={[shelfWidth, frameHeight, 0.12]} />
        <meshStandardMaterial color="#5d4630" flatShading roughness={1} />
      </mesh>
      {shelfYs.map((y) => (
        <mesh key={y} position={[0, y, -0.05]}>
          <boxGeometry args={[shelfWidth, 0.2, 1.85]} />
          <meshStandardMaterial color="#8a6844" flatShading roughness={1} />
        </mesh>
      ))}
      {placed.map(({ book, position }) => (
        <ShelfBook key={book.id} book={book} position={position} onOpen={onOpen} />
      ))}
    </group>
  )
}

export default function Shelf3D({
  books,
  busy,
  onOpen,
}: {
  books: LocalBookSummary[]
  busy: boolean
  onOpen: (id: string) => void
}) {
  const rows = Math.max(1, Math.ceil(books.length / BOOKS_PER_SHELF))
  const cameraZ = 6.4 + (rows - 1) * 2.6
  const wrapRef = useRef<HTMLDivElement>(null)

  return (
    <div className="shelf-3d" ref={wrapRef}>
      <div
        className="shelf-3d-canvas"
        data-testid="shelf-3d"
        role="img"
        aria-label="Rak buku 3D. Klik buku untuk membukanya; buku aktif tertarik keluar dengan cincin emas."
      >
        <Canvas dpr={[1, 2]} camera={{ fov: 42, position: [0, 0.6, cameraZ] }}>
          <color attach="background" args={['#17333a']} />
          <hemisphereLight args={['#eaf6ff', '#5c6b62', 0.9]} />
          <directionalLight position={[5, 8, 7]} intensity={1.6} color="#fff2d8" />
          <ShelfScene books={books} onOpen={onOpen} />
        </Canvas>
      </div>
      {/* Chip judul: jalur sentuh/aksesibel yang sama dengan klik buku 3D. */}
      <div className="shelf-3d-chips">
        {books.map((book) => (
          <button
            key={book.id}
            type="button"
            className={`shelf-3d-chip${book.active ? ' shelf-3d-chip-active' : ''}`}
            disabled={busy || book.active}
            aria-current={book.active ? 'true' : undefined}
            onClick={() => onOpen(book.id)}
          >
            {book.active ? `Sedang dibuka: ${book.title}` : `Buka ${book.title}`}
          </button>
        ))}
      </div>
    </div>
  )
}
