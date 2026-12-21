import type { ProjectState, StageId } from '../../lib/types'
import {
  chapterNumber,
  chapterOneWordCount,
  sortedScenes,
} from '../../lib/manuscript'
import { getStage, PLOT_BEATS } from '../stage-wizard/stages'

/** Persona mentor di dalam produk; nama final keputusan Sabil 21 Desember 2026. */
export const MENTOR_NAME = 'Nara'

export const MENTOR_QUOTES: Record<StageId, string> = {
  'dermaga-premis':
    'Jangan kejar sempurna, kejar jelas. Satu kalimat yang jujur lebih kuat dari sepuluh ide yang kabur.',
  'gunung-dunia':
    'Aturan yang baik bukan membatasi cerita — ia memberi harga pada setiap pilihan tokohmu.',
  'kota-karakter':
    'Tokoh yang baik menginginkan satu hal, tetapi membutuhkan hal lain. Di celah itulah cerita hidup.',
  'menara-plot':
    'Plot adalah janji: setiap bab harus mengubah sesuatu, atau bab itu belum bekerja.',
  'hutan-scene':
    'Scene tanpa konflik adalah laporan. Beri tokohmu halangan, lalu lihat siapa dia sebenarnya.',
  'perpustakaan-draft':
    'Draft pertama tugasnya ada, bukan bagus. Tulis terus; pengedit dalam dirimu boleh bicara nanti.',
  'cermin-revisi':
    'Revisi bukan menghukum draft-mu. Ia menepati janji yang dibuat premismu.',
  'gerbang-terbit':
    'Cerita selesai bukan saat sempurna, tetapi saat berani bertemu pembacanya.',
}

function orDash(value: string): string {
  return value.trim() || '(belum diisi)'
}

export interface MentorVariant {
  id: string
  label: string
  prompt: string
}

function projectDataLines(state: ProjectState): string[] {
  const p = state.project
  const locations = p.lokasi.map((item) => item.trim()).filter(Boolean)
  const characterLines = p.characters.map((character) => {
    const name = character.nama.trim() || '(tanpa nama)'
    return `- ${name} (${character.peran}): ingin ${orDash(character.keinginan)}; butuh ${orDash(character.kebutuhan)}; luka: ${orDash(character.luka)}; kebohongan: ${orDash(character.kebohongan)}; relasi: ${orDash(character.relasi)}`
  })
  const beatLines = PLOT_BEATS.map(
    (beat) => `- ${beat.label}: ${orDash(p.plotBeats[beat.id])}`,
  )
  const outlineLines = p.outline.map(
    (chapter, index) =>
      `- Bab ${index + 1} "${chapter.judul.trim() || '(tanpa judul)'}": ${orDash(chapter.isi)}`,
  )
  const characterName = (id?: string) =>
    p.characters.find((character) => character.id === id)?.nama.trim() || '(belum dipilih)'
  const sceneLines = sortedScenes(p).map(
    (scene) =>
      `- Bab ${chapterNumber(p, scene.babId)} scene ${scene.urutan} "${scene.judul.trim() || '(tanpa judul)'}" (POV ${characterName(scene.povCharacterId)}, di ${orDash(scene.lokasi)}): tujuan ${orDash(scene.tujuan)}; konflik ${orDash(scene.halangan)}; hasil ${orDash(scene.hasil)}`,
  )
  return [
    'Data proyek saya:',
    `- Genre: ${orDash(p.genre)}`,
    `- Logline: ${orDash(p.logline)}`,
    `- Tema: ${orDash(p.tema)}`,
    `- Target pembaca: ${orDash(p.targetPembaca)}`,
    `- Aturan dunia: ${orDash(p.aturanDunia)}`,
    `- Lokasi penting: ${locations.length ? locations.join('; ') : '(belum diisi)'}`,
    '',
    'Karakter saya:',
    ...(characterLines.length ? characterLines : ['- (belum ada karakter)']),
    '',
    'Beat plot saya:',
    ...beatLines,
    '',
    'Outline bab saya:',
    ...(outlineLines.length ? outlineLines : ['- (belum ada bab outline)']),
    '',
    'Scene saya:',
    ...(sceneLines.length ? sceneLines : ['- (belum ada scene)']),
  ]
}

const GUARD_LINES = [
  'Jangan menuliskan bab atau scene untuk saya; cukup beri pertanyaan dan saran yang bisa saya terima atau tolak.',
  'Jangan mengubah data saya tanpa izin.',
]

function buildPrompt(
  stageId: StageId,
  state: ProjectState,
  focusLines: string[],
  taskLines: string[],
): string {
  const stage = getStage(stageId)
  return [
    `Berperanlah sebagai ${MENTOR_NAME}, mentor menulisku di PetaNara.`,
    `Saya sedang menulis novel fiksi dan berada di tahap "${stage.name}" (${stage.goal})`,
    '',
    ...projectDataLines(state),
    '',
    ...focusLines,
    'Tolong bantu saya sebagai mentor menulis:',
    ...taskLines,
    ...GUARD_LINES,
  ].join('\n')
}

const STAGE_VARIANTS: Partial<
  Record<StageId, { id: string; label: string; focus: string[]; tasks: string[] }[]>
> = {
  'kota-karakter': [
    {
      id: 'keinginan-vs-kebutuhan',
      label: 'Uji keinginan vs kebutuhan',
      focus: [
        'Fokus: uji keinginan vs kebutuhan protagonis saya.',
      ],
      tasks: [
        '1. Apakah keinginan dan kebutuhan protagonis saya benar-benar bertabrakan? Tunjukkan titik tabrakannya.',
        '2. Ajukan maksimal 3 pertanyaan yang membuat tabrakan itu lebih tajam.',
        '3. Beri 1 contoh perbaikan singkat pada rumusan keinginan/kebutuhannya.',
      ],
    },
    {
      id: 'antagonis-terasa-benar',
      label: 'Buat antagonis terasa benar',
      focus: [
        'Fokus: buat antagonis saya terasa benar dari sisinya.',
      ],
      tasks: [
        '1. Nilai apakah antagonis saya punya alasan yang terasa benar dari sudut pandangnya sendiri.',
        '2. Ajukan maksimal 3 pertanyaan tentang apa yang ia lindungi dan harga yang ia takutkan.',
        '3. Beri 1 contoh perbaikan singkat agar ia tidak terasa sekadar jahat.',
      ],
    },
    {
      id: 'luka-dan-kebohongan',
      label: 'Pertanyaan luka & kebohongan',
      focus: [
        'Fokus: gali luka dan kebohongan yang dipercayai tokoh saya.',
      ],
      tasks: [
        '1. Apakah luka dan kebohongan tokoh saya saling menjelaskan, atau hanya berdampingan?',
        '2. Ajukan maksimal 3 pertanyaan tentang peristiwa luka dan momen kebohongan itu runtuh.',
        '3. Beri 1 contoh perbaikan singkat pada rumusan kebohongannya.',
      ],
    },
  ],
  'menara-plot': [
    {
      id: 'sebab-akibat-beat',
      label: 'Uji sebab-akibat antar-beat',
      focus: [
        'Fokus: uji rantai sebab-akibat antar-beat saya.',
      ],
      tasks: [
        '1. Periksa tiap sambungan beat: apakah beat berikutnya terjadi KARENA beat sebelumnya, atau hanya sesudahnya?',
        '2. Sebutkan sambungan terlemah dan ajukan maksimal 3 pertanyaan untuk memperkuatnya.',
        '3. Beri 1 contoh perbaikan singkat pada satu sambungan beat.',
      ],
    },
    {
      id: 'beat-tanpa-perubahan',
      label: 'Cari beat tanpa perubahan',
      focus: [
        'Fokus: cari beat yang tidak mengubah apa-apa.',
      ],
      tasks: [
        '1. Beat mana yang bila dihapus, cerita tetap berjalan sama? Jelaskan kenapa.',
        '2. Ajukan maksimal 3 pertanyaan tentang apa yang harus berubah di beat itu (taruhan, pengetahuan, atau pilihan).',
        '3. Beri 1 contoh perbaikan singkat agar beat itu mengubah keadaan.',
      ],
    },
    {
      id: 'klimaks-dari-kebutuhan',
      label: 'Uji pilihan klimaks dari kebutuhan',
      focus: [
        'Fokus: uji apakah pilihan klimaks saya lahir dari kebutuhan protagonis, bukan keinginannya.',
      ],
      tasks: [
        '1. Nilai pilihan di Klimaks: apakah hanya bisa diambil tokoh yang sudah menerima kebutuhannya?',
        '2. Ajukan maksimal 3 pertanyaan tentang harga pilihan itu dan apa yang ia lepaskan.',
        '3. Beri 1 contoh perbaikan singkat agar klimaks terasa dibayar oleh perjalanan tokoh.',
      ],
    },
  ],
  'hutan-scene': [
    {
      id: 'konflik-scene',
      label: 'Uji konflik tiap scene',
      focus: [
        'Fokus: uji konflik tiap kartu scene saya.',
      ],
      tasks: [
        '1. Periksa tiap scene: apakah tujuannya jelas, konfliknya nyata menghalangi tujuan itu, dan hasilnya mengubah sesuatu?',
        '2. Sebutkan scene dengan konflik terlemah dan ajukan maksimal 3 pertanyaan untuk menajamkannya.',
        '3. Beri 1 contoh perbaikan singkat pada konflik scene itu.',
      ],
    },
    {
      id: 'scene-tanpa-perubahan',
      label: 'Cari scene tanpa perubahan',
      focus: [
        'Fokus: cari scene yang tidak mengubah apa-apa.',
      ],
      tasks: [
        '1. Scene mana yang berakhir dengan keadaan sama seperti awalnya? Jelaskan kenapa.',
        '2. Ajukan maksimal 3 pertanyaan tentang perubahan apa yang bisa terjadi (keputusan, pengetahuan, hubungan).',
        '3. Beri 1 contoh perbaikan singkat pada hasil scene itu.',
      ],
    },
    {
      id: 'urutan-scene-bab1',
      label: 'Saran urutan scene bab 1',
      focus: [
        'Fokus: nilai urutan scene bab 1 saya.',
      ],
      tasks: [
        '1. Apakah urutan scene bab 1 menaikkan taruhan secara bertahap menuju akhir bab?',
        '2. Sarankan urutan alternatif bila ada, dengan alasan singkat per perpindahan.',
        '3. Ajukan maksimal 3 pertanyaan tentang janji cerita yang harus terasa di akhir bab 1.',
      ],
    },
  ],
}

export function buildMentorPrompt(stageId: StageId, state: ProjectState): string {
  const stage = getStage(stageId)
  const focus: Partial<Record<StageId, string[]>> = {
    'perpustakaan-draft': [
      `Fokus tahap ini: bab 1 saya sudah ${chapterOneWordCount(state.project)} kata dari target ${state.project.manuscript.targetBab1Kata}. Bantu saya menjaga momentum tanpa mengedit di tengah jalan.`,
    ],
  }
  return buildPrompt(stageId, state, focus[stageId] ?? [], [
    `1. Nilai apakah isian saya untuk tahap "${stage.name}" sudah cukup jelas, dan sebutkan bagian terlemahnya.`,
    '2. Ajukan maksimal 3 pertanyaan lanjutan yang membuat isian saya lebih tajam.',
    '3. Beri 1 contoh perbaikan singkat, tanpa menuliskan bab untuk saya.',
  ])
}

/**
 * Varian prompt siap salin per tahap. Tahap 3–5 punya 3 varian sesuai
 * paket tahap 3–5; tahap lain satu varian umum.
 */
export function mentorVariants(stageId: StageId, state: ProjectState): MentorVariant[] {
  const variants = STAGE_VARIANTS[stageId]
  if (!variants) {
    return [{ id: 'umum', label: 'Prompt mentor', prompt: buildMentorPrompt(stageId, state) }]
  }
  return variants.map((variant) => ({
    id: variant.id,
    label: variant.label,
    prompt: buildPrompt(stageId, state, variant.focus, variant.tasks),
  }))
}
