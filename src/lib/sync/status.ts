import type { SyncStatus } from './types'

function formatTime(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return 'waktu tidak diketahui'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'waktu tidak diketahui'
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function syncStatusLabel(
  status: SyncStatus,
  lastSyncedAt: string | null,
  pendingPush: boolean,
): string {
  switch (status) {
    case 'disabled':
      return ''
    case 'signed-out':
      return 'Belum masuk — proyek hanya di perangkat ini'
    case 'syncing':
      return 'Menyinkronkan…'
    case 'synced':
      return lastSyncedAt ? `Tersinkron ${formatTime(lastSyncedAt)}` : 'Tersinkron'
    case 'offline':
      return pendingPush
        ? 'Offline — perubahan tersimpan di perangkat, terdorong saat online lagi'
        : 'Offline — proyek aman di perangkat ini'
    case 'conflict':
      return 'Ada versi yang perlu kamu putuskan'
    case 'error':
      return 'Sinkronisasi gagal — proyek aman di perangkat ini'
  }
}

