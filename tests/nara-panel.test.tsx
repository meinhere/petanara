import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import NaraPanel from '../src/features/mentor/NaraPanel'
import NaraDock from '../src/features/mentor/NaraDock'
import { useAppStore } from '../src/lib/store'
import { useSyncStore } from '../src/lib/sync/store'
import { setNaraTransportForTests } from '../src/lib/naraClient'
import { createEmptyState } from '../src/lib/types'

describe('panel Nara in-app', () => {
  beforeEach(() => {
    const state = createEmptyState()
    state.project.logline = 'Pemburu naga menerima kontrak terakhir.'
    useAppStore.setState({ data: state, loaded: true })
    useSyncStore.setState({
      status: 'synced',
      user: { id: 'u1', email: 'admin@petanara.local' },
    })
  })

  afterEach(() => {
    setNaraTransportForTests(null)
  })

  it('analisis bab menampilkan laporan, Terima memasukkan usulan ke Peta Cerita', async () => {
    setNaraTransportForTests(async () => ({
      data: {
        laporan: {
          ringkasan: 'Hook kuat, taruhan belum terasa.',
          temuan: [
            {
              kategori: 'Taruhan',
              keparahan: 'tinggi',
              bukti: 'Arka memburu naga.',
              saran: 'Sebutkan harga kegagalan lebih awal.',
            },
          ],
          pertanyaan: ['Apa yang hilang bila Arka gagal?'],
          usulan_fakta: [
            {
              jenis: 'node',
              isi: 'Darma, pemburu senior, perlu masuk Peta Cerita.',
              node_kind: 'tokoh',
              nama: 'Darma',
            },
          ],
        },
        kredit_tersisa: 147,
        penyedia: 'Cloudflare · uji',
      },
      error: null,
    }))

    render(
      <NaraPanel editor={{ label: 'Bab 1', judul: 'Kontrak Terakhir', teks: 'Arka memburu naga.' }} />,
    )
    await userEvent.click(screen.getByRole('button', { name: /Analisis bab/ }))

    expect(await screen.findByText('Hook kuat, taruhan belum terasa.')).toBeInTheDocument()
    expect(screen.getByText(/Kredit tersisa 147\/150/)).toBeInTheDocument()
    expect(screen.getByText(/Darma, pemburu senior/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Terima/ }))
    const graph = useAppStore.getState().data.project.storyGraph
    expect(graph.nodes.some((node) => node.name === 'Darma')).toBe(true)
    expect(screen.getByText(/Diterima — masuk Peta Cerita/)).toBeInTheDocument()
  })

  it('kuota habis menampilkan pesan jujur', async () => {
    setNaraTransportForTests(async () => ({
      data: null,
      error: {
        context: new Response(
          JSON.stringify({
            code: 'kuota-habis',
            pesan: 'Jatah kredit Nara hari ini habis. Kembali besok, atau gunakan salin-prompt.',
            kredit_tersisa: 0,
          }),
          { status: 429, headers: { 'Content-Type': 'application/json' } },
        ),
      },
    }))

    render(
      <NaraPanel editor={{ label: 'Bab 1', judul: 'Kontrak Terakhir', teks: 'Arka memburu naga.' }} />,
    )
    await userEvent.click(screen.getByRole('button', { name: /Analisis bab/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Jatah kredit Nara hari ini habis/)
  })

  it('penyedia gagal menampilkan diagnostik kecil untuk dilaporkan', async () => {
    setNaraTransportForTests(async () => ({
      data: null,
      error: {
        context: new Response(
          JSON.stringify({
            code: 'penyedia-gagal',
            pesan: 'Penyedia AI gratis sedang tidak bisa menjawab.',
            diagnostik: 'Cloudflare: jawaban bukan JSON · model @cf/google/gemma-4-26b-a4b-it',
            kredit_tersisa: 150,
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        ),
      },
    }))

    render(
      <NaraPanel editor={{ label: 'Bab 1', judul: 'Kontrak Terakhir', teks: 'Arka memburu naga.' }} />,
    )
    await userEvent.click(screen.getByRole('button', { name: /Analisis bab/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/tidak bisa menjawab/)
    expect(screen.getByText(/Diagnostik: Cloudflare: jawaban bukan JSON/)).toBeInTheDocument()
  })

  it('kegagalan jaringan tanpa badan error tetap menampilkan diagnostik', async () => {
    const err = new Error('Failed to send a request to the Edge Function')
    err.name = 'FunctionsFetchError'
    setNaraTransportForTests(async () => ({
      data: null,
      error: Object.assign(err, { context: new TypeError('Failed to fetch') }),
    }))

    render(
      <NaraPanel editor={{ label: 'Bab 1', judul: 'Kontrak Terakhir', teks: 'Arka memburu naga.' }} />,
    )
    await userEvent.click(screen.getByRole('button', { name: /Analisis bab/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/tidak bisa menjawab/)
    expect(screen.getByText(/Diagnostik: FunctionsFetchError/)).toBeInTheDocument()
  })

  it('tombol ikon kanan membuka drawer, tutup dan Esc menutupnya', async () => {
    setNaraTransportForTests(async () => ({ data: null, error: null }))
    const { container } = render(<NaraDock stageId="dermaga-premis" />)
    const drawer = container.querySelector('.nara-drawer')

    const fab = screen.getByRole('button', { name: 'Buka Nara' })
    expect(fab).toHaveAttribute('aria-expanded', 'false')
    expect(drawer).toHaveAttribute('aria-hidden', 'true')

    await userEvent.click(fab)
    expect(fab).toHaveAttribute('aria-expanded', 'true')
    expect(drawer).toHaveAttribute('aria-hidden', 'false')
    expect(drawer).toHaveClass('nara-drawer-open')
    expect(screen.getByRole('button', { name: /Uji tahap ini/ })).toBeInTheDocument()
    expect(screen.getByText(/Konteks aktif:/)).toBeInTheDocument()
    // Scroll body dikunci selama drawer terbuka agar tidak merembet
    // ke halaman belakang dan menggerakkan chrome browser HP.
    expect(document.body.style.position).toBe('fixed')
    expect(document.body.style.overflow).toBe('hidden')
    // Header panel di luar area scroll: header sticky di dalam
    // kontainer scroll berkedip di HP saat isi digulir.
    const head = container.querySelector('.mentor-head')
    const scrollArea = container.querySelector('.nara-scroll')
    expect(scrollArea).not.toBeNull()
    expect(head?.closest('.nara-scroll')).toBeNull()
    expect(scrollArea?.contains(screen.getByText(/Konteks aktif:/))).toBe(true)

    await userEvent.click(screen.getByRole('button', { name: 'Tutup Nara' }))
    expect(fab).toHaveAttribute('aria-expanded', 'false')
    expect(document.body.style.position).toBe('')
    expect(document.body.style.overflow).toBe('')

    await userEvent.click(fab)
    await userEvent.keyboard('{Escape}')
    expect(fab).toHaveAttribute('aria-expanded', 'false')
  })

  it('belum login: aksi disembunyikan, salin-prompt tetap ada di tahap', () => {
    useSyncStore.setState({ status: 'signed-out', user: null })
    setNaraTransportForTests(async () => ({ data: null, error: null }))
    render(<NaraPanel stageId="dermaga-premis" />)
    expect(screen.getByText(/Masuk dulu dengan akun PetaNara/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Uji tahap ini/ })).not.toBeInTheDocument()
    expect(screen.getByText(/salin-prompt ke AI pilihanmu/)).toBeInTheDocument()
  })
})
