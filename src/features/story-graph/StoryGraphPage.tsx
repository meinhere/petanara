import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useAppStore, useMotionEnabled } from '../../lib/store'
import { useMediaQuery } from '../../lib/useMediaQuery'
import {
  connectCandidates,
  edgesOfNode,
  highlightSet,
  isTidyLayout,
  PROFILE_FIELDS,
  PROFILE_GROUPS,
  searchNodes,
  STORY_EDGE_KINDS,
  STORY_EDGE_LABELS,
  STORY_NODE_KINDS,
  STORY_NODE_LABELS,
  tidyStoryGraph,
  visibleNodes,
  type ProfileFieldDef,
} from '../../lib/storyGraph'
import type { StoryEdgeKind, StoryNode, StoryNodeKind } from '../../lib/types'
import {
  BackIcon,
  CloseIcon,
  InfoIcon,
  ListIcon,
  MinusIcon,
  PlusIcon,
  TrashIcon,
} from '../../components/icons'

const NODE_W = 176
const NODE_H = 58
const TIDY_ANIMATION_MS = 400

const KIND_ICON: Record<StoryNodeKind, string> = {
  tokoh: '◉',
  tempat: '⌂',
  faksi: '⚑',
  tujuan: '◎',
  halangan: '⛔',
}

interface Transform {
  x: number
  y: number
  k: number
}

type DragState =
  | { type: 'pan'; startX: number; startY: number; orig: Transform }
  | { type: 'node'; id: string; startX: number; startY: number; origX: number; origY: number; moved: boolean }
  | { type: 'connect'; from: string; x: number; y: number }
  | { type: 'pinch'; dist: number; orig: Transform; midX: number; midY: number }
  | null

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/**
 * Layar Peta Cerita: kanvas graph 2D (SVG buatan sendiri, tanpa
 * dependensi dan tanpa three.js). Geser latar untuk pan, roda tetikus
 * atau cubit dua jari untuk zoom, seret simpul untuk memindah (posisi
 * tersimpan saat seret selesai), seret titik tepi simpul ke simpul lain
 * untuk menghubungkan — jalur tombol "Hubungkan ke…" selalu tersedia
 * di kaki kartu profil untuk sentuh yang presisi. Tombol "Rapikan
 * peta" menata ulang semua simpul jadi kolom per jenis (konfirmasi
 * dua langkah), hanya posisi yang berubah.
 */
export default function StoryGraphPage() {
  const project = useAppStore((state) => state.data.project)
  const closeStoryGraph = useAppStore((state) => state.closeStoryGraph)
  const addGraphNode = useAppStore((state) => state.addGraphNode)
  const updateGraphNode = useAppStore((state) => state.updateGraphNode)
  const addGraphEdge = useAppStore((state) => state.addGraphEdge)
  const tidyGraph = useAppStore((state) => state.tidyGraph)
  const motionEnabled = useMotionEnabled()

  const graph = project.storyGraph
  const [transform, setTransform] = useState<Transform>(() => ({ x: 30, y: 24, k: typeof window !== 'undefined' && window.innerWidth < 760 ? 0.62 : 0.85 }))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Riwayat simpul terakhir disentuh dalam sesi ini (bukan data proyek):
  // memberi jalan pintas di pemilih "Hubungkan ke…".
  const [recentIds, setRecentIds] = useState<string[]>([])
  const selectNode = (id: string | null) => {
    setSelectedId(id)
    if (id) setRecentIds((prev) => [id, ...prev.filter((x) => x !== id)].slice(0, 12))
  }
  const [filterKinds, setFilterKinds] = useState<Set<StoryNodeKind>>(new Set())
  const [query, setQuery] = useState('')
  const [newKind, setNewKind] = useState<StoryNodeKind>('tokoh')
  const [newName, setNewName] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [infoOpen, setInfoOpen] = useState(false)
  // Modal daftar interaksi hanya untuk mobile; desktop cukup petunjuk
  // ringkas melayang di atas kanvas (tanpa footer, ruang peta penuh).
  const isMobile = useMediaQuery('(max-width: 760px)')
  // Posisi simpul selama seret: lokal dulu, disimpan sekali saat lepas.
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null)
  const [connectLine, setConnectLine] = useState<{ from: string; x: number; y: number } | null>(null)
  // Konfirmasi dua langkah Rapikan + posisi perantara selama animasi.
  const [confirmTidy, setConfirmTidy] = useState(false)
  const [animPos, setAnimPos] = useState<Record<string, { x: number; y: number }> | null>(null)

  const svgRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<DragState>(null)
  const pointersRef = useRef(new Map<number, { x: number; y: number }>())
  const tidyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const animFrameRef = useRef<number | null>(null)

  const shown = useMemo(() => visibleNodes(graph, filterKinds), [graph, filterKinds])
  const shownIds = useMemo(() => new Set(shown.map((n) => n.id)), [shown])
  const highlight = useMemo(() => highlightSet(graph, selectedId), [graph, selectedId])
  const selected = graph.nodes.find((n) => n.id === selectedId) ?? null
  const results = useMemo(() => searchNodes(graph, query).slice(0, 8), [graph, query])

  const nodePos = (node: StoryNode) =>
    animPos?.[node.id] ?? (dragPos && dragPos.id === node.id ? dragPos : node)

  useEffect(() => {
    if (!infoOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setInfoOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [infoOpen])

  // Modal info khusus mobile: bila layar melebar ke desktop saat
  // modal terbuka, tutup — desktop memakai petunjuk ringkas.
  const [wasMobile, setWasMobile] = useState(isMobile)
  if (wasMobile !== isMobile) {
    setWasMobile(isMobile)
    if (!isMobile) setInfoOpen(false)
  }

  const cancelTidyAnimation = () => {
    if (animFrameRef.current !== null) cancelAnimationFrame(animFrameRef.current)
    animFrameRef.current = null
    setAnimPos(null)
  }

  useEffect(
    () => () => {
      if (tidyTimerRef.current) clearTimeout(tidyTimerRef.current)
      if (animFrameRef.current !== null) cancelAnimationFrame(animFrameRef.current)
    },
    [],
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (confirmTidy) setConfirmTidy(false)
      else if (selectedId) setSelectedId(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmTidy, selectedId])

  const toWorld = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return {
      x: (clientX - rect.left - transform.x) / transform.k,
      y: (clientY - rect.top - transform.y) / transform.k,
    }
  }

  const centerOn = (node: StoryNode) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return
    setTransform((t) => ({
      ...t,
      x: rect.width / 2 - node.x * t.k,
      y: rect.height / 2 - node.y * t.k,
    }))
    selectNode(node.id)
  }

  /** Pas-kan pandangan ke semua posisi tujuan setelah rapikan. */
  const fitToPositions = (positions: { x: number; y: number }[]) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || positions.length === 0) return
    const pad = 56
    const minX = Math.min(...positions.map((p) => p.x)) - NODE_W / 2 - pad
    const maxX = Math.max(...positions.map((p) => p.x)) + NODE_W / 2 + pad
    const minY = Math.min(...positions.map((p) => p.y)) - NODE_H / 2 - pad
    const maxY = Math.max(...positions.map((p) => p.y)) + NODE_H / 2 + pad
    // Di HP kartu profil jadi bottom sheet: pas-kan ke area di atasnya.
    const visibleHeight =
      window.innerWidth <= 760 && selectedId ? rect.height * 0.42 : rect.height
    const fitK = Math.min(rect.width / (maxX - minX), visibleHeight / (maxY - minY))
    // Lantai zoom agar label tetap terbaca pada peta besar/HP; bila
    // lantai ini aktif, pandangan berjangkar ke kolom pertama (kiri
    // atas) mengikuti urutan baca, sisanya digeser pengguna.
    const floorK = window.innerWidth <= 760 ? 0.42 : 0.35
    const k = Math.min(1.05, Math.max(floorK, fitK))
    if (k > fitK) {
      setTransform({ k, x: 16 - minX * k, y: 16 - minY * k })
    } else {
      setTransform({
        k,
        x: rect.width / 2 - ((minX + maxX) / 2) * k,
        y: visibleHeight / 2 - ((minY + maxY) / 2) * k,
      })
    }
  }

  const handleTidy = () => {
    if (graph.nodes.length < 2) {
      setNotice('Tambahkan minimal dua simpul dulu, baru peta bisa dirapikan.')
      return
    }
    if (!confirmTidy) {
      if (isTidyLayout(graph)) {
        setNotice('Peta sudah rapi: kolom per jenis, urut nama. Tidak ada yang perlu diubah.')
        return
      }
      setConfirmTidy(true)
      setNotice(
        'Rapikan akan mengganti tata letak manualmu jadi kolom per jenis (tokoh, faksi, tempat, tujuan, halangan). Isi, nama, dan garis tidak berubah. Klik “Ya, rapikan” untuk lanjut.',
      )
      if (tidyTimerRef.current) clearTimeout(tidyTimerRef.current)
      tidyTimerRef.current = setTimeout(() => setConfirmTidy(false), 6000)
      return
    }
    if (tidyTimerRef.current) clearTimeout(tidyTimerRef.current)
    setConfirmTidy(false)
    const targets = tidyStoryGraph(graph).nodes
    const starts = new Map(graph.nodes.map((node) => [node.id, { ...nodePos(node) }]))
    // Satu update batch ke store (jalur simpan/sinkron yang sama
    // dengan seret manual); animasi di bawah hanya tampilan.
    tidyGraph()
    fitToPositions(targets)
    setNotice('Peta dirapikan: kolom per jenis, dalam kolom urut nama. Isi dan garis tetap utuh.')
    if (!motionEnabled) {
      cancelTidyAnimation()
      return
    }
    let startedAt: number | null = null
    const step = (now: number) => {
      startedAt ??= now
      const t = Math.min(1, (now - startedAt) / TIDY_ANIMATION_MS)
      const eased = 1 - Math.pow(1 - t, 3)
      if (t >= 1) {
        animFrameRef.current = null
        setAnimPos(null)
        return
      }
      const next: Record<string, { x: number; y: number }> = {}
      for (const target of targets) {
        const start = starts.get(target.id) ?? target
        next[target.id] = {
          x: start.x + (target.x - start.x) * eased,
          y: start.y + (target.y - start.y) * eased,
        }
      }
      setAnimPos(next)
      animFrameRef.current = requestAnimationFrame(step)
    }
    animFrameRef.current = requestAnimationFrame(step)
  }

  const handleAddNode = () => {
    const rect = svgRef.current?.getBoundingClientRect()
    const offset = (graph.nodes.length % 5) * 36
    const center = rect
      ? {
          x: (rect.width / 2 - transform.x) / transform.k + offset,
          y: (rect.height / 2 - transform.y) / transform.k + offset,
        }
      : undefined
    const id = addGraphNode(newKind, newName, center)
    if (!id) {
      setNotice('Peta sudah mencapai batas 300 simpul. Hapus simpul yang tidak terpakai dulu.')
      return
    }
    setNotice(null)
    setNewName('')
    selectNode(id)
  }

  const onPointerDown = (event: React.PointerEvent) => {
    cancelTidyAnimation()
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    ;(event.target as Element).setPointerCapture?.(event.pointerId)
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()]
      dragRef.current = {
        type: 'pinch',
        dist: Math.hypot(a!.x - b!.x, a!.y - b!.y),
        orig: transform,
        midX: (a!.x + b!.x) / 2,
        midY: (a!.y + b!.y) / 2,
      }
      return
    }
    // Latar kanvas: pan. Simpul/port menangani pointer-nya sendiri.
    dragRef.current = { type: 'pan', startX: event.clientX, startY: event.clientY, orig: transform }
  }

  const onPointerMove = (event: React.PointerEvent) => {
    if (!pointersRef.current.has(event.pointerId)) return
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const drag = dragRef.current
    if (!drag) return
    if (drag.type === 'pinch' && pointersRef.current.size >= 2) {
      const [a, b] = [...pointersRef.current.values()]
      const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y)
      const k = Math.min(2.5, Math.max(0.25, drag.orig.k * (dist / Math.max(1, drag.dist))))
      const rect = svgRef.current?.getBoundingClientRect()
      const midX = (a!.x + b!.x) / 2 - (rect?.left ?? 0)
      const midY = (a!.y + b!.y) / 2 - (rect?.top ?? 0)
      const origMidX = drag.midX - (rect?.left ?? 0)
      const origMidY = drag.midY - (rect?.top ?? 0)
      setTransform({
        k,
        x: midX - ((origMidX - drag.orig.x) / drag.orig.k) * k,
        y: midY - ((origMidY - drag.orig.y) / drag.orig.k) * k,
      })
      return
    }
    if (drag.type === 'pan') {
      setTransform({
        ...drag.orig,
        x: drag.orig.x + (event.clientX - drag.startX),
        y: drag.orig.y + (event.clientY - drag.startY),
      })
    } else if (drag.type === 'node') {
      const dx = (event.clientX - drag.startX) / transform.k
      const dy = (event.clientY - drag.startY) / transform.k
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
      setDragPos({ id: drag.id, x: drag.origX + dx, y: drag.origY + dy })
    } else if (drag.type === 'connect') {
      const world = toWorld(event.clientX, event.clientY)
      setConnectLine({ from: drag.from, x: world.x, y: world.y })
    }
  }

  const onPointerUp = (event: React.PointerEvent) => {
    pointersRef.current.delete(event.pointerId)
    const drag = dragRef.current
    if (pointersRef.current.size === 0) dragRef.current = null
    if (!drag) return
    if (drag.type === 'node') {
      if (drag.moved && dragPos) {
        updateGraphNode(drag.id, { x: Math.round(dragPos.x), y: Math.round(dragPos.y) })
      }
      setDragPos(null)
      selectNode(drag.id)
    } else if (drag.type === 'connect') {
      const world = toWorld(event.clientX, event.clientY)
      const target = shown.find((node) => {
        const pos = nodePos(node)
        return (
          node.id !== drag.from &&
          Math.abs(world.x - pos.x) <= NODE_W / 2 &&
          Math.abs(world.y - pos.y) <= NODE_H / 2 + 14
        )
      })
      setConnectLine(null)
      if (target) {
        const kind: StoryEdgeKind =
          target.kind === 'tujuan' ? 'tujuan' : target.kind === 'halangan' ? 'halangan' : 'hubungan'
        const edgeId = addGraphEdge(drag.from, target.id, kind, '')
        if (edgeId) {
          selectNode(drag.from)
          setNotice(`Terhubung ke ${target.name}. Beri label garisnya di kartu profil.`)
        }
      }
    }
  }

  const onWheel = (event: React.WheelEvent) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return
    const factor = event.deltaY < 0 ? 1.1 : 0.9
    const k = Math.min(2.5, Math.max(0.25, transform.k * factor))
    const px = event.clientX - rect.left
    const py = event.clientY - rect.top
    setTransform({
      k,
      x: px - ((px - transform.x) / transform.k) * k,
      y: py - ((py - transform.y) / transform.k) * k,
    })
  }

  const toggleFilter = (kind: StoryNodeKind) => {
    setFilterKinds((prev) => {
      const next = new Set(prev)
      if (next.has(kind)) next.delete(kind)
      else next.add(kind)
      return next
    })
  }

  return (
    <div className="story-graph-page">
      <header className="story-graph-head">
        <button type="button" className="btn btn-ghost story-graph-back" onClick={closeStoryGraph}>
          <BackIcon /> Kembali
        </button>
        <h1>Peta Cerita</h1>
        <span className="story-graph-count" role="status">
          {graph.nodes.length} simpul · {graph.edges.length} garis
        </span>
      </header>

      <div className="story-graph-toolbar">
        <div className="story-graph-toolbar-main">
          <div className="story-graph-search">
            <label className="visually-hidden" htmlFor="peta-cerita-cari">
              Cari simpul
            </label>
            <input
              id="peta-cerita-cari"
              className="input"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari tokoh, tempat, tujuan…"
            />
            {results.length > 0 && (
              <ul className="story-graph-results">
                {results.map((node) => (
                  <li key={node.id}>
                    <button
                      type="button"
                      onClick={() => {
                        centerOn(node)
                        setQuery('')
                      }}
                    >
                      {KIND_ICON[node.kind]} {node.name} — {STORY_NODE_LABELS[node.kind]}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="story-graph-add">
            <label className="visually-hidden" htmlFor="peta-cerita-jenis-baru">
              Jenis simpul baru
            </label>
            <select
              id="peta-cerita-jenis-baru"
              className="input"
              value={newKind}
              onChange={(event) => setNewKind(event.target.value as StoryNodeKind)}
            >
              {STORY_NODE_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {STORY_NODE_LABELS[kind]}
                </option>
              ))}
            </select>
            <label className="visually-hidden" htmlFor="peta-cerita-nama-baru">
              Nama simpul baru
            </label>
            <input
              id="peta-cerita-nama-baru"
              className="input"
              type="text"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleAddNode()
              }}
              placeholder={`Nama ${STORY_NODE_LABELS[newKind].toLowerCase()} baru`}
            />
            <button type="button" className="btn btn-secondary" onClick={handleAddNode}>
              <PlusIcon /> Tambah {STORY_NODE_LABELS[newKind]}
            </button>
          </div>
        </div>

        <div className="story-graph-toolbar-sub">
          <div className="story-graph-filters" role="group" aria-label="Filter jenis simpul">
            {STORY_NODE_KINDS.map((kind) => (
              <button
                key={kind}
                type="button"
                className={`chip chip-${kind}${filterKinds.has(kind) ? ' chip-active' : ''}`}
                aria-pressed={filterKinds.has(kind)}
                onClick={() => toggleFilter(kind)}
              >
                {KIND_ICON[kind]} {STORY_NODE_LABELS[kind]}
              </button>
            ))}
          </div>
          <div className="story-graph-actions">
            <button
              type="button"
              className={`btn ${confirmTidy ? 'btn-primary' : 'btn-secondary'} story-graph-tidy`}
              onClick={handleTidy}
              aria-describedby="peta-cerita-rapikan-petunjuk"
            >
              <ListIcon /> {confirmTidy ? 'Ya, rapikan' : 'Rapikan peta'}
            </button>
            <span id="peta-cerita-rapikan-petunjuk" className="visually-hidden">
              Menata ulang posisi semua simpul jadi kolom per jenis. Isi dan garis tidak berubah.
            </span>
            <span className="story-graph-zoom">
              <button
                type="button"
                className="btn btn-ghost story-graph-zoom-btn"
                aria-label="Perkecil peta"
                onClick={() => setTransform((t) => ({ ...t, k: Math.max(0.25, t.k * 0.85) }))}
              >
                <MinusIcon />
              </button>
              <button
                type="button"
                className="btn btn-ghost story-graph-zoom-btn"
                aria-label="Perbesar peta"
                onClick={() => setTransform((t) => ({ ...t, k: Math.min(2.5, t.k * 1.18) }))}
              >
                <PlusIcon />
              </button>
            </span>
          </div>
        </div>
      </div>

      {notice && (
        <p className="story-graph-notice" role="status">
          {notice}
        </p>
      )}

      <div className="story-graph-body">
        <div className="story-graph-canvas-wrap">
          {graph.nodes.length === 0 && (
            <div className="story-graph-empty">
              <p className="story-graph-empty-title">Peta masih kosong</p>
              <p>
                Tambahkan tokoh pertamamu lewat formulir di atas, atau isi karakter dan lokasi
                di tahap 2–3 — mereka akan muncul di sini otomatis. Setelah itu hubungkan
                tokoh ke tujuan dan halangannya dengan garis.
              </p>
            </div>
          )}
          <svg
            ref={svgRef}
            className="story-graph-canvas"
            role="application"
            aria-label="Kanvas Peta Cerita"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onWheel={onWheel}
          >
            <defs>
              <marker
                id="peta-cerita-panah"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" className="story-edge-arrow" />
              </marker>
            </defs>
            <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.k})`}>
              {graph.edges
                .filter((edge) => shownIds.has(edge.from) && shownIds.has(edge.to))
                .map((edge) => {
                  const from = graph.nodes.find((n) => n.id === edge.from)!
                  const to = graph.nodes.find((n) => n.id === edge.to)!
                  const a = nodePos(from)
                  const b = nodePos(to)
                  const dim = highlight !== null && !highlight.has(edge.id)
                  const midX = (a.x + b.x) / 2
                  const midY = (a.y + b.y) / 2
                  return (
                    <g key={edge.id} className={`story-edge story-edge-${edge.kind}${dim ? ' story-dim' : ''}`}>
                      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} markerEnd="url(#peta-cerita-panah)" />
                      {edge.label.trim() && (
                        <text x={midX} y={midY - 6} textAnchor="middle" className="story-edge-label">
                          {truncate(edge.label, 30)}
                        </text>
                      )}
                    </g>
                  )
                })}
              {connectLine &&
                (() => {
                  const from = graph.nodes.find((n) => n.id === connectLine.from)
                  if (!from) return null
                  const a = nodePos(from)
                  return (
                    <line
                      className="story-edge-connecting"
                      x1={a.x}
                      y1={a.y}
                      x2={connectLine.x}
                      y2={connectLine.y}
                    />
                  )
                })()}
              {shown.map((node) => {
                const pos = nodePos(node)
                const dim = highlight !== null && !highlight.has(node.id)
                const isSelected = node.id === selectedId
                return (
                  <g
                    key={node.id}
                    className={`story-node story-node-${node.kind}${dim ? ' story-dim' : ''}${isSelected ? ' story-node-selected' : ''}`}
                    transform={`translate(${pos.x - NODE_W / 2} ${pos.y - NODE_H / 2})`}
                    role="button"
                    aria-label={`${STORY_NODE_LABELS[node.kind]} ${node.name}`}
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        selectNode(node.id)
                      }
                    }}
                    onPointerDown={(event) => {
                      event.stopPropagation()
                      cancelTidyAnimation()
                      pointersRef.current.set(event.pointerId, {
                        x: event.clientX,
                        y: event.clientY,
                      })
                      ;(event.target as Element).setPointerCapture?.(event.pointerId)
                      dragRef.current = {
                        type: 'node',
                        id: node.id,
                        startX: event.clientX,
                        startY: event.clientY,
                        origX: node.x,
                        origY: node.y,
                        moved: false,
                      }
                    }}
                  >
                    <rect width={NODE_W} height={NODE_H} rx={12} />
                    <text x={14} y={24} className="story-node-kind">
                      {KIND_ICON[node.kind]} {STORY_NODE_LABELS[node.kind]}
                      {node.status ? ` · ${truncate(node.status, 12)}` : ''}
                    </text>
                    <text x={14} y={45} className="story-node-name">
                      {truncate(node.name || '(tanpa nama)', 18)}
                    </text>
                    <circle
                      className="story-node-port"
                      cx={NODE_W}
                      cy={NODE_H / 2}
                      r={11}
                      aria-label={`Seret untuk menghubungkan ${node.name}`}
                      onPointerDown={(event) => {
                        event.stopPropagation()
                        pointersRef.current.set(event.pointerId, {
                          x: event.clientX,
                          y: event.clientY,
                        })
                        ;(event.target as Element).setPointerCapture?.(event.pointerId)
                        dragRef.current = { type: 'connect', from: node.id, x: node.x, y: node.y }
                        setConnectLine({ from: node.id, x: node.x, y: node.y })
                      }}
                    />
                  </g>
                )
              })}
            </g>
          </svg>
          {!isMobile && (
            <p className="story-graph-hint">
              Klik simpul untuk profil · seret simpul untuk memindah · seret titik emas
              untuk menghubungkan · seret latar untuk menggeser · roda tetikus untuk zoom
            </p>
          )}
          {isMobile && (
            <button
              type="button"
              className="story-graph-info-btn"
              aria-label="Cara memakai Peta Cerita"
              aria-expanded={infoOpen}
              onClick={() => setInfoOpen(true)}
            >
              <InfoIcon />
            </button>
          )}
          {isMobile && infoOpen && (
            <div
              className="story-graph-info-backdrop"
              onClick={() => setInfoOpen(false)}
            >
              <div
                className="story-graph-info"
                role="dialog"
                aria-modal="true"
                aria-label="Cara memakai Peta Cerita"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="story-graph-info-head">
                  <strong>Cara memakai Peta Cerita</strong>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    aria-label="Tutup cara memakai Peta Cerita"
                    onClick={() => setInfoOpen(false)}
                  >
                    <CloseIcon />
                  </button>
                </div>
                <ul className="story-graph-info-list">
                  <li><strong>Ketuk/klik simpul</strong> — membuka kartu profilnya.</li>
                  <li><strong>Seret simpul</strong> — memindah posisinya (tersimpan saat dilepas).</li>
                  <li><strong>Seret titik emas di tepi simpul</strong> ke simpul lain — menghubungkan keduanya.</li>
                  <li><strong>Hubungkan ke…</strong> di kaki kartu — menghubungkan lewat daftar cari + filter, lebih presisi di HP.</li>
                  <li><strong>Seret latar kanvas</strong> — menggeser pandangan.</li>
                  <li><strong>Cubit dua jari atau roda tetikus</strong> — zoom; tombol +/− di toolbar juga bisa.</li>
                  <li><strong>Chip jenis di toolbar</strong> — menyaring simpul yang tampil.</li>
                  <li><strong>Kolom cari</strong> — melompat ke simpul berdasarkan nama.</li>
                  <li><strong>Rapikan peta</strong> — menata semua simpul jadi kolom per jenis.</li>
                  <li><strong>Enter/Spasi</strong> pada simpul terfokus — membuka kartunya lewat keyboard.</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {selected && (
          <NodeCard
            key={selected.id}
            node={selected}
            onClose={() => setSelectedId(null)}
            onSelectNode={selectNode}
            recentIds={recentIds}
          />
        )}
      </div>
    </div>
  )
}

/** Textarea yang tingginya mengikuti isi (dibatasi, lalu menggulir). */
function AutoTextarea({
  id,
  value,
  onChange,
  placeholder,
  rows,
  describedBy,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  rows: number
  describedBy?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(240, Math.max(el.scrollHeight, rows * 27 + 20))}px`
  }, [value, rows])
  return (
    <textarea
      ref={ref}
      id={id}
      className="input story-profile-input"
      rows={rows}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      aria-describedby={describedBy}
    />
  )
}

function ProfileField({
  node,
  field,
  onChange,
}: {
  node: StoryNode
  field: ProfileFieldDef
  onChange: (key: string, value: string) => void
}) {
  const inputId = `peta-node-${node.id}-${field.key}`
  const hintId = field.hint ? `${inputId}-petunjuk` : undefined
  return (
    <div className="field story-profile-field">
      <label htmlFor={inputId}>{field.label}</label>
      {field.hint && (
        <span className="field-hint story-field-hint" id={hintId}>
          {field.hint}
        </span>
      )}
      <AutoTextarea
        id={inputId}
        rows={field.rows ?? 2}
        value={node.profile[field.key] ?? ''}
        onChange={(value) => onChange(field.key, value)}
        placeholder={field.placeholder}
        describedBy={hintId}
      />
    </div>
  )
}

function NodeCard({
  node,
  onClose,
  onSelectNode,
  recentIds,
}: {
  node: StoryNode
  onClose: () => void
  onSelectNode: (id: string) => void
  recentIds: string[]
}) {
  const graph = useAppStore((state) => state.data.project.storyGraph)
  const updateGraphNode = useAppStore((state) => state.updateGraphNode)
  const removeGraphNode = useAppStore((state) => state.removeGraphNode)
  const addGraphEdge = useAppStore((state) => state.addGraphEdge)
  const updateGraphEdge = useAppStore((state) => state.updateGraphEdge)
  const removeGraphEdge = useAppStore((state) => state.removeGraphEdge)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const cardRef = useRef<HTMLElement>(null)

  // Di HP kartu full screen mengikuti tinggi visual viewport agar
  // keyboard virtual tidak menutupi field aktif; field yang difokuskan
  // digulir ke pandangan sesudah keyboard naik.
  useEffect(() => {
    const card = cardRef.current
    const viewport = window.visualViewport
    if (!card || !viewport) return
    const apply = () => card.style.setProperty('--story-card-vh', `${viewport.height}px`)
    apply()
    viewport.addEventListener('resize', apply)
    return () => viewport.removeEventListener('resize', apply)
  }, [])
  const onCardFocus = (event: React.FocusEvent) => {
    const target = event.target as HTMLElement
    if (window.innerWidth > 760) return
    window.setTimeout(
      () => target.scrollIntoView({ block: 'center', behavior: 'smooth' }),
      280,
    )
  }

  const edges = edgesOfNode(graph, node.id)
  const nameOf = (id: string) => graph.nodes.find((n) => n.id === id)?.name || '(tanpa nama)'
  const others = graph.nodes.filter((n) => n.id !== node.id)
  const fieldDefs = PROFILE_FIELDS[node.kind]
  const filledCount = fieldDefs.filter((field) => node.profile[field.key]?.trim()).length

  const setProfile = (key: string, value: string) =>
    updateGraphNode(node.id, { profile: { ...node.profile, [key]: value } })

  return (
    <aside
      ref={cardRef}
      className="story-node-card"
      aria-label={`Kartu ${STORY_NODE_LABELS[node.kind]} ${node.name}`}
      onFocus={onCardFocus}
    >

      <header className="story-node-card-head">
        <div className="story-node-card-title">
          <span className={`chip chip-${node.kind} story-node-card-chip`}>
            {KIND_ICON[node.kind]} {STORY_NODE_LABELS[node.kind]}
          </span>
          <h2 title={node.name}>{node.name || '(tanpa nama)'}</h2>
          {node.sourceKey && <span className="story-node-linked">Tertaut tahap 2–3</span>}
        </div>
        <button
          type="button"
          className="btn btn-ghost story-node-card-close"
          onClick={onClose}
          aria-label={`Tutup kartu ${node.name}`}
        >
          <CloseIcon /> Tutup
        </button>
      </header>

      <div className="story-node-card-body">
        <p className="story-node-card-note">
          Tersimpan otomatis saat kamu mengetik. Profil terisi {filledCount} dari{' '}
          {fieldDefs.length} — yang kosong tidak apa-apa, isi yang kamu tahu dulu.
        </p>

        {PROFILE_GROUPS[node.kind].map((group, groupIndex) => (
          <section className="story-profile-group" key={group.title} aria-label={group.title}>
            <h3>{group.title}</h3>
            <p className="story-profile-group-hint">{group.hint}</p>
            {groupIndex === 0 && (
              <div className="story-identity-grid">
                <div className="field story-profile-field">
                  <label htmlFor={`peta-node-nama-${node.id}`}>Nama</label>
                  <input
                    id={`peta-node-nama-${node.id}`}
                    className="input"
                    type="text"
                    value={node.name}
                    onChange={(event) => updateGraphNode(node.id, { name: event.target.value })}
                    aria-describedby={
                      node.sourceKey ? `peta-node-nama-${node.id}-petunjuk` : undefined
                    }
                  />
                  {node.sourceKey && (
                    <span className="field-hint story-field-hint" id={`peta-node-nama-${node.id}-petunjuk`}>
                      Mengganti nama di sini ikut mengganti nama di tahapnya.
                    </span>
                  )}
                </div>
                <div className="field story-profile-field">
                  <label htmlFor={`peta-node-status-${node.id}`}>Status</label>
                  <input
                    id={`peta-node-status-${node.id}`}
                    className="input"
                    type="text"
                    value={node.status ?? ''}
                    onChange={(event) => updateGraphNode(node.id, { status: event.target.value })}
                    placeholder={
                      node.kind === 'tokoh'
                        ? 'Hidup, mati, hilang…'
                        : node.kind === 'tujuan'
                          ? 'Aktif, tercapai, gagal…'
                          : 'Opsional'
                    }
                  />
                </div>
              </div>
            )}
            {group.fields.map((key) => {
              const field = fieldDefs.find((def) => def.key === key)
              if (!field) return null
              return (
                <ProfileField key={key} node={node} field={field} onChange={setProfile} />
              )
            })}
          </section>
        ))}

        <section className="story-node-edges" aria-label="Garis hubungan">
          <h3>Garis hubungan ({edges.length})</h3>
          <p className="story-profile-group-hint">
            Garis menunjukkan siapa terhubung ke siapa, mengejar apa, dan dihalangi apa.
          </p>
          {edges.length === 0 && (
            <p className="story-edges-empty">
              Belum terhubung ke apa pun. Pakai “Hubungkan ke…” di kaki kartu ini, atau seret
              titik emas di tepi simpul ke simpul lain di peta.
            </p>
          )}
          {edges.map((edge) => {
            const outgoing = edge.from === node.id
            const otherId = outgoing ? edge.to : edge.from
            return (
              <div className="story-edge-row" key={edge.id}>
                <button
                  type="button"
                  className="btn btn-ghost story-edge-target"
                  onClick={() => onSelectNode(otherId)}
                >
                  {outgoing ? '→' : '←'} {nameOf(otherId)}
                </button>
                <div className="story-edge-row-controls">
                  <label className="visually-hidden" htmlFor={`peta-edge-jenis-${edge.id}`}>
                    Jenis garis ke {nameOf(otherId)}
                  </label>
                  <select
                    id={`peta-edge-jenis-${edge.id}`}
                    className="input"
                    value={edge.kind}
                    onChange={(event) =>
                      updateGraphEdge(edge.id, { kind: event.target.value as StoryEdgeKind })
                    }
                  >
                    {STORY_EDGE_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {STORY_EDGE_LABELS[kind]}
                      </option>
                    ))}
                  </select>
                  <label className="visually-hidden" htmlFor={`peta-edge-label-${edge.id}`}>
                    Label garis ke {nameOf(otherId)}
                  </label>
                  <input
                    id={`peta-edge-label-${edge.id}`}
                    className="input"
                    type="text"
                    value={edge.label}
                    onChange={(event) => updateGraphEdge(edge.id, { label: event.target.value })}
                    placeholder="Label, mis. pasangan jiwa"
                  />
                  <button
                    type="button"
                    className="btn btn-ghost story-edge-delete"
                    aria-label={`Hapus garis ke ${nameOf(otherId)}`}
                    onClick={() => removeGraphEdge(edge.id)}
                  >
                    <TrashIcon />
                  </button>
                </div>
              </div>
            )
          })}
        </section>
      </div>

      <footer className="story-node-card-foot">
        {confirmDelete ? (
          <div className="story-delete-confirm" role="alert">
            <p>
              Hapus {STORY_NODE_LABELS[node.kind].toLowerCase()} «{node.name}»
              {edges.length > 0 ? ` beserta ${edges.length} garisnya` : ''}?
              {node.sourceKey ? ' Tokoh/lokasi di tahapnya tidak ikut terhapus.' : ''}
            </p>
            <div className="story-delete-confirm-actions">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  removeGraphNode(node.id)
                  onClose()
                }}
              >
                Ya, hapus «{node.name}»
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setConfirmDelete(false)}
              >
                Batal
              </button>
            </div>
          </div>
        ) : (
          <>
          <div className="story-connect-row">
            <button
              type="button"
              className="btn btn-secondary story-connect-open"
              onClick={() => setPickerOpen(true)}
              disabled={others.length === 0}
              aria-haspopup="dialog"
            >
              <PlusIcon /> Hubungkan ke…
            </button>
            <button
              type="button"
              className="btn btn-ghost story-node-delete"
              onClick={() => setConfirmDelete(true)}
            >
              <TrashIcon /> Hapus
            </button>
          </div>
          {others.length === 0 && (
            <p className="story-connect-none">
              Belum ada simpul lain untuk dihubungkan. Tambahkan simpul dulu di peta.
            </p>
          )}
          </>
        )}
      </footer>
      {pickerOpen && (
        <ConnectPicker
          node={node}
          recentIds={recentIds}
          onClose={() => setPickerOpen(false)}
          onPick={(target) => {
            const kind: StoryEdgeKind =
              target.kind === 'tujuan'
                ? 'tujuan'
                : target.kind === 'halangan'
                  ? 'halangan'
                  : 'hubungan'
            if (addGraphEdge(node.id, target.id, kind, '')) setPickerOpen(false)
          }}
        />
      )}
    </aside>
  )
}

/**
 * Pemilih simpul tujuan "Hubungkan ke…": cari nama + filter jenis +
 * daftar berkelompok, tahan skala puluhan simpul. Di HP layar penuh,
 * di desktop panel melayang di atas kartu. Memilih simpul langsung
 * membuat garis (jenis ditebak dari jenis tujuan); label garis diisi
 * sesudahnya di bagian Garis hubungan kartu.
 */
function ConnectPicker({
  node,
  recentIds,
  onClose,
  onPick,
}: {
  node: StoryNode
  recentIds: string[]
  onClose: () => void
  onPick: (target: StoryNode) => void
}) {
  const graph = useAppStore((state) => state.data.project.storyGraph)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<StoryNodeKind | 'semua'>('semua')
  const searchRef = useRef<HTMLInputElement>(null)
  const result = useMemo(
    () => connectCandidates(graph, node.id, { query, kind, recentIds }),
    [graph, node.id, query, kind, recentIds],
  )

  useEffect(() => {
    // Fokus otomatis hanya di desktop: di HP keyboard tidak boleh
    // muncul sebelum pengguna menyentuh kolom cari.
    if (window.innerWidth > 760) searchRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  const renderCandidate = (candidate: { node: StoryNode; connected: boolean }) => (
    <li key={candidate.node.id}>
      <button
        type="button"
        className="story-picker-item"
        disabled={candidate.connected}
        onClick={() => onPick(candidate.node)}
      >
        <span className={`chip chip-${candidate.node.kind} story-picker-chip`}>
          {KIND_ICON[candidate.node.kind]} {STORY_NODE_LABELS[candidate.node.kind]}
        </span>
        <span className="story-picker-name">{candidate.node.name || '(tanpa nama)'}</span>
        {candidate.connected && <span className="story-picker-connected">Sudah terhubung</span>}
      </button>
    </li>
  )

  return (
    <div className="story-picker-backdrop" onClick={onClose}>
      <div
        className="story-picker"
        role="dialog"
        aria-modal="true"
        aria-label={`Hubungkan ${node.name} ke simpul lain`}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="story-picker-head">
          <h2>Hubungkan «{node.name}» ke…</h2>
          <button
            type="button"
            className="btn btn-ghost story-node-card-close"
            onClick={onClose}
            aria-label="Tutup pemilih simpul"
          >
            <CloseIcon /> Tutup
          </button>
        </header>
        <div className="story-picker-tools">
          <label className="visually-hidden" htmlFor={`peta-pemilih-cari-${node.id}`}>
            Cari nama simpul tujuan
          </label>
          <input
            ref={searchRef}
            id={`peta-pemilih-cari-${node.id}`}
            className="input story-picker-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nama simpul…"
          />
          <div className="story-picker-filters" role="group" aria-label="Filter jenis simpul tujuan">
            <button
              type="button"
              className={`chip${kind === 'semua' ? ' chip-active' : ''}`}
              aria-pressed={kind === 'semua'}
              onClick={() => setKind('semua')}
            >
              Semua
            </button>
            {STORY_NODE_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                className={`chip chip-${k}${kind === k ? ' chip-active' : ''}`}
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
              >
                {KIND_ICON[k]} {STORY_NODE_LABELS[k]}
              </button>
            ))}
          </div>
        </div>
        <div className="story-picker-body">
          {result.total === 0 ? (
            <p className="story-picker-empty">
              {query.trim()
                ? `Tidak ada simpul bernama “${query.trim()}”${kind !== 'semua' ? ` berjenis ${STORY_NODE_LABELS[kind]}` : ''}. Coba kata lain atau longgarkan filter jenisnya.`
                : 'Tidak ada simpul yang bisa dihubungkan dari sini.'}
            </p>
          ) : (
            <>
              {result.recent.length > 0 && (
                <section aria-label="Terakhir disentuh">
                  <h3 className="story-picker-group-title">
                    Terakhir disentuh <span>({result.recent.length})</span>
                  </h3>
                  <ul className="story-picker-list">{result.recent.map(renderCandidate)}</ul>
                </section>
              )}
              {result.groups.map((group) => (
                <section key={group.kind} aria-label={STORY_NODE_LABELS[group.kind]}>
                  <h3 className="story-picker-group-title">
                    {STORY_NODE_LABELS[group.kind]} <span>({group.candidates.length})</span>
                  </h3>
                  <ul className="story-picker-list">{group.candidates.map(renderCandidate)}</ul>
                </section>
              ))}
            </>
          )}
        </div>
        <p className="story-picker-note">
          Memilih simpul langsung membuat garisnya; label garis bisa diisi di bagian Garis
          hubungan pada kartu.
        </p>
      </div>
    </div>
  )
}
