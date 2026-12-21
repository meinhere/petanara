import type { PlotBeatId, ProjectData, StageId, StageState } from '../../lib/types'
import {
  chapterOneWordCount,
  firstChapterScenes,
  qualifyingFirstChapterScenes,
} from '../../lib/manuscript'

export interface PlotBeatDef {
  id: PlotBeatId
  label: string
  hint: string
}

/** Delapan beat kunci Menara Plot, urutan tetap. */
export const PLOT_BEATS: PlotBeatDef[] = [
  { id: 'dunia-awal', label: 'Dunia Awal', hint: 'Hidup tokoh sebelum segalanya berubah.' },
  { id: 'panggilan', label: 'Panggilan', hint: 'Peristiwa yang memaksanya bergerak.' },
  { id: 'keraguan', label: 'Keraguan', hint: 'Alasan ia ingin menolak atau gagal pertama kali.' },
  { id: 'titik-balik', label: 'Titik Balik', hint: 'Ia masuk dunia baru dan tidak bisa kembali.' },
  { id: 'ujian-tengah', label: 'Ujian Tengah', hint: 'Taruhan naik; kemenangan semu atau kekalahan semu.' },
  { id: 'titik-terendah', label: 'Titik Terendah', hint: 'Semua yang ia pegang runtuh.' },
  { id: 'klimaks', label: 'Klimaks', hint: 'Pilihan terakhir yang hanya bisa diambil tokoh yang sudah berubah.' },
  { id: 'resolusi', label: 'Resolusi', hint: 'Dunia baru setelah pilihan itu.' },
]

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
    checklist: [
      {
        id: 'nama-protagonis',
        label: 'nama protagonis terisi',
        required: true,
        test: (p) =>
          p.characters.some((c) => c.peran === 'protagonis' && filled(c.nama)),
      },
      {
        id: 'keinginan-protagonis',
        label: 'keinginan protagonis terisi',
        required: true,
        test: (p) =>
          p.characters.some((c) => c.peran === 'protagonis' && filled(c.keinginan)),
      },
      {
        id: 'nama-antagonis',
        label: 'nama antagonis terisi',
        required: true,
        test: (p) =>
          p.characters.some((c) => c.peran === 'antagonis' && filled(c.nama)),
      },
      {
        id: 'kebutuhan-luka',
        label: 'kebutuhan dan luka protagonis terisi (bonus)',
        required: false,
        test: (p) =>
          p.characters.some(
            (c) =>
              c.peran === 'protagonis' && filled(c.kebutuhan) && filled(c.luka),
          ),
      },
      {
        id: 'pendukung',
        label: 'satu tokoh pendukung bernama terisi (bonus)',
        required: false,
        test: (p) =>
          p.characters.some((c) => c.peran === 'pendukung' && filled(c.nama)),
      },
      {
        id: 'relasi',
        label: 'relasi antar-tokoh terisi (bonus)',
        required: false,
        test: (p) => p.characters.some((c) => filled(c.relasi)),
      },
    ],
    completionRule:
      'Selesai bila nama + keinginan protagonis dan nama antagonis terisi.',
    playable: true,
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
    checklist: [
      ...PLOT_BEATS.map((beat) => ({
        id: `beat-${beat.id}`,
        label: `beat ${beat.label} terisi`,
        required: true,
        test: (p: ProjectData) => filled(p.plotBeats[beat.id], 10),
      })),
      {
        id: 'outline-3-bab',
        label: 'outline minimal 3 bab (bonus)',
        required: false,
        test: (p: ProjectData) => p.outline.length >= 3,
      },
    ],
    completionRule:
      'Selesai bila 8 beat kunci terisi (masing-masing minimal 10 karakter). Outline bab disiapkan di sini untuk tahap berikutnya.',
    playable: true,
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
    checklist: [
      {
        id: 'scene-bab1-jumlah',
        label: 'bab pertama outline punya minimal 3 kartu scene',
        required: true,
        test: (p: ProjectData) => firstChapterScenes(p).length >= 3,
      },
      ...[1, 2, 3].map((n) => ({
        id: `scene-bab1-${n}`,
        label: `kartu scene bab 1 ke-${n} punya tujuan dan konflik`,
        required: true,
        test: (p: ProjectData) => qualifyingFirstChapterScenes(p).length >= n,
      })),
      {
        id: 'scene-bab1-pov',
        label: 'POV terisi di semua kartu bab 1 (bonus)',
        required: false,
        test: (p: ProjectData) => {
          const cards = firstChapterScenes(p)
          return cards.length > 0 && cards.every((scene) => Boolean(scene.povCharacterId))
        },
      },
      {
        id: 'scene-bab2',
        label: 'kartu scene untuk bab 2 (bonus)',
        required: false,
        test: (p: ProjectData) =>
          p.outline[1] !== undefined &&
          p.scenes.some((scene) => scene.babId === p.outline[1]!.id),
      },
    ],
    completionRule:
      'Selesai bila bab pertama outline punya minimal 3 kartu scene dan tiap kartu wajib bab 1 punya tujuan + konflik terisi.',
    playable: true,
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
    checklist: [
      {
        id: 'target-bab1',
        label: 'target kata bab 1 ditetapkan',
        required: true,
        test: (p) => p.manuscript.targetBab1Kata > 0,
      },
      {
        id: 'kata-bab1',
        label: 'kata bab 1 mencapai target',
        required: true,
        test: (p) =>
          p.manuscript.targetBab1Kata > 0 &&
          chapterOneWordCount(p) >= p.manuscript.targetBab1Kata,
      },
    ],
    completionRule: 'Selesai bila kata bab 1 di editor mencapai target yang kamu tetapkan.',
    playable: true,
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
