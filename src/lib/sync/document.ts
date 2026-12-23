import type { ProjectState } from '../types'
import { displayTitle, totalWordCount } from '../manuscript'
import type { CloudProject, CloudProjectSummary, ProjectSummary } from './types'

/**
 * Utilitas dokumen untuk sinkronisasi: sidik jari isi, deteksi proyek
 * kosong, dan ringkasan pembeda. Murni dan teruji terpisah dari jaringan.
 */

/** Stringify stabil: urutan kunci objek tidak memengaruhi hasil. */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null'
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`
  }
  const record = value as Record<string, unknown>
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort()
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(',')}}`
}

/**
 * Sidik jari isi proyek. `updatedAt` sengaja dikecualikan: ia berubah
 * setiap autosave lokal walau isi sama, dan tidak boleh memicu dorongan
 * atau konflik palsu.
 */
export function documentHash(state: ProjectState): string {
  const canonical = stableStringify({
    schemaVersion: state.schemaVersion,
    project: state.project,
    completed: state.completed,
    celebrationSeen: state.celebrationSeen,
  })
  // FNV-1a 32-bit cukup untuk deteksi perubahan, bukan keamanan.
  let hash = 0x811c9dc5
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function documentsEqual(a: ProjectState, b: ProjectState): boolean {
  return documentHash(a) === documentHash(b)
}

/**
 * Proyek dianggap kosong hanya bila benar-benar belum disentuh: belum ada
 * tahap selesai, semua isian teks kosong, dan naskah 0 kata. Satu kalimat
 * logline saja sudah cukup membuatnya "berisi" dan layak dilindungi dari
 * penimpaan diam-diam.
 */
export function isEmptyProject(state: ProjectState): boolean {
  const project = state.project
  if (state.completed.length > 0) return false
  const texts = [
    project.judul,
    project.projectTitle,
    project.genre,
    project.logline,
    project.tema,
    project.targetPembaca,
    project.aturanDunia,
    ...project.lokasi,
    ...Object.values(project.plotBeats),
  ]
  if (texts.some((text) => text.trim().length > 0)) return false
  if (
    project.characters.some((character) =>
      [
        character.nama,
        character.keinginan,
        character.kebutuhan,
        character.luka,
        character.kebohongan,
        character.relasi,
        character.catatan,
      ].some((text) => text.trim().length > 0),
    )
  ) {
    return false
  }
  if (
    project.outline.some(
      (chapter) =>
        chapter.judul.trim().length > 0 ||
        chapter.isi.trim().length > 0 ||
        chapter.content.text.trim().length > 0,
    )
  ) {
    return false
  }
  if (
    project.scenes.some(
      (scene) =>
        scene.judul.trim().length > 0 ||
        scene.lokasi.trim().length > 0 ||
        scene.tujuan.trim().length > 0 ||
        scene.halangan.trim().length > 0 ||
        scene.hasil.trim().length > 0 ||
        scene.content.text.trim().length > 0,
    )
  ) {
    return false
  }
  if (Object.values(project.revision.notes).some((note) => note.trim().length > 0)) {
    return false
  }
  return totalWordCount(project) === 0
}

export function summarizeState(
  state: ProjectState,
  updatedAt: string | null,
): ProjectSummary {
  return {
    title: displayTitle(state.project),
    wordCount: totalWordCount(state.project),
    completedStages: state.completed.length,
    updatedAt,
  }
}

export function summarizeCloudProject(project: CloudProject): CloudProjectSummary {
  return {
    ...summarizeState(project.document, project.updatedAt),
    // Judul kolom menang bila ada (mis. salinan konflik), selain itu
    // judul dari dokumennya sendiri.
    title: project.title?.trim() ? project.title : displayTitle(project.document.project),
    id: project.id,
    version: project.version,
    documentHash: documentHash(project.document),
  }
}

export function projectTitle(state: ProjectState): string {
  return displayTitle(state.project)
}

/** Judul salinan konflik, mis. "Pemburu Naga (salinan konflik 22 Desember 2026)". */
export function conflictCopyTitle(state: ProjectState, date: Date): string {
  const tanggal = date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  return `${displayTitle(state.project)} (salinan konflik ${tanggal})`
}
