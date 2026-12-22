import { useMemo, useRef, useState } from 'react'
import { useAppStore } from '../../lib/store'
import {
  edgesOfNode,
  highlightSet,
  PROFILE_FIELDS,
  searchNodes,
  STORY_EDGE_KINDS,
  STORY_EDGE_LABELS,
  STORY_NODE_KINDS,
  STORY_NODE_LABELS,
  visibleNodes,
} from '../../lib/storyGraph'
import type { StoryEdgeKind, StoryNode, StoryNodeKind } from '../../lib/types'
import { BackIcon, PlusIcon, TrashIcon } from '../../components/icons'

const NODE_W = 176
const NODE_H = 58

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
 * atau cubit dua jari untuk zoom, seret node untuk memindah (posisi
 * tersimpan saat seret selesai), seret titik tepi node ke node lain
 * untuk menghubungkan — jalur tombol "Hubungkan ke…" selalu tersedia
 * di kartu profil untuk sentuh yang presisi.
 */
export default function StoryGraphPage() {
  const project = useAppStore((state) => state.data.project)
  const closeStoryGraph = useAppStore((state) => state.closeStoryGraph)
  const addGraphNode = useAppStore((state) => state.addGraphNode)
  const updateGraphNode = useAppStore((state) => state.updateGraphNode)
  const addGraphEdge = useAppStore((state) => state.addGraphEdge)

  const graph = project.storyGraph
  const [transform, setTransform] = useState<Transform>(() => ({ x: 30, y: 24, k: typeof window !== 'undefined' && window.innerWidth < 760 ? 0.62 : 0.85 }))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [filterKinds, setFilterKinds] = useState<Set<StoryNodeKind>>(new Set())
  const [query, setQuery] = useState('')
  const [newKind, setNewKind] = useState<StoryNodeKind>('tokoh')
  const [newName, setNewName] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  // Posisi node selama seret: lokal dulu, disimpan sekali saat lepas.
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null)
  const [connectLine, setConnectLine] = useState<{ from: string; x: number; y: number } | null>(null)

  const svgRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<DragState>(null)
  const pointersRef = useRef(new Map<number, { x: number; y: number }>())

  const shown = useMemo(() => visibleNodes(graph, filterKinds), [graph, filterKinds])
  const shownIds = useMemo(() => new Set(shown.map((n) => n.id)), [shown])
  const highlight = useMemo(() => highlightSet(graph, selectedId), [graph, selectedId])
  const selected = graph.nodes.find((n) => n.id === selectedId) ?? null
  const results = useMemo(() => searchNodes(graph, query).slice(0, 8), [graph, query])

  const nodePos = (node: StoryNode) =>
    dragPos && dragPos.id === node.id ? dragPos : node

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
    setSelectedId(node.id)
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
      setNotice('Peta sudah mencapai batas 300 node. Hapus node yang tidak terpakai dulu.')
      return
    }
    setNotice(null)
    setNewName('')
    setSelectedId(id)
  }

  const onPointerDown = (event: React.PointerEvent) => {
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
    // Latar kanvas: pan. Node/port menangani pointer-nya sendiri.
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
      setSelectedId(drag.id)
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
          setSelectedId(drag.from)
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
        <button type="button" className="btn btn-ghost" onClick={closeStoryGraph}>
          <BackIcon /> Kembali
        </button>
        <h1>Peta Cerita</h1>
        <span className="story-graph-count" role="status">
          {graph.nodes.length} node · {graph.edges.length} garis
        </span>
      </header>

      <div className="story-graph-toolbar">
        <div className="story-graph-search">
          <label className="visually-hidden" htmlFor="peta-cerita-cari">
            Cari node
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
            Jenis node baru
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
            Nama node baru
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

        <div className="story-graph-filters" role="group" aria-label="Filter jenis node">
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
          <span className="story-graph-zoom">
            <button
              type="button"
              className="btn btn-ghost btn-small"
              aria-label="Perkecil peta"
              onClick={() => setTransform((t) => ({ ...t, k: Math.max(0.25, t.k * 0.85) }))}
            >
              −
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              aria-label="Perbesar peta"
              onClick={() => setTransform((t) => ({ ...t, k: Math.min(2.5, t.k * 1.18) }))}
            >
              +
            </button>
          </span>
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
            <p className="story-graph-empty">
              Peta masih kosong. Tambahkan tokoh pertamamu, atau isi karakter dan lokasi di
              tahap 2–3 — mereka akan muncul di sini otomatis.
            </p>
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
                          {truncate(edge.label, 34)}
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
                        setSelectedId(node.id)
                      }
                    }}
                    onPointerDown={(event) => {
                      event.stopPropagation()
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
                      {node.status ? ` · ${truncate(node.status, 14)}` : ''}
                    </text>
                    <text x={14} y={45} className="story-node-name">
                      {truncate(node.name || '(tanpa nama)', 24)}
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
          <p className="story-graph-hint">
            Seret latar untuk menggeser, cubit atau roda tetikus untuk zoom, seret node untuk
            memindah, seret titik tepi node ke node lain untuk menghubungkan. Klik node untuk
            membuka kartunya.
          </p>
        </div>

        {selected && (
          <NodeCard
            key={selected.id}
            node={selected}
            onClose={() => setSelectedId(null)}
            onSelectNode={setSelectedId}
          />
        )}
      </div>
    </div>
  )
}

function NodeCard({
  node,
  onClose,
  onSelectNode,
}: {
  node: StoryNode
  onClose: () => void
  onSelectNode: (id: string) => void
}) {
  const graph = useAppStore((state) => state.data.project.storyGraph)
  const updateGraphNode = useAppStore((state) => state.updateGraphNode)
  const removeGraphNode = useAppStore((state) => state.removeGraphNode)
  const addGraphEdge = useAppStore((state) => state.addGraphEdge)
  const updateGraphEdge = useAppStore((state) => state.updateGraphEdge)
  const removeGraphEdge = useAppStore((state) => state.removeGraphEdge)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [connectTo, setConnectTo] = useState('')
  const [connectKind, setConnectKind] = useState<StoryEdgeKind>('hubungan')
  const [connectLabel, setConnectLabel] = useState('')

  const edges = edgesOfNode(graph, node.id)
  const nameOf = (id: string) => graph.nodes.find((n) => n.id === id)?.name || '(tanpa nama)'
  const others = graph.nodes.filter((n) => n.id !== node.id)

  const setProfile = (key: string, value: string) =>
    updateGraphNode(node.id, { profile: { ...node.profile, [key]: value } })

  return (
    <aside className="story-node-card" aria-label={`Kartu ${STORY_NODE_LABELS[node.kind]} ${node.name}`}>
      <header className="story-node-card-head">
        <span className={`chip chip-${node.kind}`}>
          {KIND_ICON[node.kind]} {STORY_NODE_LABELS[node.kind]}
        </span>
        {node.sourceKey && <span className="story-node-linked">Tertaut tahap 2–3</span>}
        <button type="button" className="btn btn-ghost btn-small" onClick={onClose}>
          Tutup
        </button>
      </header>

      <div className="field">
        <label htmlFor={`peta-node-nama-${node.id}`}>Nama</label>
        <input
          id={`peta-node-nama-${node.id}`}
          className="input"
          type="text"
          value={node.name}
          onChange={(event) => updateGraphNode(node.id, { name: event.target.value })}
        />
        {node.sourceKey && (
          <p className="field-hint">Mengganti nama di sini ikut mengganti nama di tahapnya.</p>
        )}
      </div>
      <div className="field">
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

      {PROFILE_FIELDS[node.kind].map((field) => (
        <div className="field" key={field.key}>
          <label htmlFor={`peta-node-${node.id}-${field.key}`}>{field.label}</label>
          <textarea
            id={`peta-node-${node.id}-${field.key}`}
            className="input"
            rows={field.rows ?? 2}
            value={node.profile[field.key] ?? ''}
            onChange={(event) => setProfile(field.key, event.target.value)}
            placeholder={field.placeholder}
          />
        </div>
      ))}

      <section className="story-node-edges" aria-label="Garis hubungan">
        <h3>Garis ({edges.length})</h3>
        {edges.length === 0 && <p className="ref-empty">Belum terhubung ke apa pun.</p>}
        {edges.map((edge) => {
          const outgoing = edge.from === node.id
          const otherId = outgoing ? edge.to : edge.from
          return (
            <div className="story-edge-row" key={edge.id}>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => onSelectNode(otherId)}
              >
                {outgoing ? '→' : '←'} {nameOf(otherId)}
              </button>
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
                className="btn btn-ghost btn-small"
                aria-label={`Hapus garis ke ${nameOf(otherId)}`}
                onClick={() => removeGraphEdge(edge.id)}
              >
                <TrashIcon />
              </button>
            </div>
          )
        })}

        <div className="story-connect-form">
          <label htmlFor={`peta-hubungkan-${node.id}`}>Hubungkan ke…</label>
          <select
            id={`peta-hubungkan-${node.id}`}
            className="input"
            value={connectTo}
            onChange={(event) => setConnectTo(event.target.value)}
          >
            <option value="">Pilih node tujuan</option>
            {others.map((other) => (
              <option key={other.id} value={other.id}>
                {STORY_NODE_LABELS[other.kind]} — {other.name}
              </option>
            ))}
          </select>
          <label className="visually-hidden" htmlFor={`peta-hubungkan-jenis-${node.id}`}>
            Jenis garis baru
          </label>
          <select
            id={`peta-hubungkan-jenis-${node.id}`}
            className="input"
            value={connectKind}
            onChange={(event) => setConnectKind(event.target.value as StoryEdgeKind)}
          >
            {STORY_EDGE_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {STORY_EDGE_LABELS[kind]}
              </option>
            ))}
          </select>
          <label className="visually-hidden" htmlFor={`peta-hubungkan-label-${node.id}`}>
            Label garis baru
          </label>
          <input
            id={`peta-hubungkan-label-${node.id}`}
            className="input"
            type="text"
            value={connectLabel}
            onChange={(event) => setConnectLabel(event.target.value)}
            placeholder="Label, mis. menghalangi"
          />
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!connectTo}
            onClick={() => {
              if (addGraphEdge(node.id, connectTo, connectKind, connectLabel)) {
                setConnectTo('')
                setConnectLabel('')
              }
            }}
          >
            <PlusIcon /> Hubungkan
          </button>
        </div>
      </section>

      {confirmDelete ? (
        <div className="story-delete-confirm" role="alert">
          <p>
            Hapus {STORY_NODE_LABELS[node.kind].toLowerCase()} «{node.name}»
            {edges.length > 0 ? ` beserta ${edges.length} garisnya` : ''}?
            {node.sourceKey ? ' Tokoh/lokasi di tahapnya tidak ikut terhapus.' : ''}
          </p>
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
          <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
            Batal
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setConfirmDelete(true)}
        >
          <TrashIcon /> Hapus {STORY_NODE_LABELS[node.kind].toLowerCase()} ini
        </button>
      )}
    </aside>
  )
}
