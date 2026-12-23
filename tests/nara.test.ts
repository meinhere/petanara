import { describe, expect, it } from 'vitest'
import {
  applyNaraSuggestion,
  buildEditorRequest,
  jakartaDateKey,
  NARA_ACTIONS,
  NARA_DAILY_CREDITS,
  normalizeNaraReports,
  parseNaraReport,
  projectContextText,
  toNaraReport,
} from '../src/lib/nara'
import { callNara, setNaraTransportForTests } from '../src/lib/naraClient'
import { migrateState } from '../src/lib/repository'
import { createEmptyState, type NaraSuggestion } from '../src/lib/types'
import { normalizeStoryGraph } from '../src/lib/storyGraph'

describe('kredit aksi Nara', () => {
  it('tanya bebas 1, analisis bab 3, mendalam 5, jatah 150/hari', () => {
    expect(NARA_ACTIONS['tanya-bebas'].kredit).toBe(1)
    expect(NARA_ACTIONS['uji-tahap'].kredit).toBe(1)
    expect(NARA_ACTIONS['analisis-bab'].kredit).toBe(3)
    expect(NARA_ACTIONS['cek-konsistensi'].kredit).toBe(3)
    expect(NARA_ACTIONS['analisis-mendalam'].kredit).toBe(5)
    expect(NARA_ACTIONS['analisis-mendalam'].berat).toBe(true)
    expect(NARA_DAILY_CREDITS).toBe(150)
  })

  it('tanggal kuota mengikuti Asia/Jakarta', () => {
    // 2026-12-23T17:30Z = 24 Desember 00.30 WIB.
    expect(jakartaDateKey(new Date('2026-12-23T17:30:00Z'))).toBe('2026-12-24')
    expect(jakartaDateKey(new Date('2026-12-23T16:30:00Z'))).toBe('2026-12-23')
  })
})

describe('konteks Nara terbatas', () => {
  it('ringkasan proyek memuat logline + peta, konteks bab terpotong jujur', () => {
    const state = createEmptyState()
    state.project.logline = 'Pemburu naga menerima kontrak terakhir.'
    state.project.characters = [
      {
        id: 'arka', nama: 'Arka', peran: 'protagonis', keinginan: 'melunasi utang',
        kebutuhan: 'memilih ikatan', luka: '', kebohongan: '', relasi: '', catatan: '',
      },
    ]
    state.project.storyGraph = normalizeStoryGraph(undefined, state.project)
    expect(projectContextText(state)).toContain('Pemburu naga')
    expect(projectContextText(state)).toContain('Arka')

    const payload = buildEditorRequest(
      state,
      'Bab 1',
      'Kontrak Terakhir',
      'x'.repeat(20_000),
      'analisis-bab',
    )
    expect(payload.konteksFokus.length).toBeLessThan(10_000)
    expect(payload.konteksFokus).toContain('[terpotong')
  })
})

describe('parsing laporan penyedia', () => {
  it('menerima JSON berpagar kode dan membatasi isi', () => {
    const parsed = parseNaraReport(
      'Berikut laporannya:\n```json\n{"ringkasan":"Kuat.","temuan":[{"kategori":"Hook","keparahan":"tinggi","bukti":"Arka memburu.","saran":"Tajamkan taruhan."}],"pertanyaan":["Kenapa sekarang?"],"usulan_fakta":[{"jenis":"node","isi":"Tokoh Darma perlu masuk peta.","node_kind":"tokoh","nama":"Darma"}]}\n```',
    )
    expect(parsed?.ringkasan).toBe('Kuat.')
    expect(parsed?.temuan[0]?.keparahan).toBe('tinggi')
    expect(parsed?.usulan[0]?.nama).toBe('Darma')
  })

  it('menolak jawaban tanpa ringkasan', () => {
    expect(parseNaraReport('maaf, tidak bisa')).toBeNull()
    expect(parseNaraReport({ temuan: [] })).toBeNull()
  })
})

describe('usulan fakta diterima masuk Peta Cerita', () => {
  function baseGraph() {
    const state = createEmptyState()
    state.project.characters = [
      {
        id: 'arka', nama: 'Arka', peran: 'protagonis', keinginan: '',
        kebutuhan: '', luka: '', kebohongan: '', relasi: '', catatan: '',
      },
    ]
    return normalizeStoryGraph(undefined, state.project)
  }
  const suggestion = (patch: Partial<NaraSuggestion>): NaraSuggestion => ({
    id: 's1',
    jenis: 'node',
    isi: 'Usulan uji.',
    status: 'menunggu',
    ...patch,
  })

  it('node baru ditambahkan sekali, duplikat tidak digandakan', () => {
    const graph = baseGraph()
    const first = applyNaraSuggestion(
      graph,
      suggestion({ nodeKind: 'tokoh', nama: 'Darma', isi: 'Pemburu senior.' }),
    )
    expect(first.graph.nodes.some((n) => n.name === 'Darma')).toBe(true)
    const second = applyNaraSuggestion(
      first.graph,
      suggestion({ nodeKind: 'tokoh', nama: 'Darma', isi: 'Lagi.' }),
    )
    expect(second.graph.nodes.filter((n) => n.name === 'Darma')).toHaveLength(1)
  })

  it('edge membuat node tujuan yang belum ada lalu garisnya', () => {
    const graph = baseGraph()
    const applied = applyNaraSuggestion(
      graph,
      suggestion({
        jenis: 'edge',
        dari: 'Arka',
        ke: 'Melindungi Kael',
        edgeKind: 'tujuan',
        label: 'mengejar',
        isi: 'Arka mengejar tujuan melindungi Kael.',
      }),
    )
    expect(applied.graph.nodes.some((n) => n.name === 'Melindungi Kael')).toBe(true)
    expect(applied.graph.edges).toHaveLength(1)
    expect(applied.graph.edges[0]?.kind).toBe('tujuan')
  })

  it('catatan menempel ke node target', () => {
    const graph = baseGraph()
    const applied = applyNaraSuggestion(
      graph,
      suggestion({ jenis: 'catatan', target: 'Arka', isi: 'Takut kehilangan Laras.' }),
    )
    const arka = applied.graph.nodes.find((n) => n.name === 'Arka')
    expect(arka?.profile.catatan).toContain('Takut kehilangan Laras.')
  })
})

describe('migrasi skema 7 riwayat laporan', () => {
  it('dokumen skema 6 naik ke 7, naskah utuh, laporan kosong', () => {
    const state = createEmptyState()
    const raw = JSON.parse(JSON.stringify(state)) as Record<string, unknown>
    raw.schemaVersion = 6
    const project = raw.project as Record<string, unknown>
    delete project.naraReports
    project.outline = [
      {
        id: 'bab-1', judul: 'Kontrak Terakhir', isi: '',
        content: { doc: null, text: 'Arka memburu naga terakhir.' },
      },
    ]
    const migrated = migrateState(raw)
    expect(migrated.schemaVersion).toBe(7)
    expect(migrated.project.naraReports).toEqual([])
    expect(migrated.project.outline[0]?.content.text).toBe('Arka memburu naga terakhir.')
  })

  it('normalisasi laporan membuang yang rusak dan membatasi 20', () => {
    const reports = Array.from({ length: 25 }, (_, i) =>
      toNaraReport(
        { ringkasan: `Laporan ${i}`, temuan: [], pertanyaan: [], usulan: [] },
        'uji-tahap',
        'Tahap uji',
        undefined,
        '2026-12-23T00:00:00.000Z',
      ),
    )
    const normalized = normalizeNaraReports([...reports, { rusak: true }, 'x'])
    expect(normalized).toHaveLength(20)
    expect(normalized[19]?.ringkasan).toBe('Laporan 24')
  })
})

describe('klien Nara dengan transport mock', () => {
  it('laporan valid + kredit tersisa diteruskan', async () => {
    setNaraTransportForTests(async () => ({
      data: {
        laporan: {
          ringkasan: 'Bab ini bekerja.',
          temuan: [],
          pertanyaan: [],
          usulan_fakta: [],
        },
        kredit_tersisa: 27,
        penyedia: 'Cloudflare · uji',
      },
      error: null,
    }))
    try {
      const result = await callNara({
        aksi: 'analisis-bab',
        konteksLabel: 'Bab 1',
        konteksProyek: 'proyek',
        konteksFokus: 'bab',
      })
      expect(result.report.ringkasan).toBe('Bab ini bekerja.')
      expect(result.kreditTersisa).toBe(27)
    } finally {
      setNaraTransportForTests(null)
    }
  })

  it('kuota habis menjadi error jujur berkode kuota-habis', async () => {
    setNaraTransportForTests(async () => ({
      data: null,
      error: {
        context: new Response(
          JSON.stringify({ code: 'kuota-habis', pesan: 'Habis.', kredit_tersisa: 0 }),
          { status: 429, headers: { 'Content-Type': 'application/json' } },
        ),
      },
    }))
    try {
      await expect(
        callNara({
          aksi: 'analisis-bab',
          konteksLabel: 'Bab 1',
          konteksProyek: 'proyek',
          konteksFokus: 'bab',
        }),
      ).rejects.toMatchObject({ code: 'kuota-habis', kreditTersisa: 0 })
    } finally {
      setNaraTransportForTests(null)
    }
  })

  it('penyedia gagal meneruskan diagnostik aman dari Edge Function', async () => {
    setNaraTransportForTests(async () => ({
      data: null,
      error: {
        context: new Response(
          JSON.stringify({
            code: 'penyedia-gagal',
            pesan: 'Penyedia AI gratis sedang tidak bisa menjawab.',
            diagnostik:
              'Cloudflare HTTP 401 · model @cf/google/gemma-4-26b-a4b-it · kode 10000 | Groq: tidak dikonfigurasi',
            kredit_tersisa: 150,
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        ),
      },
    }))
    try {
      await expect(
        callNara({
          aksi: 'analisis-bab',
          konteksLabel: 'Bab 1',
          konteksProyek: 'proyek',
          konteksFokus: 'bab',
        }),
      ).rejects.toMatchObject({
        code: 'penyedia-gagal',
        kreditTersisa: 150,
        diagnostik: expect.stringContaining('Cloudflare HTTP 401'),
      })
    } finally {
      setNaraTransportForTests(null)
    }
  })
  it('context non-JSON status 500 tetap menghasilkan diagnostik klien', async () => {
    const err = new Error('Edge Function returned a non-2xx status code')
    err.name = 'FunctionsHttpError'
    setNaraTransportForTests(async () => ({
      data: null,
      error: Object.assign(err, {
        context: new Response('Internal Server Error', { status: 500 }),
      }),
    }))
    try {
      await expect(
        callNara({
          aksi: 'analisis-bab',
          konteksLabel: 'Bab 1',
          konteksProyek: 'proyek',
          konteksFokus: 'bab',
        }),
      ).rejects.toMatchObject({
        code: 'penyedia-gagal',
        diagnostik: expect.stringContaining('FunctionsHttpError'),
      })
      await expect(
        callNara({
          aksi: 'analisis-bab',
          konteksLabel: 'Bab 1',
          konteksProyek: 'proyek',
          konteksFokus: 'bab',
        }),
      ).rejects.toMatchObject({
        diagnostik: expect.stringContaining('HTTP 500'),
      })
    } finally {
      setNaraTransportForTests(null)
    }
  })

  it('FunctionsFetchError (context error fetch, bukan Response) menghasilkan diagnostik', async () => {
    const err = new Error('Failed to send a request to the Edge Function')
    err.name = 'FunctionsFetchError'
    setNaraTransportForTests(async () => ({
      data: null,
      error: Object.assign(err, { context: new TypeError('Failed to fetch') }),
    }))
    try {
      await expect(
        callNara({
          aksi: 'analisis-bab',
          konteksLabel: 'Bab 1',
          konteksProyek: 'proyek',
          konteksFokus: 'bab',
        }),
      ).rejects.toMatchObject({
        code: 'penyedia-gagal',
        diagnostik: expect.stringContaining('FunctionsFetchError'),
      })
    } finally {
      setNaraTransportForTests(null)
    }
  })

  it('error jaringan tanpa context dan transport melempar tetap berdiagnostik', async () => {
    setNaraTransportForTests(async () => {
      throw new TypeError('Failed to fetch')
    })
    try {
      await expect(
        callNara({
          aksi: 'analisis-bab',
          konteksLabel: 'Bab 1',
          konteksProyek: 'proyek',
          konteksFokus: 'bab',
        }),
      ).rejects.toMatchObject({
        code: 'jaringan',
        diagnostik: expect.stringContaining('TypeError'),
      })
    } finally {
      setNaraTransportForTests(null)
    }
  })
})
