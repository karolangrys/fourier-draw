import { isPowerOfTwo } from './fft';
import { normalizePoints } from './resample';
import type { Point2D, RenderMode, SampledPath } from './types';

/**
 * Compact, URL-safe encoding of a SampledPath:
 *   version · M · first point · zig-zag varint deltas (12-bit grid) · run-length pen mask
 * compressed with deflate-raw and written as base64url.
 */
const FORMAT_VERSION = 1;
const GRID = 4095;
const MAX_SAMPLES = 8192;

export type ShareSource = { kind: 'preset'; id: string } | { kind: 'path'; path: SampledPath };

export interface ShareState {
  mode: RenderMode;
  n: number;
  source: ShareSource;
}

export async function buildShareHash(state: ShareState): Promise<string> {
  const params = new URLSearchParams();
  params.set('v', String(FORMAT_VERSION));
  params.set('mode', state.mode);
  params.set('n', String(Math.round(state.n)));
  if (state.source.kind === 'preset') params.set('p', state.source.id);
  else params.set('d', await encodeSampledPath(state.source.path));
  return `#${params.toString()}`;
}

export async function parseShareHash(hash: string): Promise<ShareState | null> {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (params.get('v') !== String(FORMAT_VERSION)) return null;
  const mode = params.get('mode');
  const n = Number(params.get('n'));
  if ((mode !== 'complex' && mode !== 'dual-xy') || !Number.isFinite(n) || n < 1) return null;
  const preset = params.get('p');
  if (preset) return { mode, n, source: { kind: 'preset', id: preset } };
  const data = params.get('d');
  if (!data) return null;
  const path = await decodeSampledPath(data);
  return path ? { mode, n, source: { kind: 'path', path } } : null;
}

export async function encodeSampledPath(path: SampledPath): Promise<string> {
  const writer = new ByteWriter();
  const m = path.points.length;
  writer.byte(FORMAT_VERSION);
  writer.varint(m);
  let prevX = 0;
  let prevY = 0;
  path.points.forEach((p, i) => {
    const qx = quantize(p.x);
    const qy = quantize(p.y);
    if (i === 0) {
      writer.varint(qx);
      writer.varint(qy);
    } else {
      writer.varint(zigzag(qx - prevX));
      writer.varint(zigzag(qy - prevY));
    }
    prevX = qx;
    prevY = qy;
  });
  const runs = runLengths(path.penDown);
  writer.byte(path.penDown[0] ?? 0);
  writer.varint(runs.length);
  for (const run of runs) writer.varint(run);
  return toBase64Url(await transform(writer.bytes(), new CompressionStream('deflate-raw')));
}

export async function decodeSampledPath(encoded: string): Promise<SampledPath | null> {
  try {
    const reader = new ByteReader(await transform(fromBase64Url(encoded), new DecompressionStream('deflate-raw')));
    if (reader.byte() !== FORMAT_VERSION) return null;
    const m = reader.varint();
    if (!isPowerOfTwo(m) || m < 4 || m > MAX_SAMPLES) return null;
    const points: Point2D[] = new Array(m);
    let qx = 0;
    let qy = 0;
    for (let i = 0; i < m; i++) {
      if (i === 0) {
        qx = reader.varint();
        qy = reader.varint();
      } else {
        qx += unzigzag(reader.varint());
        qy += unzigzag(reader.varint());
      }
      points[i] = { x: dequantize(qx), y: dequantize(qy) };
    }
    const penDown = new Uint8Array(m);
    let value = reader.byte() ? 1 : 0;
    const runCount = reader.varint();
    let offset = 0;
    for (let r = 0; r < runCount; r++) {
      const run = reader.varint();
      if (offset + run > m) return null;
      penDown.fill(value, offset, offset + run);
      offset += run;
      value = 1 - value;
    }
    if (offset !== m) return null;
    const normalized = normalizePoints(points);
    return normalized ? { points: normalized, penDown } : null;
  } catch {
    return null;
  }
}

function quantize(v: number): number {
  const clamped = Math.max(-1, Math.min(1, v));
  return Math.round(((clamped + 1) / 2) * GRID);
}

function dequantize(q: number): number {
  return (q / GRID) * 2 - 1;
}

function zigzag(n: number): number {
  return n >= 0 ? n * 2 : -n * 2 - 1;
}

function unzigzag(n: number): number {
  return n % 2 === 0 ? n / 2 : -(n + 1) / 2;
}

function runLengths(mask: Uint8Array): number[] {
  const runs: number[] = [];
  let current = mask[0];
  let length = 0;
  for (const v of mask) {
    if (v === current) length++;
    else {
      runs.push(length);
      current = v;
      length = 1;
    }
  }
  if (length > 0) runs.push(length);
  return runs;
}

async function transform(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const output = new Blob([bytes.slice().buffer as ArrayBuffer]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(output).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

class ByteWriter {
  private buffer = new Uint8Array(1024);
  private length = 0;

  byte(value: number): void {
    this.ensure(1);
    this.buffer[this.length++] = value & 0xff;
  }

  varint(value: number): void {
    let v = value;
    while (v >= 0x80) {
      this.byte((v & 0x7f) | 0x80);
      v = Math.floor(v / 128);
    }
    this.byte(v);
  }

  bytes(): Uint8Array {
    return this.buffer.slice(0, this.length);
  }

  private ensure(extra: number): void {
    if (this.length + extra <= this.buffer.length) return;
    const next = new Uint8Array(this.buffer.length * 2);
    next.set(this.buffer);
    this.buffer = next;
  }
}

class ByteReader {
  private offset = 0;
  constructor(private readonly data: Uint8Array) {}

  byte(): number {
    if (this.offset >= this.data.length) throw new Error('ByteReader: unexpected end of data');
    return this.data[this.offset++];
  }

  varint(): number {
    let result = 0;
    let multiplier = 1;
    for (let i = 0; i < 5; i++) {
      const b = this.byte();
      result += (b & 0x7f) * multiplier;
      if ((b & 0x80) === 0) return result;
      multiplier *= 128;
    }
    throw new Error('ByteReader: varint too long');
  }
}
