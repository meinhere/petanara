import type { ProjectData, StageId, StageState } from '../../lib/types'

export interface ChecklistItem {
  id: string
  label: string
  required: boolean
  test: (project: ProjectData) => boolean
}

export interface Stage {
  id: StageId
  name: string
  /** Posisi node di pulau: [x, z]; y mengikuti tinggi terrain. */
  position: [number, number]
  goal: string
  questions: string[]
  example: string
  checklist: ChecklistItem[]
  /** Syarat selesai menurut SPEC, ditampilkan untuk tahap pratinjau. */
  completionRule: string
  playable: boolean
}

const filled = (value: string, min = 1) => value.trim().length >= min
const filledLocations = (project: ProjectData) =>
  project.lokasi.filter((item) => filled(item)).length

export const STAGES: Stage[] = [
  {
    id: 'dermaga-premis',
    name: 'Dermaga Premis',
    position: [-14, 14],
    goal: 'Rumuskan janji ceritamu dalam satu kalimat.',
    questions: [
      'Genre dan subgenre apa yang kamu tulis?',
      'Siapa tokohmu, ia ingin apa, dihalangi apa, dan apa taruhannya?',
      'Tema apa yang ingin kamu sampaikan lewat cerita ini?',
      'Siapa pembaca yang kamu bayangkan?',
    ],
    example:
      'Seorang penjaga mercusuar muda harus menyalakan api terakhir sebelum armada bayangan tiba, tetapi api itu hanya menyala bila ia mengorbankan ingatan tentang ibunya.',
    checklist: [
      {
        id: 'logline',
        label: 'logline cerita terisi',
        required: true,
        test: (p) => filled(p.logline, 10),
      },
      {
        id: 'tema',
        label: 'tema cerita terisi',
        required: true,
        test: (p) => filled(p.tema),
      },
      {
        id: 'genre',
        label: 'genre dipilih (bonus)',
        required: false,
        test: (p) => filled(p.genre),
      },
      {
        id: 'target',
        label: 'target pembaca terisi (bonus)',
        required: false,
        test: (p) => filled(p.targetPembaca),
      },
    ],
    completionRule: 'Selesai bila logline + tema terisi.',
    playable: true,
  },
  {
    id: 'gunung-dunia',
    name: 'Gunung Dunia',
    position: [-10, -14],
    goal: 'Tetapkan aturan duniamu dan tempat-tempat penting di dalamnya.',
    questions: [
      'Apa yang boleh dan tidak boleh terjadi di duniamu?',
      'Bila ada sihir atau teknologi khas, apa harganya bagi pemakainya?',
      'Di mana cerita ini berlangsung? Sebutkan lokasi pentingnya.',
      'Kelompok atau faksi apa saja yang hidup di dunia itu?',
    ],
    example:
      'Di Kepulauan Kabut, setiap mantra menghapus satu ingatan pemakainya. Lokasi penting: Mercusuar Terakhir di Dermaga Selatan dan Kota Garam yang tenggelam separuh.',
    checklist: [
      {
        id: 'aturan',
        label: 'aturan dunia terisi',
        required: true,
        test: (p) => filled(p.aturanDunia, 10),
      },
      {
        id: 'lokasi-1',
        label: 'lokasi penting pertama terisi',
        required: true,
        test: (p) => filledLocations(p) >= 1,
      },
      {
        id: 'lokasi-2',
        label: 'lokasi penting kedua terisi',
        required: true,
        test: (p) => filledLocations(p) >= 2,
      },
      {
        id: 'lokasi-3',
        label: 'lokasi penting ketiga terisi (bonus)',
        required: false,
        test: (p) => filledLocations(p) >= 3,
      },
    ],
    completionRule: 'Selesai bila minimal 1 aturan dunia + 2 lokasi terisi.',
    playable: true,
  },
  {
    id: 'kota-karakter',
    name: 'Kota Karakter',
    position: [2, 8],
    goal: 'Kenali tokohmu: apa yang ia inginkan, dan apa yang sebenarnya ia butuhkan.',
    questions: [
      'Apa keinginan terluar protagonismu, dan kebutuhan terdalamnya?',
      'Luka apa yang ia bawa, dan kebohongan apa yang ia percayai?',
      'Siapa antagonisnya, dan mengapa ia merasa benar?',
    ],
    example:
      'Nara ingin membuktikan dirinya layak menjaga mercusuar, padahal yang ia butuhkan adalah berani melepaskan ingatan yang menahannya.',
    checklist: [],
    completionRule: 'Selesai bila protagonis + antagonis terisi.',
    playable: false,
  },
  {
    id: 'menara-plot',
    name: 'Menara Plot',
    position: [15, -9],
    goal: 'Susun kerangka ceritamu dari awal sampai akhir.',
    questions: [
      'Peristiwa apa yang memaksa tokohmu meninggalkan hidup lamanya?',
      'Titik terendah apa yang mengubah segalanya?',
      'Pilihan terakhir apa yang harus diambil tokohmu di klimaks?',
    ],
    example:
      'Babak 1: armada bayangan terlihat di cakrawala. Babak 2: api mercusuar padam dan Nara kehilangan ingatan pertamanya. Babak 3: Nara memilih menyalakan api dengan ingatan tentang ibunya.',
    checklist: [],
    completionRule: 'Selesai bila 8 beat kunci terisi.',
    playable: false,
  },
  {
    id: 'hutan-scene',
    name: 'Hutan Scene',
    position: [-6, 2],
    goal: 'Pecah outline menjadi scene yang masing-masing punya konflik.',
    questions: [
      'Dari sudut pandang siapa scene ini diceritakan?',
      'Apa tujuan tokoh di scene ini, dan apa yang menghalanginya?',
      'Apa yang berubah di akhir scene?',
    ],
    example:
      'Scene: Nara naik ke ruang api (POV Nara). Tujuan: menyalakan api sebelum senja. Halangan: sumbu basah dan penjaga lama melarangnya. Hasil: api menyala, tetapi Nara lupa wajah ayahnya.',
    checklist: [],
    completionRule: 'Selesai bila bab 1 punya minimal 3 kartu scene.',
    playable: false,
  },
  {
    id: 'perpustakaan-draft',
    name: 'Perpustakaan Draft',
    position: [3, -3],
    goal: 'Tulis bab pertamamu sampai selesai, tanpa mengedit di tengah jalan.',
    questions: [
      'Berapa target kata harian yang realistis untukmu?',
      'Kapan dan di mana kamu menulis paling fokus?',
    ],
    example:
      'Target 400 kata per hari setelah magrib. Bab 1 dibuka dengan kabut turun ke dermaga sebelum fajar.',
    checklist: [],
    completionRule: 'Milestone tercapai bila bab 1 mencapai target kata yang kamu tetapkan sendiri.',
    playable: false,
  },
  {
    id: 'cermin-revisi',
    name: 'Cermin Revisi',
    position: [-11, 9],
    goal: 'Periksa naskahmu: konsistensi dunia, pacing, dan dialog.',
    questions: [
      'Adakah aturan dunia yang dilanggar tanpa penjelasan?',
      'Scene mana yang terasa lambat atau bisa dipangkas?',
      'Apakah setiap tokoh terdengar berbeda saat berbicara?',
    ],
    example:
      'Temuan: di bab 2 Nara memakai mantra tanpa kehilangan ingatan — bertentangan dengan aturan dunia. Perbaiki: tambahkan ingatan yang hilang atau ubah mantranya.',
    checklist: [],
    completionRule: 'Selesai bila checklist revisi bab 1 tuntas.',
    playable: false,
  },
  {
    id: 'gerbang-terbit',
    name: 'Gerbang Terbit',
    position: [7, -18],
    goal: 'Siapkan naskahmu untuk dibaca orang lain.',
    questions: [
      'Di mana kamu ingin menerbitkan: platform web-novel, cetak mandiri, atau penerbit?',
      'Suasana apa yang harus ditangkap sampul bukumu?',
    ],
    example:
      'Terbit di platform web-novel, satu bab per minggu. Sampul: mercusuar di tengah kabut, satu api kecil menyala, palet teal dan emas.',
    checklist: [],
    completionRule: 'Selesai bila minimal 1 ekspor naskah berhasil dibuat.',
    playable: false,
  },
]

export function stageIndex(id: StageId): number {
  return STAGES.findIndex((stage) => stage.id === id)
}

export function currentStageIndex(completed: StageId[]): number {
  return STAGES.findIndex((stage) => !completed.includes(stage.id))
}

export function stageState(completed: StageId[], id: StageId): StageState {
  if (completed.includes(id)) return 'done'
  const current = currentStageIndex(completed)
  const index = stageIndex(id)
  return index === current ? 'current' : 'locked'
}

export function getStage(id: StageId): Stage {
  const stage = STAGES.find((item) => item.id === id)
  if (!stage) throw new Error(`Tahap tidak dikenal: ${id}`)
  return stage
}

export function missingRequirements(stage: Stage, project: ProjectData): string[] {
  return stage.checklist
    .filter((item) => item.required && !item.test(project))
    .map((item) => item.label)
}

export function canComplete(stage: Stage, project: ProjectData): boolean {
  return stage.playable && missingRequirements(stage, project).length === 0
}

export function unlockRequirement(completed: StageId[], id: StageId): string {
  const index = stageIndex(id)
  if (index <= 0) return 'Tahap pertama selalu terbuka.'
  const previous = STAGES[index - 1]
  if (!previous) return ''
  return completed.includes(previous.id)
    ? 'Tahap ini sudah terbuka.'
    : `Selesaikan ${previous.name} dulu untuk membuka tahap ini.`
}
