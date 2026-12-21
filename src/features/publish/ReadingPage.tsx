import { useAppStore } from '../../lib/store'
import { displayTitle, exportFilename } from '../../lib/manuscript'
import { buildReadingHtml, publishChapters } from './exports'
import { downloadText } from './download'
import { BibleSummary, ChapterSections } from './ManuscriptView'
import { BackIcon, DownloadIcon } from '../../components/icons'

export default function ReadingPage() {
  const data = useAppStore((state) => state.data)
  const loaded = useAppStore((state) => state.loaded)
  const closeReader = useAppStore((state) => state.closeReader)
  const openPrint = useAppStore((state) => state.openPrint)
  const openEditor = useAppStore((state) => state.openEditor)
  const recordExport = useAppStore((state) => state.recordExport)
  const project = data.project
  const title = displayTitle(project)
  const chapters = publishChapters(project)

  const handleDownloadHtml = () => {
    downloadText(exportFilename(project, 'html'), buildReadingHtml(project), 'text/html')
    recordExport('html')
  }

  if (!loaded) {
    return (
      <div className="reading-shell">
        <p className="editor-loading" role="status">
          Memuat halaman baca…
        </p>
      </div>
    )
  }

  return (
    <div className="reading-shell">
      <header className="reading-header">
        <button type="button" className="btn btn-ghost" onClick={closeReader}>
          <BackIcon /> Kembali ke peta
        </button>
        <div className="reading-heading">
          <h1 className="editor-title">Halaman baca</h1>
          <p className="editor-total">{title}</p>
        </div>
        <div className="editor-header-actions">
          <button type="button" className="btn btn-secondary" onClick={handleDownloadHtml}>
            <DownloadIcon /> Unduh HTML
          </button>
          <button type="button" className="btn btn-secondary" onClick={openPrint}>
            <DownloadIcon /> Ekspor PDF
          </button>
        </div>
      </header>

      <main className="reading-main">
        <p className="reading-note" role="note">
          Tautan #baca ini hanya bekerja di perangkat ini karena naskahmu tersimpan
          lokal. Untuk membagikan ke pembaca, unduh berkas HTML-nya — berkas itu
          bisa dibuka di mana saja.
        </p>
        <article className="reading-article" aria-label={`Halaman baca ${title}`}>
          <header className="reading-title-page">
            <p className="reading-kicker">Halaman baca PetaNara</p>
            <h2>{title}</h2>
            {project.logline.trim() && <p className="reading-logline">{project.logline.trim()}</p>}
          </header>
          <BibleSummary project={project} />
          {chapters.length > 0 ? (
            chapters.map((chapter) => (
              <section key={chapter.number} className="reading-chapter">
                <h2>{chapter.heading}</h2>
                <ChapterSections chapter={chapter} />
              </section>
            ))
          ) : (
            <section className="reading-chapter">
              <h2>Naskah masih kosong</h2>
              <p>Buat outline dan tulis bab pertamamu, lalu halaman ini akan terisi.</p>
              <button type="button" className="btn btn-primary" onClick={() => openEditor()}>
                Buka editor naskah
              </button>
            </section>
          )}
        </article>
      </main>
    </div>
  )
}
