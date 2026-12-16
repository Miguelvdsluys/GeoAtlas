/**
 * Reads export files (JSON, or a Takeout .zip) as streams and feeds their points to an Aggregator. Runs in the
 * import Web Worker; the files are read from the device only, never uploaded.
 */
import { RecordsScanner, readTimelineJson, type Emit, type TimelineFormat } from './parse';

/** JSON files above this size (other than Records.json, which is streamed) are refused to protect the phone's memory. */
export const MAX_JSON_BYTES = 350 * 1024 * 1024;

export class ImportError extends Error {
  constructor(public code: 'tooBig' | 'zip' | 'json' | 'empty' | 'tgz') { super(code); }
}

interface ZipEntry { name: string; method: number; compSize: number; offset: number }

async function bytes(blob: Blob): Promise<DataView> {
  return new DataView(await blob.arrayBuffer());
}

const u64 = (v: DataView, at: number) => Number(v.getBigUint64(at, true));
const MAX32 = 0xffffffff;

/**
 * Lists the .json files in a zip from its central directory, so the photos and videos in a Google Photos Takeout
 * (often many GB) are never read. Supports Zip64, which Takeout uses for archives above 4 GB.
 */
export async function zipEntries(file: Blob): Promise<ZipEntry[]> {
  const tailLen = Math.min(file.size, 66_000);
  const tailStart = file.size - tailLen;
  const tail = await bytes(file.slice(tailStart));
  let eocd = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new ImportError('zip');
  let count = tail.getUint16(eocd + 10, true);
  let cdSize = tail.getUint32(eocd + 12, true);
  let cdOffset = tail.getUint32(eocd + 16, true);
  if (count === 0xffff || cdSize === MAX32 || cdOffset === MAX32) {
    // Zip64: a locator just before the end record points at the Zip64 end record
    const loc = eocd - 20;
    if (loc < 0 || tail.getUint32(loc, true) !== 0x07064b50) throw new ImportError('zip');
    const at = u64(tail, loc + 8);
    const z = await bytes(file.slice(at, at + 56));
    if (z.getUint32(0, true) !== 0x06064b50) throw new ImportError('zip');
    count = u64(z, 32); cdSize = u64(z, 40); cdOffset = u64(z, 48);
  }
  const cd = await bytes(file.slice(cdOffset, cdOffset + cdSize));
  const dec = new TextDecoder();
  const out: ZipEntry[] = [];
  let p = 0;
  for (let i = 0; i < count && p + 46 <= cd.byteLength; i++) {
    if (cd.getUint32(p, true) !== 0x02014b50) break;
    const method = cd.getUint16(p + 10, true);
    let compSize = cd.getUint32(p + 20, true);
    const uncomp = cd.getUint32(p + 24, true);
    const nameLen = cd.getUint16(p + 28, true), extraLen = cd.getUint16(p + 30, true), commentLen = cd.getUint16(p + 32, true);
    let offset = cd.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
    if (compSize === MAX32 || offset === MAX32 || uncomp === MAX32) {
      // Zip64 extra field (id 1): the 64-bit values, in this order, only for the fields that are 0xFFFFFFFF
      for (let e = p + 46 + nameLen; e + 4 <= p + 46 + nameLen + extraLen;) {
        const id = cd.getUint16(e, true), len = cd.getUint16(e + 2, true);
        if (id === 1) {
          let q = e + 4;
          if (uncomp === MAX32) q += 8;
          if (compSize === MAX32) { compSize = u64(cd, q); q += 8; }
          if (offset === MAX32) offset = u64(cd, q);
          break;
        }
        e += 4 + len;
      }
    }
    if (/\.json$/i.test(name) && (method === 0 || method === 8)) out.push({ name, method, compSize, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

async function zipEntryStream(file: Blob, e: ZipEntry): Promise<ReadableStream<Uint8Array>> {
  const lh = await bytes(file.slice(e.offset, e.offset + 30));
  if (lh.getUint32(0, true) !== 0x04034b50) throw new ImportError('zip');
  const start = e.offset + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
  const raw = file.slice(start, start + e.compSize).stream() as ReadableStream<Uint8Array>;
  if (e.method === 0) return raw;
  if (typeof DecompressionStream === 'undefined') throw new ImportError('zip');
  return raw.pipeThrough(new DecompressionStream('deflate-raw') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
}

/** Reads one JSON document from a stream: Records.json piece by piece, other formats with JSON.parse. */
export async function readStream(stream: ReadableStream<Uint8Array>, emit: Emit, onBytes: (n: number) => void): Promise<TimelineFormat> {
  const reader = stream.getReader();
  const dec = new TextDecoder();
  let head = '';
  let scanner: RecordsScanner | null = null;
  let parts: string[] | null = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      onBytes(value.byteLength);
      total += value.byteLength;
      const text = dec.decode(value, { stream: true });
      if (scanner) { scanner.push(text); continue; }
      if (head.length < 4096) {
        head += text;
        // Records.json starts with {"locations": [...]: stream it instead of keeping it in memory
        if (/^\s*\{\s*"locations"\s*:/.test(head)) {
          scanner = new RecordsScanner(emit);
          scanner.push(parts!.join('') + text);
          parts = null;
          continue;
        }
      }
      if (total > MAX_JSON_BYTES) throw new ImportError('tooBig');
      parts!.push(text);
    }
    if (scanner) { scanner.push(dec.decode()); scanner.end(); return 'records'; }
    parts!.push(dec.decode());
    let json: unknown;
    try { json = JSON.parse(parts!.join('')); } catch { throw new ImportError('json'); }
    parts = null;
    return readTimelineJson(json, emit);
  } finally {
    parts = null;
    reader.releaseLock();
  }
}

/** Reads every file (and every .json in a zip). Returns the formats that were recognised. */
export async function readFiles(files: File[], emit: Emit, onBytes: (n: number) => void): Promise<TimelineFormat[]> {
  const formats: TimelineFormat[] = [];
  for (const f of files) {
    const magic = new Uint8Array(await f.slice(0, 4).arrayBuffer());
    if (magic[0] === 0x1f && magic[1] === 0x8b) throw new ImportError('tgz');
    if (magic[0] === 0x50 && magic[1] === 0x4b) {
      const entries = await zipEntries(f);
      let done = 0;
      for (const [i, e] of entries.entries()) {
        const fmt = await readStream(await zipEntryStream(f, e), emit, () => undefined);
        if (fmt !== 'unknown') formats.push(fmt);
        // progress by entry: the size of the zip is mostly photos that are skipped
        const to = Math.round(((i + 1) / entries.length) * f.size);
        onBytes(to - done);
        done = to;
      }
      onBytes(f.size - done);
    } else {
      const fmt = await readStream(f.stream() as ReadableStream<Uint8Array>, emit, onBytes);
      if (fmt !== 'unknown') formats.push(fmt);
    }
  }
  return formats;
}
