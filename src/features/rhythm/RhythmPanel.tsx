import { useEffect, useState } from 'react'
import { useAppStore } from '../../lib/store'
import {
  currentStreak,
  dailyWords,
  jakartaDateKey,
  last30Days,
  monthWords,
  MONTHLY_WORD_GOAL,
  type RhythmDay,
} from '../../lib/rhythm'
import { FlameIcon } from '../../components/icons'

function formatWords(value: number): string {
  return value.toLocaleString('id-ID')
}

function formatDayLabel(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year!, month! - 1, day!)))
}

/** Kunci tanggal hari ini (Asia/Jakarta) yang ikut berganti saat tengah malam. */
function useTodayKey(): string {
  const [todayKey, setTodayKey] = useState(() => jakartaDateKey(new Date()))
  useEffect(() => {
    const timer = setInterval(() => setTodayKey(jakartaDateKey(new Date())), 60_000)
    return () => clearInterval(timer)
  }, [])
  return todayKey
}

function useRhythm() {
  const snapshots = useAppStore((state) => state.snapshots)
  const dailyTarget = useAppStore((state) => state.dailyTarget)
  const todayKey = useTodayKey()
  const todayWords = dailyWords(snapshots, todayKey)
  return {
    snapshots,
    dailyTarget,
    todayKey,
    todayWords,
    streak: currentStreak(snapshots, dailyTarget, todayKey),
    monthTotal: monthWords(snapshots, todayKey),
    days: last30Days(snapshots, dailyTarget, todayKey),
  }
}

function RhythmCalendar({ days }: { days: RhythmDay[] }) {
  return (
    <>
      <div className="rhythm-calendar" role="list" aria-label="Kalender 30 hari terakhir">
        {days.map((day) => (
          <span
            key={day.dateKey}
            role="listitem"
            className={`rhythm-day${day.met ? ' rhythm-day-met' : day.words > 0 ? ' rhythm-day-partial' : ''}${day.isToday ? ' rhythm-day-today' : ''}`}
            aria-label={`${formatDayLabel(day.dateKey)}: ${formatWords(day.words)} kata${day.met ? ', target tercapai' : ''}${day.isToday ? ' (hari ini)' : ''}`}
            title={`${formatDayLabel(day.dateKey)} — ${formatWords(day.words)} kata`}
          >
            {Number(day.dateKey.slice(8, 10))}
          </span>
        ))}
      </div>
      <p className="rhythm-legend">
        Kotak hijau = target tercapai · kotak emas muda = sudah menulis · lingkaran emas = hari
        ini
      </p>
    </>
  )
}

function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const percent = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div
      className="word-progress-bar"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
      aria-label={label}
    >
      <span style={{ width: `${percent}%` }} />
    </div>
  )
}

/** Panel ritme penuh untuk tahap 6 Perpustakaan Draft. */
export function RhythmPanel() {
  const setDailyTarget = useAppStore((state) => state.setDailyTarget)
  const { dailyTarget, todayWords, streak, monthTotal, days } = useRhythm()
  const todayPercent =
    dailyTarget > 0 ? Math.min(100, Math.round((todayWords / dailyTarget) * 100)) : 0
  const monthPercent = Math.min(100, Math.round((monthTotal / MONTHLY_WORD_GOAL) * 100))

  return (
    <section className="rhythm-panel" aria-label="Ritme menulis harian">
      <div className="rhythm-head">
        <h4 className="scene-chapter-title">Ritme menulis harian</h4>
        <span className="rhythm-streak" role="status">
          <FlameIcon /> Streak {streak} hari
        </span>
      </div>

      <div className="word-progress" role="status" aria-label="Kemajuan kata hari ini">
        <p>
          Hari ini: <strong>{formatWords(todayWords)}</strong> dari {formatWords(dailyTarget)}{' '}
          kata ({todayPercent}%)
        </p>
        <ProgressBar value={todayWords} max={dailyTarget} label="Kemajuan kata hari ini" />
        <p className="field-hint">
          {todayWords >= dailyTarget
            ? 'Target hari ini tercapai — streak aman, lanjutkan besok.'
            : `Kurang ${formatWords(dailyTarget - todayWords)} kata lagi untuk menjaga streak.`}
        </p>
      </div>

      <div className="word-progress" role="status" aria-label="Kemajuan kata bulan ini">
        <p>
          Bulan ini: <strong>{formatWords(monthTotal)}</strong> dari{' '}
          {formatWords(MONTHLY_WORD_GOAL)} kata ({monthPercent}%)
        </p>
        <ProgressBar value={monthTotal} max={MONTHLY_WORD_GOAL} label="Kemajuan kata bulan ini" />
        <p className="field-hint">
          Ritme menuju kontrak: ±1.000 kata/hari, 27 hari update/bulan.
        </p>
      </div>

      <div className="field">
        <label htmlFor="target-harian">
          Target kata harian{' '}
          <span className="field-hint">bawaan 1.000; sesuaikan dengan ritmemu</span>
        </label>
        <input
          id="target-harian"
          className="input"
          type="number"
          min={1}
          step={50}
          value={dailyTarget}
          onChange={(event) => setDailyTarget(Number(event.target.value))}
        />
      </div>

      <RhythmCalendar days={days} />
    </section>
  )
}

/** Strip ritme ringkas di editor naskah; kalender bisa dibuka bila perlu. */
export function RhythmStrip() {
  const { dailyTarget, todayWords, streak, monthTotal, days } = useRhythm()
  return (
    <section className="rhythm-strip" aria-label="Ritme menulis hari ini">
      <span className="rhythm-streak" role="status">
        <FlameIcon /> Streak {streak} hari
      </span>
      <span className="rhythm-strip-today" role="status">
        Hari ini <strong>{formatWords(todayWords)}</strong> / {formatWords(dailyTarget)} kata
      </span>
      <span className="rhythm-strip-bar">
        <ProgressBar value={todayWords} max={dailyTarget} label="Kemajuan kata hari ini" />
      </span>
      <span className="rhythm-strip-month" role="status">
        Bulan ini {formatWords(monthTotal)} / {formatWords(MONTHLY_WORD_GOAL)} kata
      </span>
      <details className="rhythm-strip-details">
        <summary>Kalender 30 hari</summary>
        <RhythmCalendar days={days} />
      </details>
    </section>
  )
}
