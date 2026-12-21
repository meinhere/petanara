import { createZip } from '../../lib/zip'
import {
  chapterWordCount,
  displayTitle,
  scenesOfChapter,
} from '../../lib/manuscript'
import type { ExportFormat, ProjectData } from '../../lib/types'

export const EXPORT_FORMAT_LABELS: Record<ExportFormat, string> = {
  pdf: 'PDF',
  epub: 'EPUB',
  docx: 'DOCX',
  md: 'Markdown',
  txt: 'Teks',
  html: 'Halaman baca HTML',
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export const escapeHtml = escapeXml

export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
}

export interface PublishSection {
  heading?: string
  paragraphs: string[]
}

export interface PublishChapter {
  number: number
  title: string
  heading: string
  sections: PublishSection[]
  hasText: boolean
}

/** Model bab bersama untuk EPUB, DOCX, halaman baca, dan cetak PDF. */
export function publishChapters(project: ProjectData): PublishChapter[] {
  return project.outline.map((chapter, index) => {
    const number = index + 1
    const title = chapter.judul.trim()
    const sections: PublishSection[] = []
    if (chapter.content.text.trim()) {
      sections.push({ paragraphs: splitParagraphs(chapter.content.text) })
    }
    for (const scene of scenesOfChapter(project, chapter.id)) {
      sections.push({
        heading: scene.judul.trim() || `Scene ${scene.urutan}`,
        paragraphs: scene.content.text.trim()
          ? splitParagraphs(scene.content.text)
          : ['(Belum ditulis.)'],
      })
    }
    if (sections.length === 0) {
      sections.push({ paragraphs: ['(Belum ditulis.)'] })
    }
    return {
      number,
      title,
      heading: title ? `Bab ${number} — ${title}` : `Bab ${number}`,
      sections,
      hasText: chapterWordCount(project, chapter.id) > 0,
    }
  })
}

function xmlParagraph(text: string): string {
  return `<p>${escapeXml(text).replace(/\n/g, '<br/>')}</p>`
}

function htmlParagraph(text: string): string {
  return `<p>${escapeHtml(text).replace(/\n/g, '<br/>')}</p>`
}

export function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const bytes = new Uint8Array(16)
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Math.floor(Math.random() * 256)
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function epubModified(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

const EPUB_CSS = `body { font-family: Georgia, "Crimson Pro", serif; line-height: 1.7; margin: 5%; color: #21312b; }
h1 { font-size: 1.6em; line-height: 1.3; margin: 0 0 1em; }
h2 { font-size: 1.2em; margin: 1.4em 0 0.6em; }
p { margin: 0 0 0.8em; text-align: justify; }
nav ol { line-height: 1.8; }
`

function epubChapterXhtml(chapter: PublishChapter): string {
  const sections = chapter.sections
    .map((section) => {
      const heading = section.heading ? `<h2>${escapeXml(section.heading)}</h2>` : ''
      return `${heading}${section.paragraphs.map(xmlParagraph).join('\n')}`
    })
    .join('\n')
  return `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="id" xml:lang="id">
<head>
<title>${escapeXml(chapter.heading)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
<section epub:type="chapter">
<h1>${escapeXml(chapter.heading)}</h1>
${sections}
</section>
</body>
</html>
`
}

export interface EpubOptions {
  uuid?: string
  modified?: Date
}

/** EPUB 3 minimal valid: mimetype pertama dan stored, OPF, nav, XHTML per bab. */
export function buildEpub(project: ProjectData, options: EpubOptions = {}): Uint8Array {
  const title = displayTitle(project)
  const uuid = options.uuid ?? createUuid()
  const modified = epubModified(options.modified ?? new Date())
  const chapters = publishChapters(project)
  const chapterItems = chapters
    .map(
      (chapter) =>
        `<item id="chapter-${chapter.number}" href="chapter-${chapter.number}.xhtml" media-type="application/xhtml+xml"/>`,
    )
    .join('\n')
  const spineItems = chapters
    .map((chapter) => `<itemref idref="chapter-${chapter.number}"/>`)
    .join('\n')
  const description = project.logline.trim()
    ? `<dc:description>${escapeXml(project.logline.trim())}</dc:description>`
    : ''
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="bookid">urn:uuid:${escapeXml(uuid)}</dc:identifier>
<dc:title>${escapeXml(title)}</dc:title>
<dc:language>id</dc:language>
${description}
<meta property="dcterms:modified">${modified}</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="css" href="style.css" media-type="text/css"/>
${chapterItems}
</manifest>
<spine>
<itemref idref="nav"/>
${spineItems}
</spine>
</package>
`
  const navItems = chapters
    .map(
      (chapter) =>
        `<li><a href="chapter-${chapter.number}.xhtml">${escapeXml(chapter.heading)}</a></li>`,
    )
    .join('\n')
  const nav = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="id" xml:lang="id">
<head>
<title>Daftar isi — ${escapeXml(title)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
<nav epub:type="toc">
<h1>Daftar isi</h1>
<ol>
${navItems}
</ol>
</nav>
</body>
</html>
`
  const container = `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles>
<rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
</rootfiles>
</container>
`
  return createZip([
    { name: 'mimetype', data: 'application/epub+zip' },
    { name: 'META-INF/container.xml', data: container },
    { name: 'OEBPS/content.opf', data: opf },
    { name: 'OEBPS/nav.xhtml', data: nav },
    { name: 'OEBPS/style.css', data: EPUB_CSS },
    ...chapters.map((chapter) => ({
      name: `OEBPS/chapter-${chapter.number}.xhtml`,
      data: epubChapterXhtml(chapter),
    })),
  ])
}

function docxRuns(text: string): string {
  return text
    .split('\n')
    .map(
      (line, index) =>
        `${index > 0 ? '<w:r><w:br/></w:r>' : ''}<w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r>`,
    )
    .join('')
}

function docxParagraph(text: string, style?: string, pageBreakBefore = false): string {
  const styleXml = style ? `<w:pStyle w:val="${style}"/>` : ''
  const breakXml = pageBreakBefore ? '<w:pageBreakBefore/>' : ''
  const properties = styleXml || breakXml ? `<w:pPr>${styleXml}${breakXml}</w:pPr>` : ''
  return `<w:p>${properties}${docxRuns(text)}</w:p>`
}

const DOCX_STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Crimson Pro" w:hAnsi="Crimson Pro" w:cs="Crimson Pro"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:spacing w:before="2400" w:after="480"/></w:pPr><w:rPr><w:b/><w:sz w:val="56"/><w:szCs w:val="56"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="240"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="160"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>
</w:styles>
`

/** DOCX minimal valid dengan ZIP store-only yang sama seperti EPUB. */
export function buildDocx(project: ProjectData): Uint8Array {
  const title = displayTitle(project)
  const chapters = publishChapters(project)
  const body: string[] = [docxParagraph(title, 'Title')]
  if (project.logline.trim()) {
    body.push(docxParagraph(project.logline.trim()))
  }
  chapters.forEach((chapter, index) => {
    body.push(docxParagraph(chapter.heading, 'Heading1', index > 0))
    for (const section of chapter.sections) {
      if (section.heading) body.push(docxParagraph(section.heading, 'Heading2'))
      for (const paragraph of section.paragraphs) {
        body.push(docxParagraph(paragraph))
      }
    }
  })
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>
${body.join('\n')}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>
</w:body>
</w:document>
`
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>
`
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>
`
  const documentRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>
`
  return createZip([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'word/document.xml', data: document },
    { name: 'word/styles.xml', data: DOCX_STYLES },
    { name: 'word/_rels/document.xml.rels', data: documentRels },
  ])
}

function bibleHtml(project: ProjectData): string {
  const locations = project.lokasi.map((item) => item.trim()).filter(Boolean)
  const characters = project.characters
    .map((character) => {
      const details = [
        character.keinginan.trim() && `Ingin: ${escapeHtml(character.keinginan.trim())}`,
        character.kebutuhan.trim() && `Butuh: ${escapeHtml(character.kebutuhan.trim())}`,
        character.relasi.trim() && `Relasi: ${escapeHtml(character.relasi.trim())}`,
      ]
        .filter(Boolean)
        .join(' · ')
      return `<li><strong>${escapeHtml(character.nama.trim() || '(tanpa nama)')}</strong> — ${escapeHtml(character.peran)}${details ? `<br/>${details}` : ''}</li>`
    })
    .join('\n')
  return `<section class="bible" aria-label="Ringkasan story bible">
<h2>Dunia cerita</h2>
${project.logline.trim() ? `<p><strong>Logline:</strong> ${escapeHtml(project.logline.trim())}</p>` : ''}
${project.tema.trim() ? `<p><strong>Tema:</strong> ${escapeHtml(project.tema.trim())}</p>` : ''}
${project.aturanDunia.trim() ? `<p><strong>Aturan dunia:</strong> ${escapeHtml(project.aturanDunia.trim())}</p>` : ''}
${locations.length ? `<h3>Lokasi penting</h3><ul>${locations.map((location) => `<li>${escapeHtml(location)}</li>`).join('\n')}</ul>` : ''}
${characters ? `<h3>Karakter</h3><ul>${characters}</ul>` : ''}
</section>`
}

/** Satu berkas HTML mandiri yang bisa dibagikan: judul, bible ringkas, bab-bab. */
export function buildReadingHtml(project: ProjectData): string {
  const title = displayTitle(project)
  const chapters = publishChapters(project)
  const chaptersHtml = chapters.length
    ? chapters
        .map((chapter) => {
          const sections = chapter.sections
            .map((section) => {
              const heading = section.heading
                ? `<h3>${escapeHtml(section.heading)}</h3>`
                : ''
              return `${heading}${section.paragraphs.map(htmlParagraph).join('\n')}`
            })
            .join('\n')
          return `<section class="chapter"><h2>${escapeHtml(chapter.heading)}</h2>\n${sections}</section>`
        })
        .join('\n')
    : '<section class="chapter"><p>(Naskah masih kosong.)</p></section>'
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${escapeHtml(title)} — halaman baca PetaNara</title>
<style>
:root { color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; background: #f7f0de; color: #21312b; font-family: Georgia, "Crimson Pro", serif; }
main { max-width: 760px; margin: 0 auto; padding: 40px 20px 72px; }
.title-page { min-height: 72vh; display: grid; place-content: center; text-align: center; border-bottom: 1px solid #e3d7b8; }
.kicker { font-family: system-ui, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #8a5a12; font-size: .78rem; font-weight: 700; }
h1 { font-size: clamp(2.2rem, 8vw, 4rem); line-height: 1.08; margin: .35em 0; }
.logline { font-size: 1.2rem; line-height: 1.6; color: #5c6b62; }
.bible, .chapter { background: #fffdf6; border: 1px solid #e3d7b8; border-radius: 16px; padding: 28px; margin-top: 28px; box-shadow: 0 8px 24px rgba(33,49,43,.08); }
h2 { font-size: 1.7rem; margin-top: 0; }
h3 { margin-bottom: .4em; }
p, li { font-size: 1.08rem; line-height: 1.75; }
p { margin: 0 0 1em; text-align: justify; }
footer { text-align: center; color: #5c6b62; font-family: system-ui, sans-serif; margin-top: 36px; }
</style>
</head>
<body>
<main>
<header class="title-page">
<p class="kicker">Halaman baca PetaNara</p>
<h1>${escapeHtml(title)}</h1>
${project.logline.trim() ? `<p class="logline">${escapeHtml(project.logline.trim())}</p>` : ''}
</header>
${bibleHtml(project)}
${chaptersHtml}
<footer>Dibuat dengan PetaNara — perjalanan menulis novel fiksi.</footer>
</main>
</body>
</html>
`
}
