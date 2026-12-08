import type { Point2D, RawPath } from '@/domain/types';
import { splitSubpaths } from './subpaths';

const SVG_NS = 'http://www.w3.org/2000/svg';
const TOTAL_SAMPLES = 4096;
const MIN_SAMPLES = 8;
const GEOMETRY_SELECTOR = 'path, polygon, polyline, rect, circle, ellipse, line';
const STRIPPED_ELEMENTS = 'script, foreignObject, image, use, iframe, style, a';

/**
 * Parses SVG markup and samples every geometry element into RawPaths in the root's user coordinates.
 * The SVG is sanitized and mounted off-screen so that getCTM() can resolve nested transforms.
 * Browser-only adapter (needs DOMParser and SVG geometry APIs).
 */
export function parseSvg(markup: string): RawPath[] {
  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error('This file is not valid SVG.');
  const root = doc.documentElement;
  if (root.localName !== 'svg') throw new Error('This file is not an SVG image.');
  sanitize(root);

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:absolute;left:-100000px;top:0;width:1000px;height:1000px;overflow:hidden;visibility:hidden;pointer-events:none';
  const svg = document.importNode(root, true) as unknown as SVGSVGElement;
  host.appendChild(svg);
  document.body.appendChild(host);

  try {
    const pieces = collectPieces(svg);
    const totalLength = pieces.reduce((sum, p) => sum + p.length * p.scale, 0);
    if (!(totalLength > 0)) return [];
    // Points end up in the root viewport's coordinates; the overall scale is irrelevant after normalization.
    return pieces.map((piece) => samplePiece(piece, totalLength));
  } finally {
    host.remove();
  }
}

interface Piece {
  element: SVGGeometryElement;
  /** Temporary element created for one subpath; removed after sampling. */
  temporary: boolean;
  closed: boolean;
  length: number;
  /** Approximate linear scale of the element's transform, to distribute samples fairly. */
  scale: number;
  matrix: DOMMatrix | null;
}

function collectPieces(svg: SVGSVGElement): Piece[] {
  const pieces: Piece[] = [];
  for (const element of svg.querySelectorAll<SVGGeometryElement>(GEOMETRY_SELECTOR)) {
    if (element.closest('defs, clipPath, mask, symbol, marker, pattern')) continue;
    const matrix = element.getCTM();
    const scale = matrix ? Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c)) || 1 : 1;

    if (element.localName === 'path') {
      for (const subpath of splitSubpaths(element.getAttribute('d') ?? '')) {
        const temp = document.createElementNS(SVG_NS, 'path');
        temp.setAttribute('d', subpath.d);
        element.parentNode?.insertBefore(temp, element);
        const length = safeLength(temp);
        if (length > 0) pieces.push({ element: temp, temporary: true, closed: subpath.closed, length, scale, matrix });
        else temp.remove();
      }
      continue;
    }

    const length = safeLength(element);
    if (length <= 0) continue;
    const closed = ['polygon', 'rect', 'circle', 'ellipse'].includes(element.localName);
    pieces.push({ element, temporary: false, closed, length, scale, matrix });
  }
  return pieces;
}

function samplePiece(piece: Piece, totalLength: number): RawPath {
  const share = (piece.length * piece.scale) / totalLength;
  const count = Math.max(MIN_SAMPLES, Math.round(TOTAL_SAMPLES * share));
  const transform = piece.matrix;
  const points: Point2D[] = [];
  const last = piece.closed ? count : count + 1; // closed: the closing segment is implied
  for (let i = 0; i < last; i++) {
    const p = piece.element.getPointAtLength((piece.length * i) / count);
    if (transform) {
      points.push({ x: transform.a * p.x + transform.c * p.y + transform.e, y: transform.b * p.x + transform.d * p.y + transform.f });
    } else {
      points.push({ x: p.x, y: p.y });
    }
  }
  if (piece.temporary) piece.element.remove();
  return { closed: piece.closed, points };
}

function safeLength(element: SVGGeometryElement): number {
  try {
    const length = element.getTotalLength();
    return Number.isFinite(length) ? length : 0;
  } catch {
    return 0;
  }
}

/** Removes active content and external references before the SVG touches the live document. */
function sanitize(root: Element): void {
  for (const element of root.querySelectorAll(STRIPPED_ELEMENTS)) element.remove();
  for (const element of [root, ...root.querySelectorAll('*')]) {
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      if (name.startsWith('on') || name === 'href' || name === 'xlink:href' || name === 'style' || name === 'filter') {
        element.removeAttribute(attribute.name);
      }
    }
  }
}
