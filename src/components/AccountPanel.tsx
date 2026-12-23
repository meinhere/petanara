import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useAppStore } from '../lib/store'
import { planIdenticalCleanup, useSyncStore } from '../lib/sync'
import type { BulkDeleteResult, ProjectSummary } from '../lib/sync'
import { formatDateTime, syncStatusLabel } from '../lib/sync/status'
import { CheckIcon, CloudIcon, UserIcon } from './icons'

/**
 * UI akun + sinkronisasi V2.0. Seluruh logika cloud hidup di
 * src/lib/sync/; komponen ini hanya membaca store sinkronisasi.
 * Bila env Supabase kosong (status disabled) tidak ada yang dirender —
 * aplikasi tampil persis seperti V1 tanpa akun.
 */

function StatusLine() {
  const status = useSyncStore((state) => state.status)
  const lastSyncedAt = useSyncStore((state) => state.lastSyncedAt)
  const pendingPush = useSyncStore((state) => state.pendingPush)
  const errorMessage = useSyncStore((state) => state.errorMessage)
  return (
    <div className="account-status">
      <p className="account-status-line" role="status">
        <span className={`account-status-dot account-status-${status}`} aria-hidden="true" />
        {syncStatusLabel(status, lastSyncedAt, pendingPush)}
      </p>
      {errorMessage && status !== 'offline' && (
        <p className="account-error" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  )
}

function AuthForm() {
  const signIn = useSyncStore((state) => state.signIn)
  const signUp = useSyncStore((state) => state.signUp)
  const [mode, setMode] = useState<'masuk' | 'daftar'>('masuk')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const emailId = useId()
  const passwordId = useId()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      if (mode === 'masuk') {
        await signIn(email.trim(), password)
      } else {
        const result = await signUp(email.trim(), password)
        if (result.needsEmailConfirmation) {
          setInfo(
            'Akun dibuat. Buka tautan konfirmasi yang dikirim ke emailmu, lalu masuk di sini.',
          )
          setMode('masuk')
        }
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Gagal. Periksa koneksimu lalu coba lagi.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="account-form" onSubmit={submit}>
      <p className="account-intro">
        Masuk agar progresmu tersimpan di cloud dan bisa dilanjutkan di HP
        maupun laptop, tanpa impor-ekspor. Tanpa akun pun PetaNara tetap
        berfungsi penuh di perangkat ini.
      </p>
      <div className="field">
        <label htmlFor={emailId}>Email</label>
        <input
          id={emailId}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="input"
          placeholder="nama@email.com"
        />
      </div>
      <div className="field">
        <label htmlFor={passwordId}>Kata sandi</label>
        <input
          id={passwordId}
          type="password"
          autoComplete={mode === 'masuk' ? 'current-password' : 'new-password'}
          required
          minLength={6}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="input"
          placeholder="Minimal 6 karakter"
        />
      </div>
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      {info && (
        <p className="account-info" role="status">
          {info}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy
          ? 'Memproses…'
          : mode === 'masuk'
            ? 'Masuk dan sinkronkan'
            : 'Daftar dan sinkronkan'}
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-block"
        onClick={() => {
          setMode(mode === 'masuk' ? 'daftar' : 'masuk')
          setError(null)
          setInfo(null)
        }}
      >
        {mode === 'masuk' ? 'Belum punya akun? Daftar' : 'Sudah punya akun? Masuk'}
      </button>
    </form>
  )
}

function SignedInContent({
  onOpenBookshelf,
}: {
  onOpenBookshelf?: () => void
}) {
  const user = useSyncStore((state) => state.user)
  const projects = useSyncStore((state) => state.projects)
  const activeProjectId = useSyncStore((state) => state.activeProjectId)
  const signOut = useSyncStore((state) => state.signOut)
  const switchProject = useSyncStore((state) => state.switchProject)
  const deleteProject = useSyncStore((state) => state.deleteProject)
  const deleteProjects = useSyncStore((state) => state.deleteProjects)
  const books = useAppStore((state) => state.books)
  const [busy, setBusy] = useState(false)
  // Konfirmasi hapus dua langkah inline: id proyek yang sedang menunggu
  // kepastian. Proyek aktif tidak pernah mendapat tombol hapus.
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  // Pembersihan massal salinan identik: konfirmasi dua langkah,
  // kemajuan per baris, dan hasil jujur (gagal tetap bisa diulang).
  const [confirmingBulk, setConfirmingBulk] = useState(false)
  const [bulkProgress, setBulkProgress] = useState<{
    done: number
    total: number
  } | null>(null)
  const [bulkResult, setBulkResult] = useState<BulkDeleteResult | null>(null)

  // Rak buku adalah daftar buku yang sebenarnya. Menu akun tidak
  // mengulang daftar itu: baris cloud yang sudah menempel ke buku di
  // rak cukup diringkas, dan yang ditampilkan satu per satu hanya
  // salinan cloud di luar rak (duplikat lama, salinan konflik, atau
  // buku dari perangkat lain yang belum masuk rak perangkat ini).
  const linkedIds = new Set(
    books
      .map((book) => book.cloudProjectId)
      .filter((id): id is string => Boolean(id)),
  )
  const linkedProjects = projects.filter((project) => linkedIds.has(project.id))
  const otherProjects = projects.filter(
    (project) => !linkedIds.has(project.id),
  )
  const linkedHashes = new Set(
    linkedProjects.map((project) => project.documentHash),
  )
  const newestOtherId = otherProjects[0]?.id
  // Hanya kelompok ber-hash dokumen sama persis di luar rak yang masuk
  // pembersihan massal; satu salinan terbaru tiap kelompok disimpan.
  const cleanupPlan = planIdenticalCleanup(projects, {
    linkedIds,
    activeProjectId,
  })
  const bulkRunning = bulkProgress !== null

  const runBulkCleanup = () => {
    const ids = cleanupPlan.remove.map((project) => project.id)
    if (ids.length === 0) return
    setConfirmingBulk(false)
    setConfirmingId(null)
    setBulkResult(null)
    setBulkProgress({ done: 0, total: ids.length })
    setBusy(true)
    void deleteProjects(ids, (done, total) =>
      setBulkProgress({ done, total }),
    )
      .then((result) => setBulkResult(result))
      .catch(() =>
        setBulkResult({
          deletedIds: [],
          failed: ids.map((id) => ({
            id,
            title: 'Salinan cloud',
            message: 'Pembersihan gagal dijalankan.',
          })),
        }),
      )
      .finally(() => {
        setBulkProgress(null)
        setBusy(false)
      })
  }

  return (
    <div className="account-signed-in">
      <p className="account-email">
        <UserIcon /> {user?.email}
      </p>
      <StatusLine />
      {projects.length > 0 && (
        <div className="account-projects">
          <p className="settings-title">Buku &amp; cloud</p>
          <p className="account-note">
            {books.length} buku di rak perangkat ini · {projects.length}{' '}
            baris di cloud
            {linkedProjects.length > 0
              ? ` · ${linkedProjects.length} terhubung ke rak`
              : ''}
            .
          </p>
          {onOpenBookshelf && (
            <button
              type="button"
              className="btn btn-secondary btn-block"
              onClick={onOpenBookshelf}
            >
              Buka Rak buku
            </button>
          )}
          {otherProjects.length === 0 ? (
            <p className="account-note">
              Semua baris cloud terhubung ke buku di rak — tidak ada
              salinan lepas.
            </p>
          ) : (
            <>
              <p className="settings-title">Salinan cloud di luar rak</p>
              <p className="account-note">
                Baris berikut tidak tampil di Rak buku. Buka untuk
                memasukkannya ke rak, atau hapus bila ini duplikat lama.
                Tidak ada yang terhapus otomatis.
              </p>
              {bulkResult && !bulkRunning && (
                <p className="account-info" role="status">
                  Pembersihan selesai: {bulkResult.deletedIds.length}{' '}
                  salinan terhapus
                  {bulkResult.failed.length > 0
                    ? `, ${bulkResult.failed.length} gagal dan tetap ada di daftar — tombol di bawah bisa mengulang untuk yang gagal.`
                    : '.'}
                </p>
              )}
              {bulkRunning ? (
                <p className="account-note" role="status">
                  Menghapus {bulkProgress.done} dari {bulkProgress.total}{' '}
                  salinan identik…
                </p>
              ) : cleanupPlan.remove.length > 0 && !confirmingBulk ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-block"
                  disabled={busy}
                  onClick={() => {
                    setBulkResult(null)
                    setConfirmingBulk(true)
                  }}
                >
                  Hapus salinan identik ({cleanupPlan.remove.length})
                </button>
              ) : null}
              {confirmingBulk && !bulkRunning && (
                <div
                  className="account-project-confirm"
                  role="group"
                  aria-label="Konfirmasi hapus salinan identik"
                >
                  <p>
                    Hapus {cleanupPlan.remove.length} salinan cloud yang
                    isinya identik persis? Satu salinan terbaru dari tiap
                    kelompok identik disimpan sebagai cadangan. Buku di
                    rak, baris aktif, dan salinan ber-isi unik tidak
                    tersentuh. Penghapusan ini tidak bisa dibatalkan.
                  </p>
                  <div className="account-project-confirm-actions">
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={busy}
                      onClick={runBulkCleanup}
                    >
                      Ya, hapus {cleanupPlan.remove.length} salinan
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={busy}
                      onClick={() => setConfirmingBulk(false)}
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
              {otherProjects.map((project) => {
                const active = project.id === activeProjectId
                const confirming = confirmingId === project.id
                const identicalToShelf = linkedHashes.has(project.documentHash)
                const identicalToOther = otherProjects.some(
                  (other) =>
                    other.id !== project.id &&
                    other.documentHash === project.documentHash,
                )
                return (
                  <div key={project.id} className="account-project-card">
                    <div
                      className={`account-project${active ? ' account-project-active' : ''}`}
                    >
                      <span className="account-project-title">
                        {project.title}
                        {active && <CheckIcon />}
                      </span>
                      <span className="account-project-meta">
                        {project.wordCount.toLocaleString('id-ID')} kata ·{' '}
                        {project.completedStages} dari 8 tahap · diubah{' '}
                        {formatDateTime(project.updatedAt)}
                      </span>
                      {active && (
                        <span className="account-project-active-label">
                          Aktif di perangkat ini
                        </span>
                      )}
                      {!active && project.id === newestOtherId && (
                        <span className="account-project-active-label">
                          Salinan luar rak terbaru
                        </span>
                      )}
                      {identicalToShelf && (
                        <span className="account-project-meta">
                          Isi identik dengan buku yang sudah ada di rak —
                          aman dihapus sebagai duplikat.
                        </span>
                      )}
                      {!identicalToShelf && identicalToOther && (
                        <span className="account-project-meta">
                          Isi identik dengan salinan lain di daftar ini.
                        </span>
                      )}
                    </div>
                    {!active && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-block"
                        disabled={busy}
                        onClick={() => {
                          setConfirmingId(null)
                          setBusy(true)
                          void switchProject(project.id).finally(() =>
                            setBusy(false),
                          )
                        }}
                      >
                        Buka dan masukkan ke rak
                      </button>
                    )}
                    {!active && !confirming && (
                      <button
                        type="button"
                        className="btn btn-ghost account-project-delete"
                        aria-label={`Hapus proyek ${project.title}`}
                        disabled={busy}
                        onClick={() => setConfirmingId(project.id)}
                      >
                        Hapus
                      </button>
                    )}
                    {!active && confirming && (
                      <div
                        className="account-project-confirm"
                        role="group"
                        aria-label={`Konfirmasi hapus proyek ${project.title}`}
                      >
                        <p>
                          Hapus &ldquo;{project.title}&rdquo; (
                          {project.wordCount.toLocaleString('id-ID')} kata)
                          dari cloud? Penghapusan ini tidak bisa dibatalkan,
                          dan buku di rak perangkat ini tidak ikut terhapus.
                        </p>
                        <div className="account-project-confirm-actions">
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={busy}
                            onClick={() => {
                              setBusy(true)
                              void deleteProject(project.id).finally(() => {
                                setBusy(false)
                                setConfirmingId(null)
                              })
                            }}
                          >
                            Ya, hapus
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={busy}
                            onClick={() => setConfirmingId(null)}
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </>
          )}
        </div>
      )}
      <button
        type="button"
        className="btn btn-secondary btn-block"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          void signOut().finally(() => setBusy(false))
        }}
      >
        Keluar
      </button>
      <p className="account-note">
        Keluar tidak menghapus proyek di perangkat ini. Ekspor JSON tetap
        tersedia sebagai backup milikmu.
      </p>
    </div>
  )
}

function AccountContent({
  onOpenBookshelf,
}: {
  onOpenBookshelf?: () => void
}) {
  const user = useSyncStore((state) => state.user)
  return user ? (
    <SignedInContent onOpenBookshelf={onOpenBookshelf} />
  ) : (
    <AuthForm />
  )
}

/** Tombol + popover akun di topbar desktop. */
export function AccountMenu({
  onOpenBookshelf,
}: {
  onOpenBookshelf?: () => void
}) {
  const status = useSyncStore((state) => state.status)
  const user = useSyncStore((state) => state.user)
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (status === 'disabled') return null

  return (
    <div className="account-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="btn btn-ghost"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <CloudIcon />
        {user ? (
          <>
            <span className={`account-status-dot account-status-${status}`} aria-hidden="true" />
            Akun
          </>
        ) : (
          'Masuk'
        )}
      </button>
      {open && (
        <div id={panelId} className="account-panel" role="group" aria-label="Akun dan sinkronisasi">
          <p className="settings-title">Akun &amp; sinkronisasi</p>
          <AccountContent
            onOpenBookshelf={
              onOpenBookshelf
                ? () => {
                    setOpen(false)
                    onOpenBookshelf()
                  }
                : undefined
            }
          />
        </div>
      )}
    </div>
  )
}

/** Bagian akun di dalam menu hamburger HP. */
export function AccountSection({
  onOpenBookshelf,
}: {
  onOpenBookshelf?: () => void
}) {
  const status = useSyncStore((state) => state.status)
  if (status === 'disabled') return null
  return (
    <section className="account-section" aria-label="Akun dan sinkronisasi">
      <p className="settings-title">Akun &amp; sinkronisasi</p>
      <AccountContent onOpenBookshelf={onOpenBookshelf} />
    </section>
  )
}

function SummaryCard({ label, summary }: { label: string; summary: ProjectSummary }) {
  return (
    <div className="conflict-card">
      <p className="conflict-card-label">{label}</p>
      <p className="conflict-card-title">{summary.title}</p>
      <p className="conflict-card-meta">
        {summary.wordCount.toLocaleString('id-ID')} kata · {summary.completedStages}{' '}
        dari 8 tahap
      </p>
      <p className="conflict-card-meta">Diubah {formatDateTime(summary.updatedAt)}</p>
    </div>
  )
}

/**
 * Dialog pilihan konflik + pemberitahuan salinan konflik. Dirender di
 * semua layar agar keputusan tidak pernah tersembunyi di balik editor.
 */
export function SyncOverlays() {
  const pendingChoice = useSyncStore((state) => state.pendingChoice)
  const notice = useSyncStore((state) => state.notice)
  const resolveChoice = useSyncStore((state) => state.resolveChoice)
  const dismissNotice = useSyncStore((state) => state.dismissNotice)
  const [busy, setBusy] = useState(false)

  const choose = (choice: 'cloud' | 'local' | 'both') => {
    setBusy(true)
    void resolveChoice(choice).finally(() => setBusy(false))
  }

  return (
    <>
      {pendingChoice && (
        <div className="conflict-backdrop">
          <div
            className="conflict-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="conflict-title"
          >
            <h2 id="conflict-title" className="conflict-title">
              Dua versi proyekmu berbeda
            </h2>
            <p className="conflict-text">
              Proyek di perangkat ini dan di cloud sama-sama berisi dan tidak
              sama. Tidak ada yang ditimpa sebelum kamu memilih — versi yang
              tidak dipilih tetap tersimpan di riwayat cloud.
            </p>
            <div className="conflict-cards">
              <SummaryCard label="Di perangkat ini" summary={pendingChoice.local} />
              <SummaryCard label="Di cloud" summary={pendingChoice.cloud} />
            </div>
            <div className="conflict-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => choose('both')}
              >
                Simpan keduanya sebagai proyek terpisah
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => choose('cloud')}
              >
                Pakai versi cloud
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => choose('local')}
              >
                Pakai versi perangkat ini
              </button>
            </div>
          </div>
        </div>
      )}
      {notice && !pendingChoice && (
        <div className="sync-notice" role="status">
          <CloudIcon />
          <p>{notice}</p>
          <button type="button" className="btn btn-ghost" onClick={dismissNotice}>
            Mengerti
          </button>
        </div>
      )}
    </>
  )
}
