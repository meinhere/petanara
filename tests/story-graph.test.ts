import { describe, expect, it } from 'vitest'
import { createEmptyState, type ProjectData } from '../src/lib/types'
import { migrateState } from '../src/lib/repository'
import {
  addStoryEdge,
  addStoryNode,
  graphSummaryLines,
  highlightSet,
  normalizeStoryGraph,
  relevantNodesForScene,
  removeStoryEdge,
  removeStoryNode,
  searchNodes,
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
