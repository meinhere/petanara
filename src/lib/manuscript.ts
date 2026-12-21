import type {
  ManuscriptContent,
  OutlineChapter,
  ProjectData,
  RichTextDocument,
  SceneCard,
} from './types'

/** Hitung kata: token huruf/angka, kata berimbuhan tanda hubung dihitung satu. */
export function countWords(text: string): number {
  const matches = text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)
  return matches ? matches.length : 0
}

/** Nomor bab (1-based) dari bab outline; 0 bila tidak ditemukan. */
export function chapterNumber(project: ProjectData, babId: string): number {
  return project.outline.findIndex((chapter) => chapter.id === babId) + 1
}

export function firstChapter(project: ProjectData): OutlineChapter | undefined {
  return project.outline[0]
}

/** Scene satu bab outline, terurut. */
export function scenesOfChapter(project: ProjectData, babId: string): SceneCard[] {
  return project.scenes
    .filter((scene) => scene.babId === babId)
    .sort((a, b) => a.urutan - b.urutan)
}

/** Semua scene terurut per bab outline lalu urutan scene. */
export function sortedScenes(project: ProjectData): SceneCard[] {
  return project.outline.flatMap((chapter) => scenesOfChapter(project, chapter.id))
}

export function firstChapterScenes(project: ProjectData): SceneCard[] {
  const chapter = firstChapter(project)
  return chapter ? scenesOfChapter(project, chapter.id) : []
}

/** Kartu bab 1 yang memenuhi syarat wajib: tujuan + konflik terisi. */
export function qualifyingFirstChapterScenes(project: ProjectData): SceneCard[] {
  return firstChapterScenes(project).filter(
    (scene) => scene.tujuan.trim().length > 0 && scene.halangan.trim().length > 0,
  )
}

export interface ManuscriptEntry {
  /** Id entri editor: `scene:<sceneId>` atau `chapter:<outlineId>`. */
  entryId: string
  kind: 'scene' | 'chapter'
  babId: string
  /** Nomor bab outline (1-based). */
  bab: number
  urutan: number
  judul: string
  content: ManuscriptContent
  scene?: SceneCard
  chapter?: OutlineChapter
}

/**
 * Daftar entri naskah untuk editor & ekspor. Bab editor = bab outline.
 * Tiap bab menyumbang entri bab (tulisan langsung di bab) bila bab belum
 * punya scene atau isi babnya sudah ditulis, lalu entri scene-nya berurutan.
 */
export function manuscriptEntries(project: ProjectData): ManuscriptEntry[] {
  const entries: ManuscriptEntry[] = []
  project.outline.forEach((chapter, index) => {
    const bab = index + 1
    const scenes = scenesOfChapter(project, chapter.id)
    if (scenes.length === 0 || chapter.content.text.trim().length > 0) {
      entries.push({
        entryId: `chapter:${chapter.id}`,
        kind: 'chapter',
        babId: chapter.id,
        bab,
        urutan: 0,
        judul: chapter.judul,
        content: chapter.content,
        chapter,
      })
    }
    for (const scene of scenes) {
      entries.push({
        entryId: `scene:${scene.id}`,
        kind: 'scene',
        babId: chapter.id,
        bab,
        urutan: scene.urutan,
        judul: scene.judul,
        content: scene.content,
        scene,
        chapter,
      })
    }
  })
  return entries
}

export function entryWordCount(entry: ManuscriptEntry): number {
  return countWords(entry.content.text)
}

/** Kata satu bab outline: isi bab langsung + semua scene-nya. */
export function chapterWordCount(project: ProjectData, babId: string): number {
  const chapter = project.outline.find((item) => item.id === babId)
  if (!chapter) return 0
  const scenesWords = scenesOfChapter(project, babId).reduce(
    (total, scene) => total + countWords(scene.content.text),
    0,
  )
  return countWords(chapter.content.text) + scenesWords
}

export function chapterOneWordCount(project: ProjectData): number {
  const chapter = firstChapter(project)
  return chapter ? chapterWordCount(project, chapter.id) : 0
}

/** Teks satu bab outline: isi bab langsung lalu scene-nya berurutan. */
export function chapterText(project: ProjectData, babId: string): string {
  const chapter = project.outline.find((item) => item.id === babId)
  if (!chapter) return ''
  const parts = [chapter.content.text.trim()]
  for (const scene of scenesOfChapter(project, babId)) {
    parts.push(scene.content.text.trim())
  }
  return parts.filter(Boolean).join('\n\n')
}

/** Seluruh teks bab 1, dipakai gerbang revisi dan kutipan mentor. */
export function chapterOneText(project: ProjectData): string {
  const chapter = firstChapter(project)
  return chapter ? chapterText(project, chapter.id) : ''
}

export function chapterOneHasText(project: ProjectData): boolean {
  return chapterOneWordCount(project) > 0
}

/** Judul tampil ekspor: judul tahap 8, lalu judul lama, lalu fallback jujur. */
export function displayTitle(project: ProjectData): string {
  return project.projectTitle.trim() || project.judul.trim() || 'Naskah PetaNara'
}

export function totalWordCount(project: ProjectData): number {
  return manuscriptEntries(project).reduce(
    (total, entry) => total + entryWordCount(entry),
    0,
  )
}

interface DocNode {
  type?: string
  text?: string
  content?: DocNode[]
}

function inlineText(node: DocNode): string {
  if (node.type === 'text') return node.text ?? ''
  if (node.type === 'hardBreak') return '\n'
  return (node.content ?? []).map(inlineText).join('')
}

function blockTexts(node: DocNode): string[] {
  switch (node.type) {
    case 'paragraph':
    case 'heading':
      return [inlineText(node)]
    case 'horizontalRule':
      // Pemisah scene tampil sebagai *** di semua ekspor teks.
      return ['***']
    case 'blockquote':
    case 'bulletList':
    case 'orderedList':
    case 'listItem':
      return (node.content ?? []).flatMap(blockTexts)
    default:
      return node.content ? node.content.flatMap(blockTexts) : []
  }
}

/**
 * Teks polos dari dokumen TipTap untuk hitung kata dan ekspor.
 * Pemisah scene (horizontalRule) menjadi baris "***"; blok lain
 * digabung dengan baris kosong seperti perilaku editor sebelumnya.
 */
export function docToPlainText(doc: RichTextDocument): string {
  return blockTexts(doc as DocNode)
    .map((part) => part.trim())
    .filter(Boolean)
    .join('\n\n')
}

/** Ubah teks polos menjadi dokumen TipTap sederhana (satu paragraf per baris kosong). */
export function textToDoc(text: string): RichTextDocument {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
  if (paragraphs.length === 0) return { type: 'doc', content: [{ type: 'paragraph' }] }
  return {
    type: 'doc',
    content: paragraphs.map((paragraph) =>
      paragraph === '***'
        ? { type: 'horizontalRule' }
        : {
            type: 'paragraph',
            content: [{ type: 'text', text: paragraph }],
          },
    ),
  }
}

export type ManuscriptExportFormat = 'md' | 'txt'

/**
 * Susun naskah utuh untuk ekspor: judul bab outline lalu isi bab dan
 * scene-nya berurutan. Teks polos dari editor dipakai apa adanya.
 */
export function buildManuscriptExport(
  project: ProjectData,
  format: ManuscriptExportFormat,
): string {
  const title = displayTitle(project)
  const lines: string[] = [format === 'md' ? `# ${title}` : title.toUpperCase(), '']
  if (project.outline.length === 0) {
    lines.push('(Naskah masih kosong.)')
    return lines.join('\n')
  }
  project.outline.forEach((chapter, index) => {
    const bab = index + 1
    const chapterTitle = chapter.judul.trim()
    const heading = chapterTitle ? `Bab ${bab} — ${chapterTitle}` : `Bab ${bab}`
    lines.push(format === 'md' ? `## ${heading}` : heading.toUpperCase(), '')
    if (chapter.content.text.trim()) {
      lines.push(chapter.content.text.trim(), '')
    }
    for (const scene of scenesOfChapter(project, chapter.id)) {
      const sceneHeading = scene.judul.trim() || 'Scene tanpa judul'
      lines.push(format === 'md' ? `### ${sceneHeading}` : sceneHeading, '')
      lines.push(scene.content.text.trim() || '(Belum ditulis.)', '')
    }
    if (!chapter.content.text.trim() && scenesOfChapter(project, chapter.id).length === 0) {
      lines.push('(Belum ditulis.)', '')
    }
  })
  return lines.join('\n').trimEnd() + '\n'
}

function filenameSlug(project: ProjectData): string {
  const source =
    project.projectTitle.trim() ||
    project.judul.trim() ||
    project.logline.trim().split(/\s+/).slice(0, 6).join(' ') ||
    'naskah-petanara'
  const slug = source
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return slug || 'naskah-petanara'
}

/** Nama berkas ekspor dari judul proyek atau ringkasan logline. */
export function manuscriptFilename(project: ProjectData, format: ManuscriptExportFormat): string {
  return `${filenameSlug(project)}.${format}`
}

/** Nama berkas untuk semua format ekspor tahap 8. */
export function exportFilename(project: ProjectData, extension: string): string {
  return `${filenameSlug(project)}.${extension}`
}
