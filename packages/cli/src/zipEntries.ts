import { readFileSync } from 'node:fs';

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_DIR_SIGNATURE = 0x02014b50;
const EOCD_MIN_SIZE = 22;
const MAX_COMMENT_SEARCH = 65_557; // EOCD_MIN_SIZE + max 16-bit comment length (65535)

/**
 * The entry names in a `.zip` or `.apk`, read from its central directory without unzipping
 * anything. Null for what this can't read (not a zip, or ZIP64), which `doctor` reports as unknown.
 */
export function listZipEntryNames(zipPath: string): string[] | null {
  let buf: Buffer;
  try {
    buf = readFileSync(zipPath);
  } catch {
    return null;
  }

  const searchStart = Math.max(0, buf.length - MAX_COMMENT_SEARCH);
  let eocdOffset = -1;
  for (let i = buf.length - EOCD_MIN_SIZE; i >= searchStart; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIGNATURE) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return null;

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const centralDirSize = buf.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buf.readUInt32LE(eocdOffset + 16);

  if (centralDirOffset === 0xffffffff || centralDirSize === 0xffffffff) {
    return null; // ZIP64 — not handled.
  }

  const names: string[] = [];
  let pos = centralDirOffset;
  const end = Math.min(buf.length, centralDirOffset + centralDirSize);
  for (let i = 0; i < totalEntries && pos < end; i++) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== CENTRAL_DIR_SIGNATURE) break;
    const nameLength = buf.readUInt16LE(pos + 28);
    const extraLength = buf.readUInt16LE(pos + 30);
    const commentLength = buf.readUInt16LE(pos + 32);
    const nameStart = pos + 46;
    names.push(buf.toString('utf-8', nameStart, nameStart + nameLength));
    pos = nameStart + nameLength + extraLength + commentLength;
  }

  return names;
}
