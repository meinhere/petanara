import { useEffect, useState } from 'react'
import { useAppStore } from '../lib/store'
import { totalWordCount } from '../lib/manuscript'
import { daysSinceExport, shouldRemindBackup } from '../lib/backupReminder'
import { CloseIcon, DownloadIcon, EyeOffIcon, ShieldIcon } from './icons'

/**
 * Banner pengingat ekspor JSON: muncul bila naskah >1.000 kata belum pernah
 * diekspor sebagai JSON, atau ekspor terakhir lebih dari 7 hari lalu.
 * Tombol ekspor menjalankan ekspor JSON proyek yang sudah ada (dari App);
 * "Tunda 1 hari" menunda pengingat 24 jam. Di sudut kanan atas banner
 * ada dua tombol ikon sejajar: mata dicoret ("Jangan tampilkan lagi
 * hari ini", menyembunyikan sampai akhir hari kalender Asia/Jakarta)
 * dan tutup (menyembunyikan banner untuk sesi ini saja).
 */
export default function BackupBanner({ onExport }: { onExport: () => void }) {
  const loaded = useAppStore((state) => state.loaded)
  const lastJsonExportAt = useAppStore((state) => state.lastJsonExportAt)
  const exportSnoozeUntil = useAppStore((state) => state.exportSnoozeUntil)
  const snoozeExportReminder = useAppStore((state) => state.snoozeExportReminder)
  const exportHiddenOnDate = useAppStore((state) => state.exportHiddenOnDate)
  const hideExportReminderToday = useAppStore((state) => state.hideExportReminderToday)
  const totalWords = useAppStore((state) => totalWordCount(state.data.project))
  const [dismissed, setDismissed] = useState(false)
  const [, setMinuteTick] = useState(0)

  // Periksa ulang jatuh tempo tiap menit agar tunda yang lewat dan batas
  // 7 hari tetap terasa walau aplikasi dibiarkan terbuka lama.
  useEffect(() => {
    const timer = setInterval(() => setMinuteTick((tick) => tick + 1), 60_000)
    return () => clearInterval(timer)
  }, [])

  const now = new Date()
  const due = shouldRemindBackup({
    lastExportAt: lastJsonExportAt,
    snoozeUntil: exportSnoozeUntil,
    hiddenOnDate: exportHiddenOnDate,
    totalWords,
    now,
  })
  if (!loaded || dismissed || !due) return null

  const days = daysSinceExport(lastJsonExportAt, now)
  const message =
    days === null
      ? `Naskahmu sudah ${totalWords.toLocaleString('id-ID')} kata dan belum pernah diekspor sebagai JSON. Ekspor sekarang agar pekerjaanmu punya cadangan di luar peramban ini.`
      : `Ekspor JSON terakhirmu ${days} hari lalu. Ekspor lagi agar cadangan naskahmu tetap mutakhir.`

  return (
    <section className="backup-banner" role="status" aria-label="Pengingat cadangan JSON">
      <ShieldIcon />
      <p className="backup-banner-text">{message}</p>
      <div className="backup-banner-actions">
        <button type="button" className="btn btn-primary btn-small" onClick={onExport}>
          <DownloadIcon /> Ekspor JSON sekarang
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={snoozeExportReminder}>
          Tunda 1 hari
        </button>
      </div>
      <div className="backup-banner-corner">
        <button
          type="button"
          className="icon-btn backup-banner-hide"
          aria-label="Jangan tampilkan lagi hari ini"
          title="Jangan tampilkan lagi hari ini"
          onClick={hideExportReminderToday}
        >
          <EyeOffIcon />
        </button>
        <button
          type="button"
          className="icon-btn backup-banner-close"
          aria-label="Tutup pengingat cadangan"
          title="Tutup pengingat cadangan"
          onClick={() => setDismissed(true)}
        >
          <CloseIcon />
        </button>
      </div>
    </section>
  )
}
