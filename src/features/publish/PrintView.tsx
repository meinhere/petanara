import { useAppStore } from '../../lib/store'
import { displayTitle } from '../../lib/manuscript'
import { publishChapters } from './exports'
import { ChapterSections } from './ManuscriptView'
import { BackIcon, DownloadIcon } from '../../components/icons'

export default function PrintView() {
  const data = useAppStore((state) => state.data)
  const loaded = useAppStore((state) => state.loaded)
  const closePrint = useAppStore((state) => state.closePrint)
  const recordExport = useAppStore((state) => state.recordExport)
  const project = data.project
  const title = displayTitle(project)
  const chapters = publishChapters(project)

  const handlePrint = () => {
    // Browser tidak memberi tahu apakah PDF benar-benar disimpan;
    // membuka dialog cetak adalah sinyal ekspor terbaik yang tersedia.
    recordExport('pdf')
    window.print()
  }

  if (!loaded) {
    return (
      <div className="print-shell">
        <p className="editor-loading" role="status">
          Menyiapkan tampilan cetak…
        </p>
      </div>
    )
  }

  return (
    <div className="print-shell">
      <header className="print-toolbar">
        <button type="button" className="btn btn-ghost" onClick={closePrint}>
          <BackIcon /> Kembali ke peta
        </button>
        <p className="print-toolbar-note">
          Pilih “Simpan sebagai PDF” pada dialog cetak untuk mengunduh naskahmu.
        </p>
        <button type="button" className="btn btn-primary" onClick={handlePrint}>
          <DownloadIcon /> Cetak / simpan PDF
        </button>
      </header>

      <main className="print-document" aria-label={`Tampilan cetak ${title}`}>
        <section className="print-title-page">
          <p className="reading-kicker">Naskah PetaNara</p>
          <h1>{title}</h1>
          {project.logline.trim() && <p className="reading-logline">{project.logline.trim()}</p>}
          {project.tema.trim() && <p className="print-theme">Tema: {project.tema.trim()}</p>}
        </section>
        {chapters.length > 0 ? (
          chapters.map((chapter) => (
            <section key={chapter.number} className="print-chapter">
              <h2>{chapter.heading}</h2>
              <ChapterSections chapter={chapter} sceneHeadingTag="h3" />
            </section>
          ))
        ) : (
          <section className="print-chapter">
            <h2>Naskah masih kosong</h2>
            <p>(Belum ditulis.)</p>
          </section>
        )}
      </main>
    </div>
  )
}
