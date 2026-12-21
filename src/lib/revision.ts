import type { ProjectData, RevisionItemId } from './types'
import { REVISION_ITEM_IDS } from './types'

export interface RevisionItemDef {
  id: RevisionItemId
  label: string
}

export interface RevisionGroupDef {
  id: 'struktur' | 'karakter' | 'bahasa'
  label: string
  items: RevisionItemDef[]
}

/** Checklist revisi bab 1 tahap 7: 3 grup, total 10 butir. */
export const REVISION_GROUPS: RevisionGroupDef[] = [
  {
    id: 'struktur',
    label: 'Struktur',
    items: [
      {
        id: 'revisi-1',
        label:
          'Pembuka langsung menarik: pembaca tahu siapa, di mana, dan ada yang tidak beres dalam halaman pertama',
      },
      {
        id: 'revisi-2',
        label: 'Konflik atau pertanyaan utama bab muncul sebelum bab berakhir',
      },
      {
        id: 'revisi-3',
        label:
          'Akhir bab membuat pembaca ingin lanjut (pertanyaan terbuka atau taruhan naik)',
      },
      {
        id: 'revisi-4',
        label:
          'Setiap scene mengubah sesuatu — tidak ada scene yang bisa dihapus tanpa akibat',
      },
    ],
  },
  {
    id: 'karakter',
    label: 'Karakter',
    items: [
      {
        id: 'revisi-5',
        label:
          'Keinginan protagonis terlihat dari tindakannya, bukan hanya diceritakan',
      },
      {
        id: 'revisi-6',
        label:
          'Dialog tiap karakter tetap bisa dibedakan bila nama penuturnya dihapus',
      },
      {
        id: 'revisi-7',
        label: 'Antagonis atau halangan terasa nyata di bab ini',
      },
    ],
  },
  {
    id: 'bahasa',
    label: 'Bahasa',
    items: [
      {
        id: 'revisi-8',
        label: 'Kalimat berulang dan kata pengisi sudah dipangkas',
      },
      {
        id: 'revisi-9',
        label:
          'Adegan penting ditunjukkan lewat aksi dan detail, bukan diringkas',
      },
      {
        id: 'revisi-10',
        label: 'Tidak ada lompatan sudut pandang yang membingungkan',
      },
    ],
  },
]

export const REVISION_ITEMS: RevisionItemDef[] = REVISION_GROUPS.flatMap(
  (group) => group.items,
)

export function revisionCheckedCount(project: ProjectData): number {
  return REVISION_ITEM_IDS.filter((id) => project.revision.checks[id]).length
}

export function revisionComplete(project: ProjectData): boolean {
  return revisionCheckedCount(project) === REVISION_ITEM_IDS.length
}
