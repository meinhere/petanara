import { describe, expect, it } from 'vitest'
import { crc32, createZip } from '../src/lib/zip'
import {
  buildDocx,
  buildEpub,
  buildReadingHtml,
  publishChapters,
} from '../src/features/publish/exports'
import { createEmptyState, type ProjectData } from '../src/lib/types'

interface ParsedZipEntry {
  name: string
  method: number
  crc: number
  localExtraLength: number
  data: Uint8Array
}

function parseZip(bytes: Uint8Array): ParsedZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const decoder = new TextDecoder()
  let eocd = -1
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  expect(eocd).toBeGreaterThanOrEqual(0)
  const count = view.getUint16(eocd + 10, true)
  let offset = view.getUint32(eocd + 16, true)
  const entries: ParsedZipEntry[] = []
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(offset, true)).toBe(0x02014b50)
    const method = view.getUint16(offset + 10, true)
    const crc = view.getUint32(offset + 16, true)
    const size = view.getUint32(offset + 24, true)
    const nameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    const localOffset = view.getUint32(offset + 42, true)
    const name = decoder.decode(bytes.slice(offset + 46, offset + 46 + nameLength))

    expect(view.getUint32(localOffset, true)).toBe(0x04034b50)
    const localNameLength = view.getUint16(localOffset + 26, true)
    const localExtraLength = view.getUint16(localOffset + 28, true)
    const dataStart = localOffset + 30 + localNameLength + localExtraLength
    const data = bytes.slice(dataStart, dataStart + size)
    entries.push({ name, method, crc, localExtraLength, data })
    offset += 46 + nameLength + extraLength + commentLength
  }
  return entries
}

function entryMap(bytes: Uint8Array): Map<string, ParsedZipEntry> {
  return new Map(parseZip(bytes).map((entry) => [entry.name, entry]))
}

function entryText(entry: ParsedZipEntry | undefined): string {
  expect(entry).toBeDefined()
  return new TextDecoder().decode(entry!.data)
}

function parseXml(xml: string): Document {
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  expect(doc.querySelector('parsererror')).toBeNull()
  return doc
}

function publishProject(): ProjectData {
  const project = createEmptyState().project
  project.projectTitle = 'Api & Kabut <Terakhir>'
  project.judul = project.projectTitle
  project.logline = 'Seorang penjaga mercusuar harus menyalakan api terakhir.'
  project.tema = 'keberanian melepaskan masa lalu'
  project.aturanDunia = 'Setiap mantra menghapus satu ingatan pemakainya.'
  project.lokasi = ['Mercusuar Terakhir', 'Kota Garam', '']
  project.characters = [
    {
      id: 'k1', nama: 'Nara', peran: 'protagonis', keinginan: 'menjaga mercusuar',
      kebutuhan: 'melepaskan ingatan', luka: 'kehilangan ibu', kebohongan: 'aku tidak berharga',
      relasi: 'Nara → Penjaga Lama: guru', catatan: '',
    },
  ]
  project.outline = [
    { id: 'bab1', judul: 'Kabut pertama', isi: 'Nara menyalakan api.', content: { doc: null, text: '' } },
    { id: 'bab2', judul: 'Armada tiba', isi: 'Layar hitam muncul.', content: { doc: null, text: 'Layar hitam muncul di cakrawala.' } },
  ]
  project.scenes = [
    {
      id: 's1', babId: 'bab1', urutan: 1, judul: 'Kabut turun', povCharacterId: 'k1',
      lokasi: 'Mercusuar Terakhir', tujuan: 'menyalakan api', halangan: 'sumbu basah',
      hasil: 'api menyala',
      content: { doc: null, text: 'Kabut <script> & "api" turun ke dermaga.\n\nNara menatap lonceng tua.' },
    },
  ]
  return project
}

describe('penulis ZIP store-only', () => {
  it('CRC32 cocok dengan vektor uji baku', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('central directory bisa diparse ulang dan CRC tiap entri cocok', () => {
    const zip = createZip([
      { name: 'mimetype', data: 'application/epub+zip' },
      { name: 'isi/teks.txt', data: 'Kabut turun ke dermaga.' },
    ])
    expect(String.fromCharCode(zip[0]!, zip[1]!)).toBe('PK')
    const entries = parseZip(zip)
    expect(entries.map((entry) => entry.name)).toEqual(['mimetype', 'isi/teks.txt'])
    for (const entry of entries) {
      expect(entry.method).toBe(0)
      expect(entry.crc).toBe(crc32(entry.data))
    }
    expect(entries[0]?.localExtraLength).toBe(0)
    expect(entryText(entries[1])).toBe('Kabut turun ke dermaga.')
  })
})

describe('model bab publikasi', () => {
  it('menyusun bab dan scene berurutan', () => {
    const chapters = publishChapters(publishProject())
    expect(chapters.map((chapter) => chapter.heading)).toEqual([
      'Bab 1 — Kabut pertama',
      'Bab 2 — Armada tiba',
    ])
    expect(chapters[0]?.sections[0]?.heading).toBe('Kabut turun')
    expect(chapters[0]?.sections[0]?.paragraphs).toHaveLength(2)
    expect(chapters[1]?.hasText).toBe(true)
  })
})

describe('ekspor EPUB', () => {
  it('mimetype pertama dan stored, struktur OPF/nav/bab valid dan ter-escape', () => {
    const epub = buildEpub(publishProject(), {
      uuid: '123e4567-e89b-42d3-a456-426614174000',
      modified: new Date('2026-12-21T09:00:00.000Z'),
    })
    const entries = parseZip(epub)
    expect(entries[0]?.name).toBe('mimetype')
    expect(entries[0]?.method).toBe(0)
    expect(entries[0]?.localExtraLength).toBe(0)
    expect(entryText(entries[0])).toBe('application/epub+zip')

    const map = entryMap(epub)
    const container = parseXml(entryText(map.get('META-INF/container.xml')))
    expect(container.querySelector('rootfile')?.getAttribute('full-path')).toBe(
      'OEBPS/content.opf',
    )

    const opfText = entryText(map.get('OEBPS/content.opf'))
    const opf = parseXml(opfText)
    expect(opf.querySelector('identifier')?.textContent).toBe(
      'urn:uuid:123e4567-e89b-42d3-a456-426614174000',
    )
    expect(opf.querySelector('language')?.textContent).toBe('id')
    expect(opfText).toContain('2026-12-21T09:00:00Z')
    expect(opfText).toContain('Api &amp; Kabut &lt;Terakhir&gt;')
    expect(opf.querySelectorAll('manifest item')).toHaveLength(4)
    expect(opf.querySelectorAll('spine itemref')).toHaveLength(3)

    const nav = parseXml(entryText(map.get('OEBPS/nav.xhtml')))
    expect(nav.querySelectorAll('a')).toHaveLength(2)
    expect(nav.querySelector('a')?.getAttribute('href')).toBe('chapter-1.xhtml')

    const chapterText = entryText(map.get('OEBPS/chapter-1.xhtml'))
    const chapter = parseXml(chapterText)
    expect(chapter.querySelector('h1')?.textContent).toBe('Bab 1 — Kabut pertama')
    expect(chapter.body.textContent).toContain('Kabut <script> & "api" turun ke dermaga.')
    expect(chapterText).toContain('&lt;script&gt; &amp; &quot;api&quot;')
    expect(chapterText).not.toContain('<script>')
    expect(entryText(map.get('OEBPS/style.css'))).toContain('font-family')
  })
})

describe('ekspor DOCX', () => {
  it('bagian wajib ada, XML well-formed, dan teks bab ter-escape', () => {
    const docx = buildDocx(publishProject())
    expect(String.fromCharCode(docx[0]!, docx[1]!)).toBe('PK')
    const map = entryMap(docx)
    for (const name of [
      '[Content_Types].xml',
      '_rels/.rels',
      'word/document.xml',
      'word/styles.xml',
      'word/_rels/document.xml.rels',
    ]) {
      expect(map.has(name)).toBe(true)
    }
    parseXml(entryText(map.get('[Content_Types].xml')))
    parseXml(entryText(map.get('_rels/.rels')))
    parseXml(entryText(map.get('word/styles.xml')))
    const documentText = entryText(map.get('word/document.xml'))
    const document = parseXml(documentText)
    expect(document.documentElement.textContent).toContain('Api & Kabut <Terakhir>')
    expect(document.documentElement.textContent).toContain('Bab 1 — Kabut pertama')
    expect(document.documentElement.textContent).toContain('Kabut <script> & "api" turun ke dermaga.')
    expect(documentText).toContain('&lt;script&gt; &amp; &quot;api&quot;')
    expect(documentText).not.toContain('<script>')
  })
})

describe('halaman baca HTML mandiri', () => {
  it('berisi halaman judul, bible ringkas, dan teks bab yang ter-escape', () => {
    const html = buildReadingHtml(publishProject())
    expect(html).toContain('<!doctype html>')
    expect(html).toContain('<html lang="id">')
    expect(html).toContain('Api &amp; Kabut &lt;Terakhir&gt;')
    expect(html).toContain('Seorang penjaga mercusuar')
    expect(html).toContain('keberanian melepaskan masa lalu')
    expect(html).toContain('Mercusuar Terakhir')
    expect(html).toContain('Nara')
    expect(html).toContain('Bab 1 — Kabut pertama')
    expect(html).toContain('Kabut &lt;script&gt; &amp; &quot;api&quot; turun ke dermaga.')
    expect(html).not.toContain('<script>')
    expect(html).toContain('Dibuat dengan PetaNara')
  })
})
