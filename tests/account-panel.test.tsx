import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountMenu, AccountSection, SyncOverlays } from '../src/components/AccountPanel'
import { useSyncStore } from '../src/lib/sync/store'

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
