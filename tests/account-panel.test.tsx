import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountMenu, AccountSection, SyncOverlays } from '../src/components/AccountPanel'
import { useSyncStore } from '../src/lib/sync/store'
import { useAppStore } from '../src/lib/store'

const initial = useSyncStore.getState()

beforeEach(() => {
  useSyncStore.setState({
    ...initial,
    status: 'disabled',
    user: null,
    lastSyncedAt: null,
    pendingPush: false,
    pendingChoice: null,
    notice: null,
    errorMessage: null,
    projects: [],
    activeProjectId: null,
  })
  useAppStore.setState({ books: [] })
})

describe('panel akun V2.0', () => {
  it('env kosong: tidak ada UI akun sama sekali', () => {
    const { container } = render(
      <>
        <AccountMenu />
        <AccountSection />
      </>,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('belum masuk: tombol Masuk membuka formulir email + kata sandi', async () => {
    const signIn = vi.fn(async () => undefined)
    useSyncStore.setState({ status: 'signed-out', signIn })
    render(<AccountMenu />)
    await userEvent.click(screen.getByRole('button', { name: /masuk/i }))
    await userEvent.type(screen.getByLabelText('Email'), 'sabil@example.com')
    await userEvent.type(screen.getByLabelText('Kata sandi'), 'rahasia123')
    await userEvent.click(screen.getByRole('button', { name: /masuk dan sinkronkan/i }))
    expect(signIn).toHaveBeenCalledWith('sabil@example.com', 'rahasia123')
  })

  it('sudah masuk: email, status tersinkron, dan tombol keluar tampil', async () => {
    useSyncStore.setState({
      status: 'synced',
      user: { id: 'user-1', email: 'sabil@example.com' },
      lastSyncedAt: '2026-12-22T08:20:00.000Z',
    })
    render(<AccountMenu />)
    await userEvent.click(screen.getByRole('button', { name: /akun/i }))
    expect(screen.getByText('sabil@example.com')).toBeInTheDocument()
    expect(screen.getByText(/tersinkron/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /keluar/i })).toBeInTheDocument()
  })

  it('offline: indikator jujur bahwa perubahan tersimpan di perangkat', async () => {
    useSyncStore.setState({
      status: 'offline',
      user: { id: 'user-1', email: 'sabil@example.com' },
      pendingPush: true,
    })
    render(<AccountSection />)
    expect(
      screen.getByText(/offline — perubahan tersimpan di perangkat/i),
    ).toBeInTheDocument()
  })

  it('dialog konflik menampilkan ringkasan pembeda dan tiga pilihan', async () => {
    const resolveChoice = vi.fn(async () => undefined)
    useSyncStore.setState({
      status: 'conflict',
      pendingChoice: {
        local: {
          title: 'Versi Laptop',
          wordCount: 1000,
          completedStages: 6,
          updatedAt: '2026-12-22T08:00:00.000Z',
        },
        cloud: {
          id: 'cloud-1',
          version: 3,
          documentHash: 'hash-cloud',
          title: 'Versi Cloud',
          wordCount: 2000,
          completedStages: 7,
          updatedAt: '2026-12-22T09:00:00.000Z',
        },
      },
      resolveChoice,
    })
    render(<SyncOverlays />)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Versi Laptop')).toBeInTheDocument()
    expect(screen.getByText('Versi Cloud')).toBeInTheDocument()
    expect(screen.getByText(/1\.000 kata · 6 dari 8 tahap/)).toBeInTheDocument()
    expect(screen.getByText(/2\.000 kata · 7 dari 8 tahap/)).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: /simpan keduanya/i }),
    )
    expect(resolveChoice).toHaveBeenCalledWith('both')
  })

  it('duplikat cloud: aktif berlabel tanpa tombol hapus, non-aktif hapus dua langkah', async () => {
    const deleteProject = vi.fn(async () => undefined)
    const duplicate = {
      title: 'Pemburu Naga di Atas Awan',
      wordCount: 6054,
      completedStages: 7,
      updatedAt: '2026-12-22T08:58:00.000Z',
      version: 1,
      documentHash: 'hash-duplikat',
    }
    useSyncStore.setState({
      status: 'synced',
      user: { id: 'user-1', email: 'sabil@example.com' },
      projects: [
        { ...duplicate, id: 'cloud-aktif' },
        { ...duplicate, id: 'cloud-duplikat' },
      ],
      activeProjectId: 'cloud-aktif',
      deleteProject,
    })
    render(<AccountSection />)
    expect(screen.getByText('Aktif di perangkat ini')).toBeInTheDocument()
    // Hanya proyek non-aktif yang punya tombol hapus.
    const deleteButtons = screen.getAllByRole('button', {
      name: /hapus proyek pemburu naga di atas awan/i,
    })
    expect(deleteButtons).toHaveLength(1)
    await userEvent.click(deleteButtons[0]!)
    // Langkah pertama hanya konfirmasi: menyebut judul + jumlah kata,
    // belum menghapus apa pun.
    expect(screen.getByText(/dari cloud\?/)).toBeInTheDocument()
    expect(screen.getByText(/6\.054 kata\)/)).toBeInTheDocument()
    expect(deleteProject).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /ya, hapus/i }))
    expect(deleteProject).toHaveBeenCalledWith('cloud-duplikat')
  })

  it('pemberitahuan salinan konflik bisa ditutup pengguna', async () => {
    const dismissNotice = vi.fn()
    useSyncStore.setState({
      status: 'conflict',
      notice: 'Versi perangkat ini tersimpan sebagai salinan konflik.',
      dismissNotice,
    })
    render(<SyncOverlays />)
    expect(screen.getByText(/salinan konflik/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /mengerti/i }))
    expect(dismissNotice).toHaveBeenCalled()
  })
})

describe('panel akun terhubung ke rak buku', () => {
  it('baris terhubung rak diringkas, salinan luar rak berlabel identik', async () => {
    const onOpenBookshelf = vi.fn()
    useAppStore.setState({
      books: [
        {
          id: 'buku-1',
          title: 'Pemburu Naga dan Pasangan Jiwa',
          wordCount: 11603,
          completedStages: 8,
          updatedAt: '2026-12-23T06:30:00.000Z',
          cloudProjectId: 'cloud-rak',
          lastSyncedHash: null,
          active: true,
          coverSpine: null,
        },
      ],
    })
    useSyncStore.setState({
      status: 'synced',
      user: { id: 'user-1', email: 'sabil@example.com' },
      projects: [
        {
          id: 'cloud-rak',
          version: 9,
          documentHash: 'hash-sama',
          title: 'Pemburu Naga dan Pasangan Jiwa',
          wordCount: 11603,
          completedStages: 8,
          updatedAt: '2026-12-23T06:30:00.000Z',
        },
        {
          id: 'cloud-duplikat-lama',
          version: 1,
          documentHash: 'hash-sama',
          title: 'Pemburu Naga di Atas Awan',
          wordCount: 11603,
          completedStages: 8,
          updatedAt: '2026-12-22T08:58:00.000Z',
        },
      ],
      activeProjectId: 'cloud-rak',
    })
    render(<AccountSection onOpenBookshelf={onOpenBookshelf} />)
    // Buku rak tidak diulang sebagai daftar terpisah; cukup ringkasan.
    expect(screen.getByText(/1 buku di rak perangkat ini/)).toBeInTheDocument()
    expect(screen.getByText(/2 baris di cloud/)).toBeInTheDocument()
    expect(screen.queryByText('Proyek di cloud')).not.toBeInTheDocument()
    // Salinan luar rak tampil dengan label duplikat identik yang aman.
    expect(screen.getByText('Salinan cloud di luar rak')).toBeInTheDocument()
    expect(screen.getByText(/isi identik dengan buku yang sudah ada di rak/i)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /buka rak buku/i }))
    expect(onOpenBookshelf).toHaveBeenCalled()
  })

  it('pembersihan massal: konfirmasi menyebut jumlah, kemajuan tampil, terbaru disimpan', async () => {
    let resolveBulk: (value: {
      deletedIds: string[]
      failed: never[]
    }) => void = () => undefined
    const deleteProjects = vi.fn(
      (
        ids: string[],
        onProgress?: (done: number, total: number) => void,
      ) =>
        new Promise<{ deletedIds: string[]; failed: never[] }>(
          (resolve) => {
            onProgress?.(1, ids.length)
            resolveBulk = resolve
          },
        ),
    )
    const copy = {
      title: 'Pemburu Naga (salinan konflik 23 Desember 2026)',
      wordCount: 6502,
      completedStages: 8,
      version: 1,
      documentHash: 'hash-konflik',
    }
    useAppStore.setState({
      books: [
        {
          id: 'buku-1',
          title: 'Pemburu Naga dan Pasangan Jiwa',
          wordCount: 11603,
          completedStages: 8,
          updatedAt: '2026-12-23T06:30:00.000Z',
          cloudProjectId: 'cloud-rak',
          lastSyncedHash: null,
          active: true,
          coverSpine: null,
        },
      ],
    })
    useSyncStore.setState({
      status: 'synced',
      user: { id: 'user-1', email: 'sabil@example.com' },
      projects: [
        {
          id: 'cloud-rak',
          version: 9,
          documentHash: 'hash-rak',
          title: 'Pemburu Naga dan Pasangan Jiwa',
          wordCount: 11603,
          completedStages: 8,
          updatedAt: '2026-12-23T06:30:00.000Z',
        },
        { ...copy, id: 'salinan-terbaru', updatedAt: '2026-12-23T06:39:00.000Z' },
        { ...copy, id: 'salinan-2', updatedAt: '2026-12-23T06:31:00.000Z' },
        { ...copy, id: 'salinan-1', updatedAt: '2026-12-23T06:10:00.000Z' },
        {
          id: 'cloud-unik',
          version: 1,
          documentHash: 'hash-unik',
          title: 'Buku CEO',
          wordCount: 5168,
          completedStages: 5,
          updatedAt: '2026-12-23T05:46:00.000Z',
        },
      ],
      activeProjectId: 'cloud-rak',
      deleteProjects,
    })
    render(<AccountSection />)
    await userEvent.click(
      screen.getByRole('button', { name: /hapus salinan identik \(2\)/i }),
    )
    // Langkah pertama hanya konfirmasi: jumlah persis + cadangan
    // terbaru disimpan, belum menghapus apa pun.
    expect(screen.getByText(/hapus 2 salinan cloud/i)).toBeInTheDocument()
    expect(screen.getByText(/satu salinan terbaru/i)).toBeInTheDocument()
    expect(deleteProjects).not.toHaveBeenCalled()
    await userEvent.click(
      screen.getByRole('button', { name: /ya, hapus 2 salinan/i }),
    )
    expect(deleteProjects).toHaveBeenCalledWith(
      ['salinan-2', 'salinan-1'],
      expect.any(Function),
    )
    expect(screen.getByText(/menghapus 1 dari 2/i)).toBeInTheDocument()
    resolveBulk({ deletedIds: ['salinan-2', 'salinan-1'], failed: [] })
    expect(
      await screen.findByText(/pembersihan selesai: 2 salinan terhapus/i),
    ).toBeInTheDocument()
  })

  it('pembersihan massal gagal sebagian: dilaporkan jujur dan bisa diulang', async () => {
    const deleteProjects = vi.fn(async (ids: string[]) => ({
      deletedIds: [ids[0]!],
      failed: [
        { id: ids[1]!, title: 'Salinan', message: 'Jaringan terputus.' },
      ],
    }))
    const copy = {
      title: 'Salinan konflik',
      wordCount: 6502,
      completedStages: 8,
      version: 1,
      documentHash: 'hash-konflik',
    }
    useSyncStore.setState({
      status: 'synced',
      user: { id: 'user-1', email: 'sabil@example.com' },
      projects: [
        { ...copy, id: 'terbaru', updatedAt: '2026-12-23T06:39:00.000Z' },
        { ...copy, id: 'gagal-2', updatedAt: '2026-12-23T06:31:00.000Z' },
        { ...copy, id: 'gagal-1', updatedAt: '2026-12-23T06:10:00.000Z' },
      ],
      activeProjectId: null,
      deleteProjects,
    })
    render(<AccountSection />)
    await userEvent.click(
      screen.getByRole('button', { name: /hapus salinan identik \(2\)/i }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: /ya, hapus 2 salinan/i }),
    )
    expect(
      await screen.findByText(/1 salinan terhapus, 1 gagal/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/bisa mengulang/i)).toBeInTheDocument()
  })
})
