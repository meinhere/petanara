import type { CloudProjectSummary } from './types'

/**
 * Rencana pembersihan salinan cloud identik di luar rak.
 *
 * Murni dan teruji terpisah dari jaringan: hanya baris di luar rak
 * yang hash dokumennya sama persis yang dikelompokkan. Judul atau
 * jumlah kata yang sama tidak pernah cukup — tanpa hash, baris tidak
 * ikut pembersihan massal. Dari tiap kelompok identik satu salinan
 * terbaru disimpan sebagai cadangan; baris aktif perangkat ini dan
 * baris yang terhubung ke rak tidak pernah masuk daftar hapus.
 */

export interface IdenticalCleanupGroup {
  documentHash: string
  /** Salinan yang disimpan: terbaru, plus baris aktif bila ada. */
  keep: CloudProjectSummary[]
  /** Salinan identik berlebih yang aman dihapus massal. */
  remove: CloudProjectSummary[]
}

export interface IdenticalCleanupPlan {
  groups: IdenticalCleanupGroup[]
  /** Semua baris yang akan dihapus, urut terbaru lebih dulu. */
  remove: CloudProjectSummary[]
  /** Semua salinan cadangan yang disimpan. */
  keep: CloudProjectSummary[]
}

function byNewest(a: CloudProjectSummary, b: CloudProjectSummary): number {
  const timeA = a.updatedAt ?? ''
  const timeB = b.updatedAt ?? ''
  if (timeA !== timeB) return timeB.localeCompare(timeA)
  // Seri waktu yang sama: id menentukan agar rencana selalu sama
  // untuk data yang sama (tidak bergantung urutan daftar masuk).
  return a.id.localeCompare(b.id)
}

export function planIdenticalCleanup(
  projects: CloudProjectSummary[],
  options: {
    /** Baris cloud yang sudah menempel ke buku di rak. */
    linkedIds: ReadonlySet<string>
    /** Baris aktif perangkat ini; tidak pernah dihapus. */
    activeProjectId: string | null
  },
): IdenticalCleanupPlan {
  const byHash = new Map<string, CloudProjectSummary[]>()
  for (const project of projects) {
    if (options.linkedIds.has(project.id)) continue
    const hash = project.documentHash?.trim()
    if (!hash) continue
    const group = byHash.get(hash)
    if (group) group.push(project)
    else byHash.set(hash, [project])
  }

  const groups: IdenticalCleanupGroup[] = []
  for (const [documentHash, members] of byHash) {
    if (members.length < 2) continue
    const sorted = [...members].sort(byNewest)
    const newest = sorted[0]!
    const keep = [newest]
    // Baris aktif tidak pernah dihapus, walau bukan yang terbaru:
    // simpan juga sebagai cadangan kedua dari kelompok ini.
    const active = sorted.find(
      (project) => project.id === options.activeProjectId,
    )
    if (active && active.id !== newest.id) keep.push(active)
    const keepIds = new Set(keep.map((project) => project.id))
    const remove = sorted.filter((project) => !keepIds.has(project.id))
    if (remove.length === 0) continue
    groups.push({ documentHash, keep, remove })
  }

  groups.sort((a, b) => byNewest(a.keep[0]!, b.keep[0]!))
  return {
    groups,
    remove: groups.flatMap((group) => group.remove).sort(byNewest),
    keep: groups.flatMap((group) => group.keep),
  }
}

/** Hasil penghapusan massal: jujur per baris, bisa diulang untuk gagal. */
export interface BulkDeleteResult {
  deletedIds: string[]
  failed: { id: string; title: string; message: string }[]
}
