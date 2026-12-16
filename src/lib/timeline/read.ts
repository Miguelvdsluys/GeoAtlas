/**
 * Reads export files (JSON, or a Takeout .zip) as streams and feeds their points to an Aggregator. Runs in the
 * import Web Worker; the files are read from the device only, never uploaded.
 */
import { RecordsScanner, readTimelineJson, type Emit, type TimelineFormat } from './parse';

/** JSON files above this size (other than Records.json, which is streamed) are refused to protect the phone's memory. */
export const MAX_JSON_BYTES = 350 * 1024 * 1024;

export class ImportError extends Error {
  constructor(public code: 'tooBig' | 'zip' | 'json' | 'empty') { super(code); }
}

interface ZipEntry { name: string; method: number; compSize: number; offset: number }

async function bytes(blob: Blob): Promise<DataView> {
  return new DataView(await blob.arrayBuffer());
}

/** Lists the .json files in a zip (central directory). No Zip64: Takeout splits exports into parts below 4 GB. */
export async function zipEntries(file: Blob): Promise<ZipEntry[]> {
  const tailLen = Math.min(file.size, 66_000);
  const tail = await bytes(file.slice(file.size - tailLen));
  let eocd = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new ImportError('zip');
  const count = tail.getUint16(eocd + 10, true);
  const cdSize = tail.getUint32(eocd + 12, true);
  const cdOffset = tail.getUint32(eocd + 16, true);
  const cd = await bytes(file.slice(cdOffset, cdOffset + cdSize));
  const dec = new TextDecoder();
  const out: ZipEntry[] = [];
  let p = 0;
  for (let i = 0; i < count && p + 46 <= cd.byteLength; i++) {
    if (cd.getUint32(p, true) !== 0x02014b50) break;
    const method = cd.getUint16(p + 10, true);
    const compSize = cd.getUint32(p + 20, true);
    const nameLen = cd.getUint16(p + 28, true), extraLen = cd.getUint16(p + 30, true), commentLen = cd.getUint16(p + 32, true);
    const offset = cd.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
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
    if (magic[0] === 0x50 && magic[1] === 0x4b) {
      for (const e of await zipEntries(f)) {
        const fmt = await readStream(await zipEntryStream(f, e), emit, () => undefined);
        if (fmt !== 'unknown') formats.push(fmt);
      }
      onBytes(f.size);
    } else {
      const fmt = await readStream(f.stream() as ReadableStream<Uint8Array>, emit, onBytes);
      if (fmt !== 'unknown') formats.push(fmt);
    }
  }
  return formats;
}
