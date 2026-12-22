import type { ProjectState, StageId } from '../../lib/types'
import {
  chapterNumber,
  chapterOneText,
  chapterOneWordCount,
  sortedScenes,
} from '../../lib/manuscript'
import { revisionCheckedCount } from '../../lib/revision'
import { graphSummaryLines } from '../../lib/storyGraph'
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
    ...(graphSummaryLines(p.storyGraph).length
      ? ['', ...graphSummaryLines(p.storyGraph)]
      : []),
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

const CHAPTER_ONE_EXCERPT_LIMIT = 1500

/** Kutipan bab 1 untuk prompt revisi; dipotong jujur dengan penanda. */
export function chapterOneExcerptLines(state: ProjectState): string[] {
  const text = chapterOneText(state.project).trim()
  if (!text) {
    return ['Kutipan bab 1 saya:', '(bab 1 belum berisi teks)']
  }
  const excerpt = text.slice(0, CHAPTER_ONE_EXCERPT_LIMIT)
  const lines = [
    `Kutipan bab 1 saya (maksimal ${CHAPTER_ONE_EXCERPT_LIMIT} karakter):`,
    '"""',
    excerpt,
    '"""',
  ]
  if (text.length > CHAPTER_ONE_EXCERPT_LIMIT) {
    lines.push(
      `[Penanda: kutipan terpotong pada ${CHAPTER_ONE_EXCERPT_LIMIT} karakter dari total ${text.length} karakter bab 1.]`,
    )
  }
  return lines
}

function revisionFocusLines(state: ProjectState): string[] {
  const checked = revisionCheckedCount(state.project)
  const notes = Object.entries(state.project.revision.notes)
    .filter(([, note]) => note.trim())
    .map(([id, note]) => `- ${id}: ${note.trim()}`)
  return [
    `Kemajuan checklist revisi bab 1 saya: ${checked} dari 10 butir tercentang.`,
    ...(notes.length ? ['Catatan perubahan saya:', ...notes] : []),
    '',
    ...chapterOneExcerptLines(state),
  ]
}

const STAGE_VARIANTS: Partial<
  Record<
    StageId,
    {
      id: string
      label: string
      focus: string[] | ((state: ProjectState) => string[])
      tasks: string[]
    }[]
  >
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
  'cermin-revisi': [
    {
      id: 'uji-pembuka-bab1',
      label: 'Uji pembuka bab 1ku',
      focus: (state) => [
        'Fokus: uji pembuka bab 1 saya dari sudut pandang pembaca pertama.',
        ...revisionFocusLines(state),
      ],
      tasks: [
        '1. Di akhir paragraf ketiga, apa yang sudah diketahui pembaca tentang siapa tokohnya, di mana ia berada, dan apa yang tidak beres?',
        '2. Apa yang membuat pembaca penasaran untuk lanjut, dan di titik mana perhatian pembaca menurun? Sebutkan kalimat atau paragrafnya.',
        '3. Ajukan maksimal 3 pertanyaan revisi yang bisa saya jawab sendiri. Jangan menuliskan ulang bab saya.',
      ],
    },
    {
      id: 'dialog-terdengar-sama',
      label: 'Dialogku terdengar sama?',
      focus: (state) => [
        'Fokus: uji apakah suara dialog tokoh-tokoh saya bisa dibedakan.',
        ...revisionFocusLines(state),
      ],
      tasks: [
        '1. Tandai dialog yang sulit dibedakan penuturnya bila nama penuturnya dihapus; kutip potongan pendeknya sebagai bukti.',
        '2. Untuk tiap tokoh yang berbicara, sarankan ciri pembeda suara: pilihan kata, panjang kalimat, hal yang ia hindari, atau kebiasaan bicara.',
        '3. Jangan menulis ulang dialog saya; cukup beri ciri pembeda dan maksimal 3 pertanyaan agar saya merevisinya sendiri.',
      ],
    },
    {
      id: 'tandai-yang-dipangkas',
      label: 'Tandai yang perlu dipangkas',
      focus: (state) => [
        'Fokus: tandai bagian bab 1 saya yang layak dipangkas atau dipadatkan.',
        ...revisionFocusLines(state),
      ],
      tasks: [
        '1. Tandai kalimat yang layak dipangkas atau dipadatkan beserta alasannya (berulang, kata pengisi, atau menjelaskan yang sudah ditunjukkan aksi).',
        '2. Kelompokkan tanda itu dari yang paling berdampak sampai yang paling ringan.',
        '3. Jangan menulis ulang bab saya; saya yang memutuskan pemangkasannya.',
      ],
    },
  ],
  'gerbang-terbit': [
    {
      id: 'sinopsis-dibagikan',
      label: 'Sinopsis untuk dibagikan',
      focus: (state) => [
        `Judul novel sementara saya: ${orDash(state.project.projectTitle || state.project.judul)}`,
        'Fokus: susun draf sinopsis satu halaman dari logline dan 8 beat saya.',
      ],
      tasks: [
        '1. Susun draf sinopsis satu halaman (sekitar 300–400 kata) dari logline dan 8 beat saya, dengan alur yang runtut untuk dibaca orang yang belum mengenal cerita ini.',
        '2. Tandai bagian yang masih kabur atau melompat, agar saya tahu apa yang harus saya perjelas.',
        '3. Draf ini bahan yang akan saya sunting sendiri; jangan menganggapnya final dan jangan mengubah data proyek saya.',
      ],
    },
    {
      id: 'blurb-sampul-belakang',
      label: 'Blurb sampul belakang',
      focus: (state) => [
        `Judul novel sementara saya: ${orDash(state.project.projectTitle || state.project.judul)}`,
        'Fokus: tulis draf blurb sampul belakang yang menjual janji cerita tanpa membocorkan akhir.',
      ],
      tasks: [
        '1. Tulis draf blurb 120–150 kata: tokoh, keinginan, halangan, dan taruhan — tanpa membocorkan klimaks dan resolusi.',
        '2. Akhiri dengan pertanyaan atau ketegangan yang membuat calon pembaca ingin membuka bab 1.',
        '3. Beri 2 alternatif kalimat pembuka blurb; saya yang memilih dan menyuntingnya.',
      ],
    },
    {
      id: 'pertanyaan-pembaca-pertama',
      label: 'Pertanyaan untuk pembaca pertama',
      focus: (state) => [
        'Fokus: siapkan pertanyaan umpan balik untuk pembaca beta berdasarkan bab 1 saya.',
        ...chapterOneExcerptLines(state),
      ],
      tasks: [
        '1. Buat daftar 8–10 pertanyaan untuk pembaca pertama setelah membaca bab 1: kejelasan pembuka, tokoh yang diingat, momen bosan, momen penasaran, dan keinginan lanjut.',
        '2. Buat pertanyaan yang mengundang jawaban jujur dan spesifik, bukan sekadar "bagus atau tidak".',
        '3. Tandai 3 pertanyaan terpenting bila pembaca beta hanya sempat menjawab sedikit.',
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
 * Varian prompt siap salin per tahap. Tahap 3–5 dan 7–8 punya 3 varian;
 * tahap lain satu varian umum.
 */
export function mentorVariants(stageId: StageId, state: ProjectState): MentorVariant[] {
  const variants = STAGE_VARIANTS[stageId]
  if (!variants) {
    return [{ id: 'umum', label: 'Prompt mentor', prompt: buildMentorPrompt(stageId, state) }]
  }
  return variants.map((variant) => ({
    id: variant.id,
    label: variant.label,
    prompt: buildPrompt(
      stageId,
      state,
      typeof variant.focus === 'function' ? variant.focus(state) : variant.focus,
      variant.tasks,
    ),
  }))
}
