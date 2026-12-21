import { describe, expect, it } from 'vitest'
import {
  buildManuscriptExport,
  chapterOneHasText,
  chapterOneText,
  chapterOneWordCount,
  countWords,
  displayTitle,
  docToPlainText,
  exportFilename,
  manuscriptFilename,
  textToDoc,
  totalWordCount,
} from '../src/lib/manuscript'
import { createEmptyState, type ProjectData } from '../src/lib/types'

function projectWithScenes(): ProjectData {
  const project = createEmptyState().project
  project.judul = 'Api Terakhir di Mercusuar'
  project.outline = [
    { id: 'bab1', judul: 'Kabut pertama', isi: 'Nara menyalakan api.', content: { doc: null, text: '' } },
    { id: 'bab2', judul: 'Armada tiba', isi: 'Layar hitam muncul.', content: { doc: null, text: '' } },
  ]
  project.scenes = [
    {
      id: 's2', babId: 'bab1', urutan: 2, judul: 'Api padam', lokasi: '', tujuan: 'x',
      halangan: '', hasil: '', content: { doc: null, text: 'Api itu padam sebelum senja.' },
    },
    {
      id: 's1', babId: 'bab1', urutan: 1, judul: 'Kabut turun', lokasi: '', tujuan: 'x',
      halangan: '', hasil: '', content: { doc: null, text: 'Kabut turun ke dermaga.' },
    },
    {
      id: 's3', babId: 'bab2', urutan: 1, judul: 'Layar hitam', lokasi: '', tujuan: 'x',
      halangan: '', hasil: '', content: { doc: null, text: 'Layar hitam muncul di cakrawala.' },
    },
  ]
  return project
}

describe('hitung kata', () => {
  it('menghitung kata Indonesia termasuk kata bertanda hubung', () => {
    expect(countWords('Kabut turun ke dermaga.')).toBe(4)
    expect(countWords('anak-anak bermain-main di tepi pantai')).toBe(5)
    expect(countWords('  \n\n ')).toBe(0)
    expect(countWords('Bab 1: api terakhir!')).toBe(4)
  })

  it('menghitung kata bab 1 dan total dari scene', () => {
    const project = projectWithScenes()
    expect(chapterOneWordCount(project)).toBe(9)
    expect(totalWordCount(project)).toBe(14)
  })
})

describe('ekspor naskah', () => {
  it('menyusun .md per bab dan scene berurutan', () => {
    const md = buildManuscriptExport(projectWithScenes(), 'md')
    expect(md).toContain('# Api Terakhir di Mercusuar')
    expect(md).toContain('## Bab 1 — Kabut pertama')
    expect(md.indexOf('## Bab 1')).toBeLessThan(md.indexOf('### Kabut turun'))
    expect(md.indexOf('Kabut turun ke dermaga.')).toBeLessThan(
      md.indexOf('Api itu padam sebelum senja.'),
    )
    expect(md).toContain('## Bab 2 — Armada tiba')
    expect(md).toContain('Layar hitam muncul di cakrawala.')
  })

  it('menyusun .txt dengan judul bab kapital', () => {
    const txt = buildManuscriptExport(projectWithScenes(), 'txt')
    expect(txt).toContain('API TERAKHIR DI MERCUSUAR')
    expect(txt).toContain('BAB 1 — KABUT PERTAMA')
    expect(txt).toContain('Kabut turun')
  })

  it('nama berkas berasal dari judul atau logline', () => {
    const project = projectWithScenes()
    expect(manuscriptFilename(project, 'md')).toBe('api-terakhir-di-mercusuar.md')
    project.judul = ''
    project.logline = 'Seorang penjaga mercusuar harus menyalakan api terakhir.'
    expect(manuscriptFilename(project, 'txt')).toBe(
      'seorang-penjaga-mercusuar-harus-menyalakan-api.txt',
    )
  })

  it('judul tahap 8 menang atas judul lama untuk ekspor dan nama berkas', () => {
    const project = projectWithScenes()
    project.projectTitle = 'Mercusuar Terakhir'
    expect(displayTitle(project)).toBe('Mercusuar Terakhir')
    expect(buildManuscriptExport(project, 'md')).toContain('# Mercusuar Terakhir')
    expect(exportFilename(project, 'epub')).toBe('mercusuar-terakhir.epub')
    expect(exportFilename(project, 'docx')).toBe('mercusuar-terakhir.docx')
  })

  it('teks bab 1 menggabungkan isi bab dan scene berurutan untuk gerbang revisi', () => {
    const project = projectWithScenes()
    expect(chapterOneHasText(project)).toBe(true)
    expect(chapterOneText(project)).toBe(
      'Kabut turun ke dermaga.\n\nApi itu padam sebelum senja.',
    )
    const empty = createEmptyState().project
    expect(chapterOneHasText(empty)).toBe(false)
    expect(chapterOneText(empty)).toBe('')
  })

  it('naskah kosong tetap menghasilkan berkas yang jujur', () => {
    const md = buildManuscriptExport(createEmptyState().project, 'md')
    expect(md).toContain('(Naskah masih kosong.)')
  })
})

describe('textToDoc', () => {
  it('mengubah paragraf teks polos menjadi dokumen TipTap', () => {
    const doc = textToDoc('Paragraf satu.\n\nParagraf dua.')
    expect(doc.type).toBe('doc')
    expect(doc.content).toHaveLength(2)
    expect(doc.content?.[0]?.content?.[0]?.text).toBe('Paragraf satu.')
  })

  it('baris *** menjadi pemisah scene dan kembali menjadi *** di teks polos', () => {
    const doc = textToDoc('Adegan satu.\n\n***\n\nAdegan dua.')
    expect(doc.content?.[1]?.type).toBe('horizontalRule')
    expect(docToPlainText(doc)).toBe('Adegan satu.\n\n***\n\nAdegan dua.')
  })
})

describe('docToPlainText', () => {
  it('mempertahankan paragraf, judul, kutipan, dan pemisah scene untuk ekspor', () => {
    const doc = {
      type: 'doc' as const,
      content: [
        { type: 'heading', content: [{ type: 'text', text: 'Judul bagian' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Arka ' },
            { type: 'text', text: 'berhenti', marks: [{ type: 'bold' }] },
            { type: 'text', text: '.' },
          ],
        },
        { type: 'horizontalRule' },
        {
          type: 'blockquote',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'Api menyala biru.' }] },
          ],
        },
      ],
    }
    expect(docToPlainText(doc)).toBe(
      'Judul bagian\n\nArka berhenti.\n\n***\n\nApi menyala biru.',
    )
  })

  it('ekspor .md dan .txt memuat pemisah scene *** apa adanya', () => {
    const project = projectWithScenes()
    project.scenes[1]!.content.text = 'Kabut turun ke dermaga.\n\n***\n\nApi menyala biru.'
    expect(buildManuscriptExport(project, 'md')).toContain('\n***\n')
    expect(buildManuscriptExport(project, 'txt')).toContain('\n***\n')
  })
})
