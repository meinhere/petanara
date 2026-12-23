import { describe, expect, it } from 'vitest'
import { createEmptyState, type ProjectData } from '../src/lib/types'
import { migrateState } from '../src/lib/repository'
import {
  addStoryEdge,
  addStoryNode,
  connectCandidates,
  graphSummaryLines,
  highlightSet,
  isTidyLayout,
  normalizeStoryGraph,
  PROFILE_FIELDS,
  PROFILE_GROUPS,
  relevantNodesForScene,
  removeStoryEdge,
  removeStoryNode,
  searchNodes,
  TIDY_COLUMN_ORDER,
  TIDY_SPACING,
  tidyStoryGraph,
  updateStoryNode,
  visibleNodes,
} from '../src/lib/storyGraph'
import { mentorVariants } from '../src/features/mentor/prompts'

function projectWithCast(): ProjectData {
  const state = createEmptyState()
  return {
    ...state.project,
    lokasi: ['Sarang Api Terakhir', 'Kota Seribu Jerat', ''],
    characters: [
      {
        id: 'arka',
        nama: 'Arka',
        peran: 'protagonis',
        keinginan: 'Melunasi utang',
        kebutuhan: 'Memilih ikatan',
        luka: 'Dianggap remeh',
        kebohongan: 'Semua naga harus diburu',
        relasi: 'Arka → Kael: pasangan jiwa',
        catatan: '',
      },
      {
        id: 'kael',
        nama: 'Kael',
        peran: 'antagonis',
        keinginan: 'Hidup',
        kebutuhan: 'Dipercaya',
        luka: '',
        kebohongan: '',
        relasi: '',
        catatan: '',
      },
    ],
    outline: [
      {
        id: 'bab-1',
        judul: 'Kontrak Terakhir',
        isi: '',
        content: { doc: null, text: 'Arka memburu naga.' },
      },
    ],
    scenes: [
      {
        id: 'scene-1',
        babId: 'bab-1',
        urutan: 1,
        judul: 'Kawah',
        povCharacterId: 'arka',
        lokasi: 'Sarang Api Terakhir',
        tujuan: '',
        halangan: '',
        hasil: '',
        content: { doc: null, text: 'Api biru menyala.' },
      },
    ],
  }
}

describe('migrasi Peta Cerita', () => {
  it('menumbuhkan node awal dari karakter dan lokasi, idempoten', () => {
    const project = projectWithCast()
    const first = normalizeStoryGraph(undefined, project)
    expect(first.nodes.map((n) => n.name)).toEqual([
      'Arka',
      'Kael',
      'Sarang Api Terakhir',
      'Kota Seribu Jerat',
    ])
    expect(first.nodes[0]?.profile.tujuanLuar).toBe('Melunasi utang')
    // Edge relasi semaian dari field relasi tahap 3.
    expect(first.edges).toHaveLength(1)
    expect(first.edges[0]?.label).toContain('pasangan jiwa')

    const second = normalizeStoryGraph(first, project)
    expect(second).toEqual(first)
  })

  it('nama node tertaut mengikuti sumber; node terhapus tidak tumbuh lagi', () => {
    const project = projectWithCast()
    const graph = normalizeStoryGraph(undefined, project)
    const renamed = {
      ...project,
      characters: project.characters.map((c) =>
        c.id === 'arka' ? { ...c, nama: 'Arka Baru' } : c,
      ),
    }
    expect(normalizeStoryGraph(graph, renamed).nodes[0]?.name).toBe('Arka Baru')

    const removed = removeStoryNode(graph, graph.nodes[0]!.id)
    const regrown = normalizeStoryGraph(removed, project)
    expect(regrown.nodes.some((n) => n.name === 'Arka')).toBe(false)
    expect(regrown.edges).toHaveLength(0)
  })

  it('edge semaian yang dihapus tidak tumbuh lagi', () => {
    const project = projectWithCast()
    const graph = normalizeStoryGraph(undefined, project)
    const removed = removeStoryEdge(graph, graph.edges[0]!.id)
    expect(normalizeStoryGraph(removed, project).edges).toHaveLength(0)
  })

  it('migrasi skema 5 ke 6 tidak mengubah naskah sepatah kata pun', () => {
    const project = projectWithCast()
    const legacy = {
      schemaVersion: 5,
      project: { ...project, storyGraph: undefined },
      completed: [],
      celebrationSeen: false,
      updatedAt: '2026-12-22T00:00:00.000Z',
    }
    const migrated = migrateState(JSON.parse(JSON.stringify(legacy)))
    expect(migrated.schemaVersion).toBe(7)
    expect(migrated.project.outline[0]?.content.text).toBe('Arka memburu naga.')
    expect(migrated.project.scenes[0]?.content.text).toBe('Api biru menyala.')
    expect(migrated.project.storyGraph.nodes).toHaveLength(4)
    // Deterministik: migrasi ulang hasil migrasi stabil (hash aman).
    const again = migrateState(JSON.parse(JSON.stringify(migrated)))
    expect(again.project.storyGraph).toEqual(migrated.project.storyGraph)
  })

  it('membatasi ukuran graph dan memotong field raksasa', () => {
    const project = projectWithCast()
    const raw = {
      nodes: Array.from({ length: 400 }, (_, i) => ({
        id: `n${i}`,
        kind: 'tokoh',
        name: 'x'.repeat(500),
        x: 0,
        y: 0,
        profile: { latar: 'y'.repeat(9000) },
      })),
      edges: [{ id: 'e1', from: 'n0', to: 'tidak-ada', kind: 'hubungan', label: 'z'.repeat(500) }],
      dismissedSources: [],
    }
    const graph = normalizeStoryGraph(raw, project)
    expect(graph.nodes.length).toBeLessThanOrEqual(300)
    expect(graph.nodes[0]?.name.length).toBeLessThanOrEqual(120)
    expect(graph.nodes[0]?.profile.latar?.length).toBeLessThanOrEqual(2000)
    expect(graph.edges).toHaveLength(0)
  })
})

describe('CRUD, filter, sorot, cari', () => {
  it('tambah/sunting/hapus node dan edge tujuan-halangan', () => {
    const project = projectWithCast()
    let graph = normalizeStoryGraph(undefined, project)
    const arka = graph.nodes.find((n) => n.name === 'Arka')!
    const tujuan = addStoryNode(graph, 'tujuan', 'Melindungi Kael')
    graph = tujuan.graph
    const halangan = addStoryNode(graph, 'halangan', 'Musim berburu pasangan jiwa')
    graph = halangan.graph
    graph = addStoryEdge(graph, arka.id, tujuan.node!.id, 'tujuan', 'mengejar').graph
    graph = addStoryEdge(graph, halangan.node!.id, tujuan.node!.id, 'halangan', 'menghalangi').graph
    expect(graph.edges).toHaveLength(3)

    graph = updateStoryNode(graph, tujuan.node!.id, {
      profile: { taruhan: 'Kael mati' },
      status: 'aktif',
    })
    expect(graph.nodes.find((n) => n.id === tujuan.node!.id)?.profile.taruhan).toBe('Kael mati')

    const highlight = highlightSet(graph, arka.id)
    expect(highlight?.has(tujuan.node!.id)).toBe(true)
    expect(highlight?.has(halangan.node!.id)).toBe(false)

    expect(visibleNodes(graph, new Set(['tujuan'])).map((n) => n.name)).toEqual([
      'Melindungi Kael',
    ])
    expect(searchNodes(graph, 'musim berburu').map((n) => n.kind)).toEqual(['halangan'])

    graph = removeStoryNode(graph, tujuan.node!.id)
    expect(graph.edges).toHaveLength(1)
  })
})

describe('integrasi prompt dan referensi', () => {
  it('ringkasan graph masuk prompt Nara', () => {
    const project = projectWithCast()
    const graph = normalizeStoryGraph(undefined, project)
    const lines = graphSummaryLines(graph)
    expect(lines.join('\n')).toContain('Arka')
    expect(lines.join('\n')).toContain('pasangan jiwa')

    const state = { ...createEmptyState(), project: { ...project, storyGraph: graph } }
    const variants = mentorVariants('kota-karakter', state)
    expect(variants[0]?.prompt).toContain('Peta cerita saya')
    expect(variants[0]?.prompt).toContain('Kael')
  })

  it('node relevan scene: POV, tempat, dan tetangganya', () => {
    const project = projectWithCast()
    const graph = normalizeStoryGraph(undefined, project)
    const relevant = relevantNodesForScene(graph, project.scenes[0]!)
    expect(relevant.map((n) => n.name).sort()).toEqual([
      'Arka',
      'Kael',
      'Sarang Api Terakhir',
    ])
  })
})

describe('rapikan peta', () => {
  function scatteredGraph() {
    const project = projectWithCast()
    let graph = normalizeStoryGraph(undefined, project)
    // Sebar posisi manual yang berantakan + tambah jenis lain.
    graph = {
      ...graph,
      nodes: graph.nodes.map((node, index) => ({
        ...node,
        x: 900 - index * 173,
        y: 640 - index * 211,
      })),
    }
    graph = addStoryNode(graph, 'faksi', 'Serikat Pemburu Jerat', { x: 40, y: 40 }).graph
    graph = addStoryNode(graph, 'tujuan', 'Melindungi Kael', { x: 500, y: 90 }).graph
    graph = addStoryNode(graph, 'halangan', 'Musim berburu', { x: 120, y: 700 }).graph
    graph = addStoryNode(graph, 'tokoh', 'Bimo', { x: 760, y: 300 }).graph
    const arka = graph.nodes.find((n) => n.name === 'Arka')!
    const tujuan = graph.nodes.find((n) => n.name === 'Melindungi Kael')!
    graph = addStoryEdge(graph, arka.id, tujuan.id, 'tujuan', 'mengejar').graph
    return graph
  }

  it('deterministik: input sama menghasilkan posisi sama, dan idempoten', () => {
    const graph = scatteredGraph()
    const first = tidyStoryGraph(graph)
    const second = tidyStoryGraph(graph)
    expect(second).toEqual(first)
    expect(tidyStoryGraph(first)).toEqual(first)
    expect(isTidyLayout(first)).toBe(true)
    expect(isTidyLayout(graph)).toBe(false)
  })

  it('semua simpul terposisikan dalam kolom per jenis urut nama', () => {
    const graph = scatteredGraph()
    const tidy = tidyStoryGraph(graph)
    expect(tidy.nodes).toHaveLength(graph.nodes.length)
    const byKind = new Map<string, typeof tidy.nodes>()
    for (const node of tidy.nodes) {
      byKind.set(node.kind, [...(byKind.get(node.kind) ?? []), node])
    }
    // Kolom dari kiri ke kanan mengikuti urutan tokoh, faksi, tempat,
    // tujuan, halangan.
    const columnX = TIDY_COLUMN_ORDER.filter((kind) => byKind.has(kind)).map(
      (kind) => byKind.get(kind)![0]!.x,
    )
    expect(columnX).toEqual([...columnX].sort((a, b) => a - b))
    expect(new Set(columnX).size).toBe(columnX.length)
    for (const nodes of byKind.values()) {
      expect(new Set(nodes.map((n) => n.x)).size).toBe(1)
      const byY = [...nodes].sort((a, b) => a.y - b.y)
      expect(byY.map((n) => n.name)).toEqual(
        [...nodes].map((n) => n.name).sort((a, b) => a.localeCompare(b, 'id')),
      )
    }
  })

  it('jarak minimum antar simpul cukup agar label tidak bertabrakan', () => {
    const tidy = tidyStoryGraph(scatteredGraph())
    for (const a of tidy.nodes) {
      for (const b of tidy.nodes) {
        if (a.id >= b.id) continue
        const separated =
          Math.abs(a.x - b.x) >= TIDY_SPACING.column ||
          Math.abs(a.y - b.y) >= TIDY_SPACING.row
        expect(separated).toBe(true)
      }
    }
    // Simpul kanvas 176x58: jarak pusat harus melampaui ukurannya.
    expect(TIDY_SPACING.column).toBeGreaterThan(176 + 48)
    expect(TIDY_SPACING.row).toBeGreaterThan(58 + 48)
  })

  it('hanya posisi berubah: isi, nama, profil, dan garis utuh', () => {
    const graph = scatteredGraph()
    const tidy = tidyStoryGraph(graph)
    expect(tidy.edges).toEqual(graph.edges)
    expect(tidy.dismissedSources).toEqual(graph.dismissedSources)
    for (const [index, node] of tidy.nodes.entries()) {
      const before = graph.nodes[index]!
      expect({ ...node, x: before.x, y: before.y }).toEqual(before)
    }
  })

  it('graph kosong dan satu simpul aman dirapikan', () => {
    const empty = { nodes: [], edges: [], dismissedSources: [], dismissedEdges: [] }
    expect(tidyStoryGraph(empty)).toEqual(empty)
    const single = addStoryNode(empty, 'tokoh', 'Arka', { x: 999, y: 888 }).graph
    const tidy = tidyStoryGraph(single)
    expect(tidy.nodes[0]?.name).toBe('Arka')
    expect(isTidyLayout(tidy)).toBe(true)
  })
})

describe('kelompok field kartu profil', () => {
  it('setiap field muncul tepat sekali dalam kelompok jenisnya', () => {
    for (const kind of Object.keys(PROFILE_FIELDS) as (keyof typeof PROFILE_FIELDS)[]) {
      const grouped = PROFILE_GROUPS[kind].flatMap((group) => group.fields)
      expect([...grouped].sort()).toEqual(
        PROFILE_FIELDS[kind].map((field) => field.key).sort(),
      )
      expect(new Set(grouped).size).toBe(grouped.length)
      for (const group of PROFILE_GROUPS[kind]) {
        expect(group.title.trim()).not.toBe('')
        expect(group.hint.trim()).not.toBe('')
      }
    }
  })
})

describe('pemilih Hubungkan ke', () => {
  function pickerGraph() {
    let graph = normalizeStoryGraph(undefined, projectWithCast())
    const add = (kind: Parameters<typeof addStoryNode>[1], name: string) => {
      const result = addStoryNode(graph, kind, name)
      graph = result.graph
      return result.node!
    }
    const laras = add('tokoh', 'Laras')
    const bram = add('tokoh', 'Bram')
    const tujuan = add('tujuan', 'Melindungi Kael')
    const halangan = add('halangan', 'Musim berburu pasangan jiwa')
    const arka = graph.nodes.find((n) => n.name === 'Arka')!
    const kael = graph.nodes.find((n) => n.name === 'Kael')!
    // Arka–Kael sudah terhubung dari migrasi relasi; tambah Arka→tujuan.
    graph = addStoryEdge(graph, arka.id, tujuan.id, 'tujuan', 'mengejar').graph
    return { graph, arka, kael, laras, bram, tujuan, halangan }
  }

  it('mengecualikan asal, berkelompok per jenis urut nama, menandai sudah terhubung', () => {
    const { graph, arka } = pickerGraph()
    const result = connectCandidates(graph, arka.id)
    const all = result.groups.flatMap((g) => g.candidates)
    expect(all.some((c) => c.node.id === arka.id)).toBe(false)
    expect(result.groups.map((g) => g.kind)).toEqual(['tokoh', 'tempat', 'tujuan', 'halangan'])
    const tokoh = result.groups.find((g) => g.kind === 'tokoh')!.candidates
    expect(tokoh.map((c) => c.node.name)).toEqual(['Bram', 'Kael', 'Laras'])
    expect(tokoh.find((c) => c.node.name === 'Kael')?.connected).toBe(true)
    expect(tokoh.find((c) => c.node.name === 'Laras')?.connected).toBe(false)
    const tujuan = result.groups.find((g) => g.kind === 'tujuan')!.candidates
    expect(tujuan[0]?.connected).toBe(true)
    expect(result.total).toBe(graph.nodes.length - 1)
  })

  it('cari nama dan filter jenis mempersempit hasil, tetap berkelompok', () => {
    const { graph, arka } = pickerGraph()
    const searched = connectCandidates(graph, arka.id, { query: 'kael' })
    expect(searched.groups.map((g) => g.kind)).toEqual(['tokoh', 'tujuan'])
    expect(searched.total).toBe(2)
    const filtered = connectCandidates(graph, arka.id, { kind: 'halangan' })
    expect(filtered.groups).toHaveLength(1)
    expect(filtered.groups[0]?.candidates.map((c) => c.node.name)).toEqual([
      'Musim berburu pasangan jiwa',
    ])
    const empty = connectCandidates(graph, arka.id, { query: 'tidak-ada' })
    expect(empty.total).toBe(0)
    expect(empty.groups).toEqual([])
  })

  it('terakhir disentuh di atas tanpa duplikat di kelompok, hormati cari/filter', () => {
    const { graph, arka, laras, bram } = pickerGraph()
    const result = connectCandidates(graph, arka.id, {
      recentIds: [laras.id, arka.id, bram.id, laras.id],
    })
    expect(result.recent.map((c) => c.node.name)).toEqual(['Laras', 'Bram'])
    const tokoh = result.groups.find((g) => g.kind === 'tokoh')!.candidates
    expect(tokoh.map((c) => c.node.name)).toEqual(['Kael'])
    expect(result.total).toBe(graph.nodes.length - 1)
    const filtered = connectCandidates(graph, arka.id, {
      kind: 'tujuan',
      recentIds: [laras.id],
    })
    expect(filtered.recent).toEqual([])
  })
})
