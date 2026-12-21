/**
 * Penulis ZIP store-only (tanpa kompresi) untuk EPUB dan DOCX.
 * Format EPUB mewajibkan entri mimetype disimpan tanpa kompresi dan
 * tanpa extra field; writer ini tidak pernah menulis extra field,
 * jadi semua entri aman untuk EPUB maupun DOCX.
 */

export interface ZipEntryInput {
  name: string
  data: Uint8Array | string
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

const encoder = new TextEncoder()

function toBytes(data: Uint8Array | string): Uint8Array {
  return typeof data === 'string' ? encoder.encode(data) : data
}

// Tanggal DOS tetap (1980-01-01) agar keluaran deterministik untuk test.
const DOS_TIME = 0
const DOS_DATE = 0x21
const UTF8_FLAG = 0x0800
const VERSION_NEEDED = 20
const VERSION_MADE_BY = 20

interface PreparedEntry {
  nameBytes: Uint8Array
  data: Uint8Array
  crc: number
  localOffset: number
}

function writeU16(view: DataView, offset: number, value: number) {
  view.setUint16(offset, value, true)
}

function writeU32(view: DataView, offset: number, value: number) {
  view.setUint32(offset, value >>> 0, true)
}

/** Susun arsip ZIP store-only dari daftar entri berurutan. */
export function createZip(entries: ZipEntryInput[]): Uint8Array {
  const prepared: PreparedEntry[] = entries.map((entry) => {
    const data = toBytes(entry.data)
    return {
      nameBytes: encoder.encode(entry.name),
      data,
      crc: crc32(data),
      localOffset: 0,
    }
  })

  let localSize = 0
  for (const entry of prepared) {
    entry.localOffset = localSize
    localSize += 30 + entry.nameBytes.length + entry.data.length
  }
  let centralSize = 0
  for (const entry of prepared) {
    centralSize += 46 + entry.nameBytes.length
  }
  const totalSize = localSize + centralSize + 22
  const out = new Uint8Array(totalSize)
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength)

  let offset = 0
  for (const entry of prepared) {
    writeU32(view, offset, 0x04034b50)
    writeU16(view, offset + 4, VERSION_NEEDED)
    writeU16(view, offset + 6, UTF8_FLAG)
    writeU16(view, offset + 8, 0) // metode 0 = stored
    writeU16(view, offset + 10, DOS_TIME)
    writeU16(view, offset + 12, DOS_DATE)
    writeU32(view, offset + 14, entry.crc)
    writeU32(view, offset + 18, entry.data.length)
    writeU32(view, offset + 22, entry.data.length)
    writeU16(view, offset + 26, entry.nameBytes.length)
    writeU16(view, offset + 28, 0) // tanpa extra field
    out.set(entry.nameBytes, offset + 30)
    out.set(entry.data, offset + 30 + entry.nameBytes.length)
    offset += 30 + entry.nameBytes.length + entry.data.length
  }

  const centralStart = offset
  for (const entry of prepared) {
    writeU32(view, offset, 0x02014b50)
    writeU16(view, offset + 4, VERSION_MADE_BY)
    writeU16(view, offset + 6, VERSION_NEEDED)
    writeU16(view, offset + 8, UTF8_FLAG)
    writeU16(view, offset + 10, 0)
    writeU16(view, offset + 12, DOS_TIME)
    writeU16(view, offset + 14, DOS_DATE)
    writeU32(view, offset + 16, entry.crc)
    writeU32(view, offset + 20, entry.data.length)
    writeU32(view, offset + 24, entry.data.length)
    writeU16(view, offset + 28, entry.nameBytes.length)
    writeU16(view, offset + 30, 0) // extra field
    writeU16(view, offset + 32, 0) // komentar
    writeU16(view, offset + 34, 0) // disk awal
    writeU16(view, offset + 36, 0) // atribut internal
    writeU32(view, offset + 38, 0) // atribut eksternal
    writeU32(view, offset + 42, entry.localOffset)
    out.set(entry.nameBytes, offset + 46)
    offset += 46 + entry.nameBytes.length
  }

  writeU32(view, offset, 0x06054b50)
  writeU16(view, offset + 4, 0)
  writeU16(view, offset + 6, 0)
  writeU16(view, offset + 8, prepared.length)
  writeU16(view, offset + 10, prepared.length)
  writeU32(view, offset + 12, centralSize)
  writeU32(view, offset + 16, centralStart)
  writeU16(view, offset + 20, 0) // tanpa komentar arsip

  return out
}
