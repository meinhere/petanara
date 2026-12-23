import {
  parseNaraReport,
  toNaraReport,
  type NaraRequestPayload,
} from './nara'
import type { NaraReport } from './types'
import { invokeNaraFunction, readSupabaseEnv } from './sync/supabaseClient'

/**
 * Klien Nara in-app: satu-satunya jalur dari UI ke Edge Function.
 * Konteks hanya dikirim saat pengguna menekan aksi — tidak ada
 * pengiriman otomatis. Semua kegagalan diterjemahkan menjadi pesan
 * jujur + penanda fallback salin-prompt.
 */

export type NaraErrorCode =
  | 'belum-dikonfigurasi'
  | 'belum-login'
  | 'kuota-habis'
  | 'penyedia-gagal'
  | 'jawaban-tidak-valid'
  | 'jaringan'

export class NaraClientError extends Error {
  code: NaraErrorCode
  kreditTersisa?: number
  /** Ringkasan diagnostik aman dari Edge Function (tanpa kunci/naskah). */
  diagnostik?: string
  constructor(
    code: NaraErrorCode,
    message: string,
    kreditTersisa?: number,
    diagnostik?: string,
  ) {
    super(message)
    this.code = code
    this.kreditTersisa = kreditTersisa
    this.diagnostik = diagnostik
  }
}

export interface NaraCallResult {
  report: NaraReport
  kreditTersisa: number | null
  penyedia: string | null
}

type Transport = (payload: NaraRequestPayload) => Promise<{ data: unknown; error: unknown }>

let transportOverride: Transport | null = null

/** Hanya untuk test: ganti transport Edge Function dengan mock. */
export function setNaraTransportForTests(transport: Transport | null) {
  transportOverride = transport
}

export function naraConfigured(): boolean {
  return transportOverride !== null || readSupabaseEnv() !== null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function sanitizeDiagnostic(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, '[url]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [disembunyikan]')
    .replace(/[A-Za-z0-9_-]{32,}/g, '[disembunyikan]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400)
}

function errorNameMessage(error: unknown): { name: string; message: string } {
  if (error instanceof Error) {
    return { name: error.name || 'Error', message: error.message || '' }
  }
  if (isRecord(error)) {
    return {
      name: typeof error.name === 'string' && error.name ? error.name : 'Error',
      message: typeof error.message === 'string' ? error.message : '',
    }
  }
  return { name: 'Error', message: typeof error === 'string' ? error : '' }
}

interface InvokeErrorInfo {
  body: Record<string, unknown> | null
  /** Diagnostik klien aman: selalu ada, tanpa kunci/naskah. */
  diagnostik: string
}

/**
 * Audit @supabase/supabase-js 2.121 functions.invoke:
 * - FunctionsHttpError / FunctionsRelayError: error.context adalah
 *   Response non-2xx; badan JSON kita ada di sana.
 * - FunctionsFetchError: error.context adalah error fetch asal
 *   (TypeError jaringan/CORS), BUKAN Response — jalur inilah yang
 *   sebelumnya menghasilkan pesan fallback tanpa diagnostik dan log
 *   Edge Function kosong (permintaan tidak pernah sampai).
 * Karena itu badan dibaca via clone().text() lalu di-parse, status
 * diambil dari context, dan diagnostik klien selalu dibuat.
 */
async function invokeErrorInfo(error: unknown): Promise<InvokeErrorInfo> {
  const { name, message } = errorNameMessage(error)
  const context = isRecord(error) ? (error as { context?: unknown }).context : undefined
  const parts = [name]
  let body: Record<string, unknown> | null = null

  const isResponseLike =
    isRecord(context) &&
    typeof (context as { text?: unknown }).text === 'function' &&
    typeof (context as { status?: unknown }).status === 'number'
  if (isResponseLike) {
    const res = context as unknown as Response
    parts.push(`HTTP ${res.status}`)
    try {
      const text = await (typeof res.clone === 'function' ? res.clone() : res).text()
      if (text.trim()) {
        try {
          const parsed: unknown = JSON.parse(text)
          if (isRecord(parsed)) body = parsed
          else parts.push('badan respons JSON bukan objek')
        } catch {
          parts.push('badan respons bukan JSON')
        }
      } else {
        parts.push('badan respons kosong')
      }
    } catch {
      parts.push('badan respons tidak bisa dibaca')
    }
  } else if (context instanceof Error) {
    parts.push(`penyebab ${context.name}: ${sanitizeDiagnostic(context.message)}`)
  } else if (context !== undefined) {
    parts.push('tanpa konteks respons')
  }
  if (message) parts.push(sanitizeDiagnostic(message))
  return { body, diagnostik: sanitizeDiagnostic(parts.join(' · ')) }
}

export async function callNara(payload: NaraRequestPayload): Promise<NaraCallResult> {
  if (!naraConfigured()) {
    throw new NaraClientError(
      'belum-dikonfigurasi',
      'Nara in-app belum dikonfigurasi di situs ini. Gunakan salin-prompt di bawah.',
      undefined,
      'Klien: env Supabase tidak terisi di bundle situs',
    )
  }
  const transport: Transport = transportOverride ?? ((body) => invokeNaraFunction(body))
  let data: unknown
  let error: unknown
  try {
    ;({ data, error } = await transport(payload))
  } catch (err) {
    const { name, message } = errorNameMessage(err)
    throw new NaraClientError(
      'jaringan',
      'Tidak bisa menghubungi Nara. Periksa koneksimu, atau gunakan salin-prompt.',
      undefined,
      sanitizeDiagnostic(`Transport melempar ${name}: ${message}`),
    )
  }

  if (error) {
    const { body, diagnostik: diagnostikKlien } = await invokeErrorInfo(error)
    const code = typeof body?.code === 'string' ? body.code : ''
    const pesan = typeof body?.pesan === 'string' ? body.pesan : ''
    const kredit =
      typeof body?.kredit_tersisa === 'number' ? body.kredit_tersisa : undefined
    const diagnostik =
      typeof body?.diagnostik === 'string' && body.diagnostik.trim()
        ? sanitizeDiagnostic(body.diagnostik)
        : diagnostikKlien
    if (code === 'kuota-habis') {
      throw new NaraClientError(
        'kuota-habis',
        pesan || 'Jatah kredit Nara hari ini habis. Kembali besok, atau gunakan salin-prompt.',
        kredit,
        diagnostik,
      )
    }
    if (code === 'belum-login' || code === 'tidak-terautentikasi') {
      throw new NaraClientError(
        'belum-login',
        'Masuk dulu dengan akun PetaNara untuk memakai Nara in-app.',
        undefined,
        diagnostik,
      )
    }
    if (code === 'belum-dikonfigurasi') {
      throw new NaraClientError(
        'belum-dikonfigurasi',
        pesan ||
          'Nara in-app belum selesai dipasang (kunci penyedia belum diisi). Gunakan salin-prompt.',
        undefined,
        diagnostik,
      )
    }
    throw new NaraClientError(
      'penyedia-gagal',
      pesan || 'Penyedia AI sedang tidak bisa menjawab. Coba lagi sebentar, atau gunakan salin-prompt.',
      kredit,
      diagnostik,
    )
  }

  if (!isRecord(data)) {
    throw new NaraClientError(
      'jawaban-tidak-valid',
      'Jawaban Nara tidak bisa dibaca. Coba lagi.',
      undefined,
      `Klien: data sukses bukan objek (${Array.isArray(data) ? 'array' : typeof data})`,
    )
  }
  const parsed = parseNaraReport(data.laporan)
  if (!parsed) {
    throw new NaraClientError(
      'jawaban-tidak-valid',
      'Jawaban Nara tidak berbentuk laporan yang valid. Coba lagi, atau gunakan salin-prompt.',
      undefined,
      'Klien: field laporan tidak berbentuk laporan valid',
    )
  }
  const penyedia = typeof data.penyedia === 'string' ? data.penyedia : null
  return {
    report: toNaraReport(parsed, payload.aksi, payload.konteksLabel, penyedia ?? undefined),
    kreditTersisa: typeof data.kredit_tersisa === 'number' ? data.kredit_tersisa : null,
    penyedia,
  }
}
