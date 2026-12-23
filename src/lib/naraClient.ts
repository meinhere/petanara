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

async function errorBody(error: unknown): Promise<Record<string, unknown> | null> {
  if (!isRecord(error)) return null
  const context = (error as { context?: unknown }).context
  if (context && typeof (context as Response).json === 'function') {
    try {
      const body = await (context as Response).clone().json()
      return isRecord(body) ? body : null
    } catch {
      return null
    }
  }
  return null
}

export async function callNara(payload: NaraRequestPayload): Promise<NaraCallResult> {
  if (!naraConfigured()) {
    throw new NaraClientError(
      'belum-dikonfigurasi',
      'Nara in-app belum dikonfigurasi di situs ini. Gunakan salin-prompt di bawah.',
    )
  }
  const transport: Transport = transportOverride ?? ((body) => invokeNaraFunction(body))
  let data: unknown
  let error: unknown
  try {
    ;({ data, error } = await transport(payload))
  } catch {
    throw new NaraClientError(
      'jaringan',
      'Tidak bisa menghubungi Nara. Periksa koneksimu, atau gunakan salin-prompt.',
    )
  }

  if (error) {
    const body = await errorBody(error)
    const code = typeof body?.code === 'string' ? body.code : ''
    const pesan = typeof body?.pesan === 'string' ? body.pesan : ''
    const kredit =
      typeof body?.kredit_tersisa === 'number' ? body.kredit_tersisa : undefined
    const diagnostik =
      typeof body?.diagnostik === 'string' && body.diagnostik.trim()
        ? body.diagnostik.trim().slice(0, 400)
        : undefined
    if (code === 'kuota-habis') {
      throw new NaraClientError(
        'kuota-habis',
        pesan || 'Jatah kredit Nara hari ini habis. Kembali besok, atau gunakan salin-prompt.',
        kredit,
      )
    }
    if (code === 'belum-login' || code === 'tidak-terautentikasi') {
      throw new NaraClientError(
        'belum-login',
        'Masuk dulu dengan akun PetaNara untuk memakai Nara in-app.',
      )
    }
    if (code === 'belum-dikonfigurasi') {
      throw new NaraClientError(
        'belum-dikonfigurasi',
        pesan ||
          'Nara in-app belum selesai dipasang (kunci penyedia belum diisi). Gunakan salin-prompt.',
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
    throw new NaraClientError('jawaban-tidak-valid', 'Jawaban Nara tidak bisa dibaca. Coba lagi.')
  }
  const parsed = parseNaraReport(data.laporan)
  if (!parsed) {
    throw new NaraClientError(
      'jawaban-tidak-valid',
      'Jawaban Nara tidak berbentuk laporan yang valid. Coba lagi, atau gunakan salin-prompt.',
    )
  }
  const penyedia = typeof data.penyedia === 'string' ? data.penyedia : null
  return {
    report: toNaraReport(parsed, payload.aksi, payload.konteksLabel, penyedia ?? undefined),
    kreditTersisa: typeof data.kredit_tersisa === 'number' ? data.kredit_tersisa : null,
    penyedia,
  }
}
