import { Fragment } from 'react'
import type { ProjectData } from '../../lib/types'
import type { PublishChapter } from './exports'

export function ParagraphText({ text }: { text: string }) {
  const lines = text.split('\n')
  return (
    <p>
      {lines.map((line, index) => (
        <Fragment key={index}>
          {index > 0 && <br />}
          {line}
        </Fragment>
      ))}
    </p>
  )
}

export function BibleSummary({ project }: { project: ProjectData }) {
  const locations = project.lokasi.map((item) => item.trim()).filter(Boolean)
  return (
    <section className="reading-bible" aria-label="Ringkasan story bible">
      <h2>Dunia cerita</h2>
      {project.logline.trim() && (
        <p>
          <strong>Logline:</strong> {project.logline.trim()}
        </p>
      )}
      {project.tema.trim() && (
        <p>
          <strong>Tema:</strong> {project.tema.trim()}
        </p>
      )}
      {project.aturanDunia.trim() && (
        <p>
          <strong>Aturan dunia:</strong> {project.aturanDunia.trim()}
        </p>
      )}
      {locations.length > 0 && (
        <>
          <h3>Lokasi penting</h3>
          <ul>
            {locations.map((location) => (
              <li key={location}>{location}</li>
            ))}
          </ul>
        </>
      )}
      {project.characters.length > 0 && (
        <>
          <h3>Karakter</h3>
          <ul>
            {project.characters.map((character) => {
              const details = [
                character.keinginan.trim() && `Ingin: ${character.keinginan.trim()}`,
                character.kebutuhan.trim() && `Butuh: ${character.kebutuhan.trim()}`,
                character.relasi.trim() && `Relasi: ${character.relasi.trim()}`,
              ]
                .filter(Boolean)
                .join(' · ')
              return (
                <li key={character.id}>
                  <strong>{character.nama.trim() || '(tanpa nama)'}</strong> — {character.peran}
                  {details && (
                    <>
                      <br />
                      {details}
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}

export function ChapterSections({
  chapter,
  sceneHeadingTag = 'h3',
}: {
  chapter: PublishChapter
  sceneHeadingTag?: 'h2' | 'h3'
}) {
  const SceneHeading = sceneHeadingTag
  return (
    <>
      {chapter.sections.map((section, sectionIndex) => (
        <Fragment key={sectionIndex}>
          {section.heading && <SceneHeading>{section.heading}</SceneHeading>}
          {section.paragraphs.map((paragraph, paragraphIndex) => (
            <ParagraphText key={paragraphIndex} text={paragraph} />
          ))}
        </Fragment>
      ))}
    </>
  )
}
