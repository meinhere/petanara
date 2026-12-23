import {
  newId,
  type ProjectData,
  type SceneCard,
  type StoryEdge,
  type StoryEdgeKind,
  type StoryGraph,
  type StoryNode,
  type StoryNodeKind,
} from './types'

/**
 * Logika murni Peta Cerita: normalisasi/migrasi graph, CRUD node-edge,
 * filter, sorot jalur, pencarian, dan ringkasan untuk prompt Nara.
 * Tanpa dependensi UI agar bisa diuji unit dan dipakai editor referensi.
 */

export const STORY_NODE_KINDS: StoryNodeKind[] = [
  'tokoh',
  'tempat',
  'faksi',
  'tujuan',
  'halangan',
]

export const STORY_NODE_LABELS: Record<StoryNodeKind, string> = {
  tokoh: 'Tokoh',
  tempat: 'Tempat',
  faksi: 'Faksi',
  tujuan: 'Tujuan',
  halangan: 'Halangan',
}

export const STORY_EDGE_KINDS: StoryEdgeKind[] = ['hubungan', 'tujuan', 'halangan']

export const STORY_EDGE_LABELS: Record<StoryEdgeKind, string> = {
  hubungan: 'Hubungan',
  tujuan: 'Tujuan',
  halangan: 'Halangan',
}

/** Batas ukuran agar dokumen JSONB sinkronisasi tidak membengkak. */
export const GRAPH_LIMITS = {
  maxNodes: 300,
  maxEdges: 600,
  maxNameChars: 120,
  maxLabelChars: 80,
  maxProfileFields: 24,
  maxProfileValueChars: 2000,
  maxStatusChars: 40,
} as const

export interface ProfileFieldDef {
  key: string
  label: string
  placeholder: string
  rows?: number
  /** Petunjuk singkat untuk field yang sering membingungkan pemula. */
  hint?: string
}

export interface ProfileGroupDef {
  title: string
  /** Satu kalimat penjelas kelompok, bahasa pemula. */
  hint: string
  /** Kunci field anggota kelompok, sesuai urutan tampil & urutan Tab. */
  fields: string[]
}

/**
 * Kelompok field kartu profil per jenis node. Kelompok pertama juga
 * menampung Nama + Status di UI. Setiap field PROFILE_FIELDS muncul
 * tepat sekali di sini (dijaga tes unit) — model data tidak berubah.
 */
export const PROFILE_GROUPS: Record<StoryNodeKind, ProfileGroupDef[]> = {
  tokoh: [
    {
      title: 'Identitas & peran',
      hint: 'Siapa dia di cerita ini, dan apa posisinya sekarang.',
      fields: ['peran'],
    },
    {
      title: 'Latar & sifat',
      hint: 'Yang membentuknya: masa lalu, kekuatan, dan cacat yang membuatnya berulah.',
      fields: ['latar', 'sifatKuat', 'sifatCacat', 'keahlian', 'kelemahan'],
    },
    {
      title: 'Tujuan & halangan',
      hint: 'Yang ia kejar di permukaan sering beda dari yang ia butuhkan di dalam — beda itu yang menggerakkan cerita.',
      fields: ['tujuanLuar', 'kebutuhanBatin', 'ketakutan'],
    },
    {
      title: 'Rahasia & penanda',
      hint: 'Yang ia sembunyikan, dan ciri yang membuat pembaca langsung mengenalinya.',
      fields: ['rahasia', 'caraBicara', 'penandaVisual'],
    },
    { title: 'Catatan', hint: 'Bebas — hal lain yang belum tertampung di atas.', fields: ['catatan'] },
  ],
  tempat: [
    {
      title: 'Identitas tempat',
      hint: 'Nama tempat ini dan keadaannya sekarang.',
      fields: [],
    },
    {
      title: 'Suasana & indra',
      hint: 'Rasa tempat ini saat tokoh memasukinya — yang dilihat, dicium, dan didengar.',
      fields: ['suasana', 'indra'],
    },
    {
      title: 'Kuasa & aturan',
      hint: 'Siapa yang berkuasa di sini, dan aturan tak tertulis yang mengikat semua orang.',
      fields: ['penguasa', 'aturan'],
    },
    {
      title: 'Bahaya & kenangan',
      hint: 'Apa yang bisa mencelakai tokoh di sini, dan peristiwa lama yang melekat.',
      fields: ['bahaya', 'kenangan'],
    },
    { title: 'Catatan', hint: 'Bebas — hal lain yang belum tertampung di atas.', fields: ['catatan'] },
  ],
  faksi: [
    {
      title: 'Identitas faksi',
      hint: 'Kelompok apa ini, siapa anggotanya, dan siapa yang memimpinnya.',
      fields: ['deskripsi', 'pemimpin'],
    },
    {
      title: 'Tujuan & sikap',
      hint: 'Yang mereka kejar bersama, dan bagaimana mereka memandang tokoh utama.',
      fields: ['tujuanKelompok', 'sikap'],
    },
    {
      title: 'Aturan & harga',
      hint: 'Aturan kelompok ini dan harga yang dibayar bila melanggarnya.',
      fields: ['aturan'],
    },
    { title: 'Catatan', hint: 'Bebas — hal lain yang belum tertampung di atas.', fields: ['catatan'] },
  ],
  tujuan: [
    {
      title: 'Isi tujuan',
      hint: 'Tujuan ini persisnya apa, dan sudah sampai mana sekarang.',
      fields: ['deskripsi'],
    },
    {
      title: 'Taruhan & tenggat',
      hint: 'Apa yang hilang bila gagal, dan kapan harus tercapai — taruhan inilah yang membuat pembaca peduli.',
      fields: ['taruhan', 'tenggat'],
    },
    { title: 'Catatan', hint: 'Bebas — hal lain yang belum tertampung di atas.', fields: ['catatan'] },
  ],
  halangan: [
    {
      title: 'Isi halangan',
      hint: 'Halangan ini persisnya apa, dan dari mana datangnya.',
      fields: ['deskripsi', 'jenis'],
    },
    {
      title: 'Harga melewatinya',
      hint: 'Yang harus dibayar tokoh untuk lewat — pengorbanan, bukan sekadar usaha.',
      fields: ['harga'],
    },
    { title: 'Catatan', hint: 'Bebas — hal lain yang belum tertampung di atas.', fields: ['catatan'] },
  ],
}

/** Field kartu profil per jenis node; semua opsional. */
export const PROFILE_FIELDS: Record<StoryNodeKind, ProfileFieldDef[]> = {
  tokoh: [
    { key: 'peran', label: 'Peran', placeholder: 'Protagonis, antagonis, pendukung…' },
    { key: 'latar', label: 'Latar belakang', placeholder: 'Dari mana ia datang, pengalaman apa yang membentuknya?', rows: 3 },
    { key: 'sifatKuat', label: 'Sifat kuat', placeholder: 'Sifat terbaiknya saat tertekan' },
    { key: 'sifatCacat', label: 'Sifat cacat', placeholder: 'Cacat yang membuatnya membuat masalah', hint: 'Bukan sekadar kekurangan — sifat yang berulang kali menyeretnya ke masalah.' },
    { key: 'keahlian', label: 'Keahlian', placeholder: 'Apa yang ia bisa lakukan lebih baik dari orang lain?' },
    { key: 'kelemahan', label: 'Kelemahan', placeholder: 'Batasan fisik, sosial, atau batin' },
    { key: 'tujuanLuar', label: 'Tujuan luar', placeholder: 'Apa yang paling ia inginkan di permukaan?', hint: 'Yang ia kejar dan bisa ia ucapkan keras-keras, mis. melunasi utang.' },
    { key: 'kebutuhanBatin', label: 'Kebutuhan batin', placeholder: 'Apa yang sebenarnya ia butuhkan untuk berubah?', hint: 'Yang sebenarnya ia butuhkan, sering belum ia sadari — mis. berani percaya lagi.' },
    { key: 'ketakutan', label: 'Ketakutan', placeholder: 'Apa yang paling ia takutkan?' },
    { key: 'rahasia', label: 'Rahasia', placeholder: 'Apa yang ia sembunyikan, dan dari siapa?', hint: 'Tulis juga dari siapa ia menyembunyikannya — di situlah tegangnya.' },
    { key: 'caraBicara', label: 'Cara bicara', placeholder: 'Pendek dan tajam? Berputar-putar? Kata khasnya?' },
    { key: 'penandaVisual', label: 'Penanda visual', placeholder: 'Ciri yang langsung dikenali pembaca', hint: 'Satu-dua ciri khas saja, mis. syal abu atau bekas luka di dagu.' },
    { key: 'catatan', label: 'Catatan', placeholder: 'Hal lain tentang tokoh ini (opsional).', rows: 3 },
  ],
  tempat: [
    { key: 'suasana', label: 'Suasana', placeholder: 'Rasa tempat ini dalam satu-dua kalimat', rows: 3 },
    { key: 'indra', label: 'Indra', placeholder: 'Bau, suara, tekstur, cahaya khasnya', hint: 'Detail indra membuat tempat terasa nyata tanpa penjelasan panjang.' },
    { key: 'penguasa', label: 'Siapa berkuasa', placeholder: 'Siapa yang menentukan aturan di sini?' },
    { key: 'aturan', label: 'Aturan tak tertulis', placeholder: 'Apa yang tidak boleh dilakukan di sini?', hint: 'Aturan yang tidak ditulis di mana pun, tapi semua orang tahu hukumannya.' },
    { key: 'bahaya', label: 'Bahaya', placeholder: 'Apa yang bisa mencelakai tokoh di sini?' },
    { key: 'kenangan', label: 'Kenangan tokoh', placeholder: 'Peristiwa lama yang melekat di tempat ini' },
    { key: 'catatan', label: 'Catatan', placeholder: 'Hal lain tentang tempat ini (opsional).', rows: 3 },
  ],
  faksi: [
    { key: 'deskripsi', label: 'Deskripsi', placeholder: 'Kelompok apa ini, siapa anggotanya?', rows: 3 },
    { key: 'tujuanKelompok', label: 'Tujuan kelompok', placeholder: 'Apa yang mereka kejar bersama?' },
    { key: 'aturan', label: 'Aturan', placeholder: 'Aturan dan harga melanggarnya' },
    { key: 'pemimpin', label: 'Pemimpin', placeholder: 'Siapa yang memimpin, dan bagaimana gayanya?' },
    { key: 'sikap', label: 'Sikap ke tokoh utama', placeholder: 'Melindungi, memburu, memanfaatkan?' },
    { key: 'catatan', label: 'Catatan', placeholder: 'Hal lain tentang faksi ini (opsional).', rows: 3 },
  ],
  tujuan: [
    { key: 'deskripsi', label: 'Deskripsi', placeholder: 'Tujuan ini persisnya apa?', rows: 3 },
    { key: 'taruhan', label: 'Taruhan bila gagal', placeholder: 'Apa yang hilang bila tujuan ini gagal?', hint: 'Makin jelas yang hilang, makin tegang pembaca mengikuti usaha tokoh.' },
    { key: 'tenggat', label: 'Tenggat', placeholder: 'Kapan harus tercapai, bila ada?' },
    { key: 'catatan', label: 'Catatan', placeholder: 'Hal lain tentang tujuan ini (opsional).', rows: 3 },
  ],
  halangan: [
    { key: 'deskripsi', label: 'Deskripsi', placeholder: 'Halangan ini persisnya apa?', rows: 3 },
    { key: 'jenis', label: 'Jenis halangan', placeholder: 'Orang, sistem, alam, atau diri sendiri?' },
    { key: 'harga', label: 'Harga melewatinya', placeholder: 'Apa yang harus dibayar untuk melewatinya?', hint: 'Yang dikorbankan tokoh — orang, benda, janji, atau keyakinan.' },
    { key: 'catatan', label: 'Catatan', placeholder: 'Hal lain tentang halangan ini (opsional).', rows: 3 },
  ],
}

const ROLE_LABELS: Record<string, string> = {
  protagonis: 'Protagonis',
  antagonis: 'Antagonis',
  pendukung: 'Pendukung',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function clip(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/** Posisi awal deterministik: kolom per jenis, baris mengikuti urutan. */
export function seedPosition(kind: StoryNodeKind, indexInKind: number): { x: number; y: number } {
  const column = STORY_NODE_KINDS.indexOf(kind)
  return { x: 140 + column * 260, y: 120 + indexInKind * 170 }
}

/** Urutan kolom tombol "Rapikan peta": tokoh dulu, halangan terakhir. */
export const TIDY_COLUMN_ORDER: StoryNodeKind[] = [
  'tokoh',
  'faksi',
  'tempat',
  'tujuan',
  'halangan',
]

/** Jarak antar pusat simpul hasil rapikan (simpul 176×58 di kanvas). */
export const TIDY_SPACING = { column: 264, row: 132 } as const

/**
 * Tata ulang posisi semua simpul jadi kolom per jenis (urutan
 * TIDY_COLUMN_ORDER, jenis kosong dilewati agar peta ringkas), dalam
 * kolom urut nama lalu id. Deterministik untuk input yang sama, dan
 * hanya posisi yang berubah — isi, nama, profil, dan garis utuh.
 * Kolom yang lebih pendek digeser turun agar rata tengah terhadap
 * kolom tertinggi, jadi garis antar kolom tidak miring berlebihan.
 */
export function tidyStoryGraph(graph: StoryGraph): StoryGraph {
  const columns = TIDY_COLUMN_ORDER.map((kind) =>
    graph.nodes
      .filter((node) => node.kind === kind)
      .sort((a, b) => a.name.localeCompare(b.name, 'id') || a.id.localeCompare(b.id)),
  ).filter((column) => column.length > 0)
  const tallest = Math.max(0, ...columns.map((column) => column.length))
  const positions = new Map<string, { x: number; y: number }>()
  columns.forEach((column, columnIndex) => {
    const yOffset = ((tallest - column.length) * TIDY_SPACING.row) / 2
    column.forEach((node, rowIndex) => {
      positions.set(node.id, {
        x: 140 + columnIndex * TIDY_SPACING.column,
        y: 110 + yOffset + rowIndex * TIDY_SPACING.row,
      })
    })
  })
  return {
    ...graph,
    nodes: graph.nodes.map((node) => {
      const pos = positions.get(node.id)
      return pos ? { ...node, x: pos.x, y: pos.y } : node
    }),
  }
}

/** Apakah posisi sekarang sudah persis hasil rapikan (tak perlu konfirmasi). */
export function isTidyLayout(graph: StoryGraph): boolean {
  const tidy = tidyStoryGraph(graph)
  return graph.nodes.every((node, index) => {
    const target = tidy.nodes[index]!
    return node.x === target.x && node.y === target.y
  })
}

function normalizeProfile(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {}
  const profile: Record<string, string> = {}
  for (const [key, raw] of Object.entries(value)) {
    if (Object.keys(profile).length >= GRAPH_LIMITS.maxProfileFields) break
    if (typeof raw !== 'string' || !key) continue
    profile[key.slice(0, 60)] = raw.slice(0, GRAPH_LIMITS.maxProfileValueChars)
  }
  return profile
}

function normalizeNode(value: unknown): StoryNode | null {
  if (!isRecord(value)) return null
  const kind = STORY_NODE_KINDS.includes(value.kind as StoryNodeKind)
    ? (value.kind as StoryNodeKind)
    : null
  const id = clip(value.id, 120)
  if (!kind || !id) return null
  const status = clip(value.status, GRAPH_LIMITS.maxStatusChars)
  const sourceKey = clip(value.sourceKey, 160)
  return {
    id,
    kind,
    name: clip(value.name, GRAPH_LIMITS.maxNameChars),
    x: finiteNumber(value.x, 140),
    y: finiteNumber(value.y, 120),
    profile: normalizeProfile(value.profile),
    ...(status ? { status } : {}),
    ...(sourceKey ? { sourceKey } : {}),
  }
}

function normalizeEdge(value: unknown, nodeIds: Set<string>): StoryEdge | null {
  if (!isRecord(value)) return null
  const kind = STORY_EDGE_KINDS.includes(value.kind as StoryEdgeKind)
    ? (value.kind as StoryEdgeKind)
    : null
  const id = clip(value.id, 120)
  const from = clip(value.from, 120)
  const to = clip(value.to, 120)
  if (!kind || !id || !nodeIds.has(from) || !nodeIds.has(to) || from === to) return null
  return {
    id,
    from,
    to,
    kind,
    label: clip(value.label, GRAPH_LIMITS.maxLabelChars),
  }
}

interface SeedSource {
  sourceKey: string
  kind: StoryNodeKind
  name: string
  profile: Record<string, string>
}

/** Sumber node awal dari tahap 3 (karakter) dan tahap 2 (lokasi). */
function seedSources(project: ProjectData): SeedSource[] {
  const sources: SeedSource[] = []
  for (const character of project.characters) {
    const profile: Record<string, string> = {
      peran: ROLE_LABELS[character.peran] ?? character.peran,
    }
    if (character.keinginan.trim()) profile.tujuanLuar = character.keinginan
    if (character.kebutuhan.trim()) profile.kebutuhanBatin = character.kebutuhan
    const latar = [character.luka.trim(), character.kebohongan.trim()]
      .filter(Boolean)
      .join('\n')
    if (latar) profile.latar = latar
    if (character.relasi.trim()) profile.catatan = `Relasi (tahap 3): ${character.relasi.trim()}`
    else if (character.catatan.trim()) profile.catatan = character.catatan
    sources.push({
      sourceKey: `karakter:${character.id}`,
      kind: 'tokoh',
      name: character.nama.trim() || ROLE_LABELS[character.peran] || 'Tokoh',
      profile,
    })
  }
  project.lokasi.forEach((lokasi, index) => {
    const name = lokasi.trim()
    if (!name) return
    sources.push({
      sourceKey: `lokasi:${index}`,
      kind: 'tempat',
      name,
      profile: {},
    })
  })
  return sources
}

/**
 * Normalisasi + migrasi graph (skema ≤5 tidak punya graph): node awal
 * ditumbuhkan deterministik dari karakter/lokasi, idempoten lewat
 * sourceKey, nama node tertaut mengikuti sumbernya, dan sumber yang
 * sengaja dihapus pengguna (dismissedSources) tidak ditumbuhkan lagi.
 * Deterministik: dokumen yang sama selalu menghasilkan graph yang
 * sama, jadi hash sinkronisasi stabil dan tidak memicu konflik palsu.
 */
export function normalizeStoryGraph(raw: unknown, project: ProjectData): StoryGraph {
  const record = isRecord(raw) ? raw : {}
  const dismissedSources = Array.isArray(record.dismissedSources)
    ? [...new Set(record.dismissedSources.filter((v): v is string => typeof v === 'string').map((v) => v.slice(0, 160)))]
    : []
  const dismissed = new Set(dismissedSources)
  const dismissedEdges = Array.isArray(record.dismissedEdges)
    ? [...new Set(record.dismissedEdges.filter((v): v is string => typeof v === 'string').map((v) => v.slice(0, 160)))]
    : []
  const dismissedEdgeSet = new Set(dismissedEdges)

  const nodes: StoryNode[] = []
  const seenIds = new Set<string>()
  const rawNodes = Array.isArray(record.nodes) ? record.nodes : []
  for (const item of rawNodes) {
    const node = normalizeNode(item)
    if (!node || seenIds.has(node.id)) continue
    seenIds.add(node.id)
    nodes.push(node)
    if (nodes.length >= GRAPH_LIMITS.maxNodes) break
  }

  // Tumbuhkan node awal yang belum ada; selaraskan nama yang tertaut.
  const bySource = new Map(nodes.filter((n) => n.sourceKey).map((n) => [n.sourceKey!, n]))
  const countInKind = (kind: StoryNodeKind) => nodes.filter((n) => n.kind === kind).length
  for (const source of seedSources(project)) {
    if (dismissed.has(source.sourceKey)) continue
    const existing = bySource.get(source.sourceKey)
    if (existing) {
      existing.name = source.name.slice(0, GRAPH_LIMITS.maxNameChars)
      continue
    }
    if (nodes.length >= GRAPH_LIMITS.maxNodes) break
    const id = `node:${source.sourceKey}`
    if (seenIds.has(id)) continue
    const pos = seedPosition(source.kind, countInKind(source.kind))
    const node: StoryNode = {
      id,
      kind: source.kind,
      name: source.name.slice(0, GRAPH_LIMITS.maxNameChars),
      x: pos.x,
      y: pos.y,
      profile: normalizeProfile(source.profile),
      sourceKey: source.sourceKey,
    }
    seenIds.add(id)
    nodes.push(node)
    bySource.set(source.sourceKey, node)
  }

  const nodeIds = new Set(nodes.map((n) => n.id))
  const edges: StoryEdge[] = []
  const seenEdgeIds = new Set<string>()
  const rawEdges = Array.isArray(record.edges) ? record.edges : []
  for (const item of rawEdges) {
    const edge = normalizeEdge(item, nodeIds)
    if (!edge || seenEdgeIds.has(edge.id)) continue
    seenEdgeIds.add(edge.id)
    edges.push(edge)
    if (edges.length >= GRAPH_LIMITS.maxEdges) break
  }

  // Edge hubungan awal dari field relasi tahap 3 yang menyebut nama
  // tokoh lain secara eksplisit; deterministik dan tidak menggandakan.
  for (const character of project.characters) {
    const relasi = character.relasi.trim()
    if (!relasi) continue
    const from = bySource.get(`karakter:${character.id}`)
    if (!from) continue
    for (const other of project.characters) {
      if (other.id === character.id || !other.nama.trim()) continue
      if (!relasi.toLowerCase().includes(other.nama.trim().toLowerCase())) continue
      const to = bySource.get(`karakter:${other.id}`)
      if (!to) continue
      const id = `edge:relasi:${character.id}:${other.id}`
      if (seenEdgeIds.has(id) || dismissedEdgeSet.has(id) || edges.length >= GRAPH_LIMITS.maxEdges) continue
      seenEdgeIds.add(id)
      edges.push({
        id,
        from: from.id,
        to: to.id,
        kind: 'hubungan',
        label: relasi.slice(0, GRAPH_LIMITS.maxLabelChars),
      })
    }
  }

  return { nodes, edges, dismissedSources, dismissedEdges }
}

export function addStoryNode(
  graph: StoryGraph,
  kind: StoryNodeKind,
  name: string,
  position?: { x: number; y: number },
): { graph: StoryGraph; node: StoryNode | null } {
  if (graph.nodes.length >= GRAPH_LIMITS.maxNodes) return { graph, node: null }
  const indexInKind = graph.nodes.filter((n) => n.kind === kind).length
  const pos = position ?? seedPosition(kind, indexInKind)
  const node: StoryNode = {
    id: newId(),
    kind,
    name: (name.trim() || `${STORY_NODE_LABELS[kind]} baru`).slice(0, GRAPH_LIMITS.maxNameChars),
    x: pos.x,
    y: pos.y,
    profile: {},
  }
  return { graph: { ...graph, nodes: [...graph.nodes, node] }, node }
}

export function updateStoryNode(
  graph: StoryGraph,
  id: string,
  patch: Partial<StoryNode>,
): StoryGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      node.id === id
        ? {
            ...node,
            ...patch,
            id,
            kind: node.kind,
            sourceKey: node.sourceKey,
            name: (patch.name ?? node.name).slice(0, GRAPH_LIMITS.maxNameChars),
            profile: normalizeProfile(patch.profile ?? node.profile),
          }
        : node,
    ),
  }
}

/** Hapus node beserta edge-nya; node tertaut dicatat agar tidak tumbuh lagi. */
export function removeStoryNode(graph: StoryGraph, id: string): StoryGraph {
  const node = graph.nodes.find((n) => n.id === id)
  if (!node) return graph
  return {
    nodes: graph.nodes.filter((n) => n.id !== id),
    edges: graph.edges.filter((e) => e.from !== id && e.to !== id),
    dismissedSources:
      node.sourceKey && !graph.dismissedSources.includes(node.sourceKey)
        ? [...graph.dismissedSources, node.sourceKey]
        : graph.dismissedSources,
    dismissedEdges: graph.dismissedEdges,
  }
}

export function addStoryEdge(
  graph: StoryGraph,
  from: string,
  to: string,
  kind: StoryEdgeKind,
  label: string,
): { graph: StoryGraph; edge: StoryEdge | null } {
  if (
    from === to ||
    graph.edges.length >= GRAPH_LIMITS.maxEdges ||
    !graph.nodes.some((n) => n.id === from) ||
    !graph.nodes.some((n) => n.id === to)
  ) {
    return { graph, edge: null }
  }
  const edge: StoryEdge = {
    id: newId(),
    from,
    to,
    kind,
    label: label.trim().slice(0, GRAPH_LIMITS.maxLabelChars),
  }
  return { graph: { ...graph, edges: [...graph.edges, edge] }, edge }
}

export function updateStoryEdge(
  graph: StoryGraph,
  id: string,
  patch: Partial<StoryEdge>,
): StoryGraph {
  return {
    ...graph,
    edges: graph.edges.map((edge) =>
      edge.id === id
        ? {
            ...edge,
            ...patch,
            id,
            from: edge.from,
            to: edge.to,
            label: (patch.label ?? edge.label).slice(0, GRAPH_LIMITS.maxLabelChars),
          }
        : edge,
    ),
  }
}

export function removeStoryEdge(graph: StoryGraph, id: string): StoryGraph {
  return {
    ...graph,
    edges: graph.edges.filter((e) => e.id !== id),
    dismissedEdges: graph.dismissedEdges.includes(id)
      ? graph.dismissedEdges
      : [...graph.dismissedEdges, id].slice(-GRAPH_LIMITS.maxEdges),
  }
}

/** Node yang lolos filter jenis (kosong = semua jenis tampil). */
export function visibleNodes(graph: StoryGraph, kinds: Set<StoryNodeKind>): StoryNode[] {
  if (kinds.size === 0) return graph.nodes
  return graph.nodes.filter((n) => kinds.has(n.kind))
}

/**
 * Sorot jalur satu node: node itu, tetangga langsungnya, dan edge di
 * antara mereka. Menjawab "semua yang berhubungan dengan X".
 */
export function highlightSet(graph: StoryGraph, nodeId: string | null): Set<string> | null {
  if (!nodeId || !graph.nodes.some((n) => n.id === nodeId)) return null
  const set = new Set<string>([nodeId])
  for (const edge of graph.edges) {
    if (edge.from === nodeId) {
      set.add(edge.to)
      set.add(edge.id)
    } else if (edge.to === nodeId) {
      set.add(edge.from)
      set.add(edge.id)
    }
  }
  return set
}

export function searchNodes(graph: StoryGraph, query: string): StoryNode[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return graph.nodes.filter(
    (n) =>
      n.name.toLowerCase().includes(q) ||
      Object.values(n.profile).some((v) => v.toLowerCase().includes(q)),
  )
}

export function edgesOfNode(graph: StoryGraph, nodeId: string): StoryEdge[] {
  return graph.edges.filter((e) => e.from === nodeId || e.to === nodeId)
}

export interface ConnectCandidate {
  node: StoryNode
  /** Sudah ada garis antara simpul asal dan simpul ini (arah apa pun). */
  connected: boolean
}

export interface ConnectCandidateGroup {
  kind: StoryNodeKind
  candidates: ConnectCandidate[]
}

export interface ConnectCandidates {
  /** Simpul yang baru disentuh dalam sesi ini, urut paling baru. */
  recent: ConnectCandidate[]
  /** Sisa kandidat berkelompok per jenis, dalam kelompok urut nama. */
  groups: ConnectCandidateGroup[]
  /** Jumlah kandidat yang lolos cari + filter (termasuk yang sudah terhubung). */
  total: number
}

/**
 * Kandidat tujuan pemilih "Hubungkan ke…": tahan skala puluhan simpul
 * lewat cari nama + filter jenis + pengelompokan. Simpul asal tidak
 * pernah muncul; yang sudah terhubung ditandai agar UI menonaktifkannya.
 * `recentIds` adalah riwayat sesi (paling baru dulu), bukan data proyek;
 * simpul yang tampil di bagian terakhir disentuh tidak diduplikat di
 * kelompoknya.
 */
export function connectCandidates(
  graph: StoryGraph,
  sourceId: string,
  options: {
    query?: string
    kind?: StoryNodeKind | 'semua'
    recentIds?: string[]
  } = {},
): ConnectCandidates {
  const q = (options.query ?? '').trim().toLowerCase()
  const kind = options.kind ?? 'semua'
  const connectedIds = new Set<string>()
  for (const edge of graph.edges) {
    if (edge.from === sourceId) connectedIds.add(edge.to)
    else if (edge.to === sourceId) connectedIds.add(edge.from)
  }
  const matches = (node: StoryNode) =>
    node.id !== sourceId &&
    (kind === 'semua' || node.kind === kind) &&
    (!q || node.name.toLowerCase().includes(q))
  const toCandidate = (node: StoryNode): ConnectCandidate => ({
    node,
    connected: connectedIds.has(node.id),
  })

  const byId = new Map(graph.nodes.map((node) => [node.id, node]))
  const recent: ConnectCandidate[] = []
  const recentSeen = new Set<string>()
  for (const id of options.recentIds ?? []) {
    if (recentSeen.has(id)) continue
    recentSeen.add(id)
    const node = byId.get(id)
    if (node && matches(node)) recent.push(toCandidate(node))
    if (recent.length >= 6) break
  }
  const recentIds = new Set(recent.map((c) => c.node.id))

  const groups: ConnectCandidateGroup[] = []
  let total = recent.length
  for (const groupKind of STORY_NODE_KINDS) {
    if (kind !== 'semua' && groupKind !== kind) continue
    const candidates = graph.nodes
      .filter((node) => node.kind === groupKind && matches(node) && !recentIds.has(node.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'))
      .map(toCandidate)
    if (candidates.length > 0) {
      groups.push({ kind: groupKind, candidates })
      total += candidates.length
    }
  }
  return { recent, groups, total }
}

/**
 * Ringkasan graph untuk prompt Nara: garis hubungan/tujuan/halangan
 * dalam teks deterministik, dibatasi agar prompt tidak membengkak.
 */
export function graphSummaryLines(graph: StoryGraph, limit = 40): string[] {
  if (graph.nodes.length === 0) return []
  const nameOf = (id: string) =>
    graph.nodes.find((n) => n.id === id)?.name.trim() || '(tanpa nama)'
  const lines: string[] = ['Peta cerita saya (tokoh, tujuan, halangan):']
  const tokoh = graph.nodes.filter((n) => n.kind === 'tokoh')
  for (const node of tokoh.slice(0, limit)) {
    const bits: string[] = []
    if (node.profile.peran?.trim()) bits.push(node.profile.peran.trim())
    if (node.profile.tujuanLuar?.trim()) bits.push(`ingin ${node.profile.tujuanLuar.trim()}`)
    if (node.profile.kebutuhanBatin?.trim())
      bits.push(`butuh ${node.profile.kebutuhanBatin.trim()}`)
    if (node.profile.keahlian?.trim()) bits.push(`keahlian: ${node.profile.keahlian.trim()}`)
    if (node.profile.rahasia?.trim()) bits.push(`rahasia: ${node.profile.rahasia.trim()}`)
    lines.push(`- ${node.name}${bits.length ? ` (${bits.join('; ')})` : ''}`)
  }
  for (const kind of STORY_EDGE_KINDS) {
    for (const edge of graph.edges.filter((e) => e.kind === kind).slice(0, limit)) {
      const verb =
        kind === 'tujuan' ? 'mengejar' : kind === 'halangan' ? 'menghalangi' : 'terhubung'
      lines.push(
        `- ${nameOf(edge.from)} —${edge.label.trim() || verb}→ ${nameOf(edge.to)}`,
      )
    }
  }
  const tempat = graph.nodes.filter((n) => n.kind === 'tempat')
  for (const node of tempat.slice(0, limit)) {
    const suasana = node.profile.suasana?.trim()
    lines.push(`- Tempat ${node.name}${suasana ? `: ${suasana}` : ''}`)
  }
  return lines.slice(0, limit + 1)
}

/**
 * Node relevan untuk scene aktif di panel Referensi editor: tokoh POV
 * scene, tempat yang namanya cocok dengan lokasi scene, dan tetangga
 * langsung keduanya. Bila scene tidak ada, kembalikan tokoh+tempat.
 */
export function relevantNodesForScene(
  graph: StoryGraph,
  scene: SceneCard | null,
): StoryNode[] {
  if (!scene) {
    return graph.nodes.filter((n) => n.kind === 'tokoh' || n.kind === 'tempat')
  }
  const seeds = new Set<string>()
  if (scene.povCharacterId) {
    const pov = graph.nodes.find((n) => n.sourceKey === `karakter:${scene.povCharacterId}`)
    if (pov) seeds.add(pov.id)
  }
  const lokasi = scene.lokasi.trim().toLowerCase()
  if (lokasi) {
    for (const node of graph.nodes) {
      if (node.kind === 'tempat' && node.name.trim().toLowerCase() === lokasi) {
        seeds.add(node.id)
      }
    }
  }
  if (seeds.size === 0) {
    return graph.nodes.filter((n) => n.kind === 'tokoh' || n.kind === 'tempat')
  }
  const keep = new Set(seeds)
  for (const edge of graph.edges) {
    if (seeds.has(edge.from)) keep.add(edge.to)
    if (seeds.has(edge.to)) keep.add(edge.from)
  }
  return graph.nodes.filter((n) => keep.has(n.id))
}
