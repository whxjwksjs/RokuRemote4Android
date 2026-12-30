/**
 * Zero-dependency standards-compliant PKZIP archive builder (STORE method).
 * Produces valid .zip files directly openable by macOS Archive Utility, Windows Explorer, unzip, and Android Studio.
 */

export interface ZipInputFile {
  path: string;
  content: string;
}

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeUint16LE(view: DataView, offset: number, value: number): void {
  view.setUint16(offset, value & 0xffff, true);
}

function writeUint32LE(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, value >>> 0, true);
}

function dosDateTime(date: Date): { time: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const time =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((Math.floor(date.getSeconds() / 2)) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { time, dosDate };
}

export function buildZipArchive(
  files: ZipInputFile[],
  timestamp: Date = new Date('2026-12-29T18:00:00Z')
): Uint8Array {
  const encoder = new TextEncoder();
  const { time, dosDate } = dosDateTime(timestamp);

  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const cleanPath = file.path.replace(/^\/+/, '');
    const nameBytes = encoder.encode(cleanPath);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lh = new DataView(localHeader.buffer);
    writeUint32LE(lh, 0, 0x04034b50); // signature
    writeUint16LE(lh, 4, 20); // version needed
    writeUint16LE(lh, 6, 0x0800); // UTF-8 flag
    writeUint16LE(lh, 8, 0); // method: STORE
    writeUint16LE(lh, 10, time);
    writeUint16LE(lh, 12, dosDate);
    writeUint32LE(lh, 14, crc);
    writeUint32LE(lh, 18, size); // compressed size
    writeUint32LE(lh, 22, size); // uncompressed size
    writeUint16LE(lh, 26, nameBytes.length);
    writeUint16LE(lh, 28, 0); // extra field length
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const ch = new DataView(centralHeader.buffer);
    writeUint32LE(ch, 0, 0x02014b50); // signature
    writeUint16LE(ch, 4, 20); // version made by
    writeUint16LE(ch, 6, 20); // version needed
    writeUint16LE(ch, 8, 0x0800); // UTF-8 flag
    writeUint16LE(ch, 10, 0); // method: STORE
    writeUint16LE(ch, 12, time);
    writeUint16LE(ch, 14, dosDate);
    writeUint32LE(ch, 16, crc);
    writeUint32LE(ch, 20, size);
    writeUint32LE(ch, 24, size);
    writeUint16LE(ch, 28, nameBytes.length);
    writeUint16LE(ch, 30, 0); // extra
    writeUint16LE(ch, 32, 0); // comment
    writeUint16LE(ch, 34, 0); // disk number
    writeUint16LE(ch, 36, 0); // internal attrs
    writeUint32LE(ch, 38, 0); // external attrs
    writeUint32LE(ch, 42, offset); // local header offset
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralDirSize = centralChunks.reduce((sum, c) => sum + c.length, 0);

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  writeUint32LE(ev, 0, 0x06054b50);
  writeUint16LE(ev, 4, 0);
  writeUint16LE(ev, 6, 0);
  writeUint16LE(ev, 8, files.length);
  writeUint16LE(ev, 10, files.length);
  writeUint32LE(ev, 12, centralDirSize);
  writeUint32LE(ev, 16, offset);
  writeUint16LE(ev, 20, 0);

  const totalLength = offset + centralDirSize + eocd.length;
  const output = new Uint8Array(totalLength);
  let cursor = 0;
  for (const chunk of [...localChunks, ...centralChunks, eocd]) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  return output;
}

export function downloadZipBytes(bytes: Uint8Array, filename: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
