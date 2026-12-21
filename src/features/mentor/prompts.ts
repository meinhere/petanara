import type { ProjectState, StageId } from '../../lib/types'
import { getStage } from '../stage-wizard/stages'

export const MENTOR_NAME = 'Mentor PetaNara'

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
  return value.trim() ? value.trim() : '(belum diisi)'
}

export function buildMentorPrompt(stageId: StageId, state: ProjectState): string {
  const stage = getStage(stageId)
  const p = state.project
  const locations = p.lokasi.map((item) => item.trim()).filter(Boolean)
  const lines = [
    `Saya sedang menulis novel fiksi dan berada di tahap "${stage.name}" (${stage.goal})`,
    '',
    'Data proyek saya:',
    `- Genre: ${orDash(p.genre)}`,
    `- Logline: ${orDash(p.logline)}`,
    `- Tema: ${orDash(p.tema)}`,
    `- Target pembaca: ${orDash(p.targetPembaca)}`,
    `- Aturan dunia: ${orDash(p.aturanDunia)}`,
    `- Lokasi penting: ${locations.length ? locations.join('; ') : '(belum diisi)'}`,
    '',
    'Tolong bantu saya sebagai mentor menulis:',
    `1. Nilai apakah isian saya untuk tahap "${stage.name}" sudah cukup jelas, dan sebutkan bagian terlemahnya.`,
    '2. Ajukan maksimal 3 pertanyaan lanjutan yang membuat isian saya lebih tajam.',
    '3. Beri 1 contoh perbaikan singkat, tanpa menuliskan bab untuk saya.',
    'Jangan mengubah data saya tanpa izin; cukup beri saran yang bisa saya terima atau tolak.',
  ]
  return lines.join('\n')
}
