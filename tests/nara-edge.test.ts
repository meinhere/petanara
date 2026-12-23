import { describe, expect, it } from 'vitest'
import {
  cloudflareCandidate,
  cloudflareRequestBody,
  groqCandidate,
  normalizeProviderReport,
  parseProviderCandidate,
  edgeErrorResponse,
  handleNaraRequestSafe,
  providerHttpDiagnostic,
} from '../supabase/functions/nara/index'

describe('badan permintaan Cloudflare', () => {
  it('Gemma 4: thinking dimatikan, tanpa response_format', () => {
    const body = cloudflareRequestBody('@cf/google/gemma-4-26b-a4b-it', 'sistem', 'pengguna')
    expect(body.chat_template_kwargs).toEqual({ enable_thinking: false })
    expect(body.response_format).toBeUndefined()
    expect(body.max_tokens).toBe(1500)
  })

  it('SEA-LION: tanpa chat_template_kwargs dan response_format', () => {
    const body = cloudflareRequestBody(
      '@cf/aisingapore/gemma-sea-lion-v4-27b-it',
      'sistem',
      'pengguna',
    )
    expect(body.chat_template_kwargs).toBeUndefined()
    expect(body.response_format).toBeUndefined()
  })
})

describe('kandidat respons penyedia', () => {
  it('result.response objek JSON langsung diterima', () => {
    const candidate = cloudflareCandidate({
      result: { response: { ringkasan: 'Kuat.' } },
    })
    const parsed = parseProviderCandidate(candidate)
    expect('report' in parsed && parsed.report.ringkasan).toBe('Kuat.')
    // Array yang hilang dinormalisasi menjadi kosong.
    expect('report' in parsed && parsed.report.temuan).toEqual([])
    expect('report' in parsed && parsed.report.usulan_fakta).toEqual([])
  })

  it('result.choices content teks JSON diterima', () => {
    const candidate = cloudflareCandidate({
      result: {
        choices: [{ message: { content: '{"ringkasan":"Dari choices.","temuan":[]}' } }],
      },
    })
    const parsed = parseProviderCandidate(candidate)
    expect('report' in parsed && parsed.report.ringkasan).toBe('Dari choices.')
  })

  it('hanya reasoning berarti respons-kosong, bukan jawaban', () => {
    const candidate = cloudflareCandidate({
      result: { choices: [{ message: { content: '', reasoning_content: 'berpikir…' } }] },
    })
    expect(candidate).toEqual({
      jenis: 'kosong',
      alasan: 'respons-kosong (hanya reasoning, tanpa jawaban)',
    })
  })

  it('teks bukan JSON dan laporan tanpa ringkasan dibedakan alasannya', () => {
    expect(parseProviderCandidate({ jenis: 'teks', nilai: 'maaf, tidak bisa' })).toEqual({
      alasan: 'jawaban bukan JSON',
    })
    expect(
      parseProviderCandidate({ jenis: 'objek', nilai: { temuan: [] } }),
    ).toEqual({ alasan: 'laporan-tidak-valid (ringkasan kosong)' })
    expect(normalizeProviderReport({ ringkasan: '  ' })).toBeNull()
  })

  it('Groq choices content diterima, tanpa choices kosong jujur', () => {
    const parsed = parseProviderCandidate(
      groqCandidate({ choices: [{ message: { content: '{"ringkasan":"Groq."}' } }] }),
    )
    expect('report' in parsed && parsed.report.ringkasan).toBe('Groq.')
    expect(groqCandidate({})).toEqual({ jenis: 'kosong', alasan: 'respons-kosong' })
  })
})

describe('diagnostik HTTP penyedia', () => {
  it('Cloudflare: status + kode error, tanpa isi lain', () => {
    const diagnostik = providerHttpDiagnostic(
      'Cloudflare',
      '@cf/google/gemma-4-26b-a4b-it',
      401,
      { errors: [{ code: 10000, message: 'Authentication error' }], success: false },
    )
    expect(diagnostik).toContain('Cloudflare HTTP 401')
    expect(diagnostik).toContain('kode 10000')
    expect(diagnostik).toContain('@cf/google/gemma-4-26b-a4b-it')
  })

  it('Groq: kode string dari error.code', () => {
    const diagnostik = providerHttpDiagnostic('Groq', 'openai/gpt-oss-120b', 429, {
      error: { code: 'rate_limit_exceeded', message: 'Rate limit reached' },
    })
    expect(diagnostik).toContain('Groq HTTP 429')
    expect(diagnostik).toContain('kode rate_limit_exceeded')
  })
})

describe('handler terluar Edge Function', () => {
  it('preflight OPTIONS dijawab 200 dengan header CORS lengkap', async () => {
    const res = await handleNaraRequestSafe(
      new Request('https://contoh.supabase.co/functions/v1/nara', { method: 'OPTIONS' }),
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('authorization')
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('x-client-info')
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('POST')
  })

  it('error tak terduga menjadi JSON penyedia-gagal berdiagnostik, bukan 500 kosong', async () => {
    const res = edgeErrorResponse(new Error('boom https://rahasia.contoh/token123'))
    expect(res.status).toBe(500)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
    const body = (await res.json()) as { code: string; diagnostik: string }
    expect(body.code).toBe('penyedia-gagal')
    expect(body.diagnostik).toContain('Edge Function error')
    expect(body.diagnostik).not.toContain('rahasia.contoh')
  })
})
