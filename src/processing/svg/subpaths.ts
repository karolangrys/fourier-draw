/**
 * Splits SVG path data into independent subpaths, each starting with an absolute "M", so every subpath can
 * be sampled on its own (jumps between subpaths become pen-up travel instead of silent discontinuities).
 */
export interface Subpath {
  d: string;
  closed: boolean;
}

const ARG_COUNTS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

interface Command {
  letter: string;
  args: number[];
}

export function splitSubpaths(d: string): Subpath[] {
  const commands = parsePathData(d);
  const subpaths: Subpath[] = [];
  let current: { parts: string[]; closed: boolean } | null = null;
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;

  const flush = () => {
    if (current && current.parts.length > 1) subpaths.push({ d: current.parts.join(' '), closed: current.closed });
    current = null;
  };

  for (const { letter, args } of commands) {
    const lower = letter.toLowerCase();
    const relative = letter === lower;
    const count = ARG_COUNTS[lower];

    if (lower === 'm') {
      flush();
      const mx = relative ? x + args[0] : args[0];
      const my = relative ? y + args[1] : args[1];
      x = startX = mx;
      y = startY = my;
      current = { parts: [`M ${fmt(mx)} ${fmt(my)}`], closed: false };
      // Extra coordinate pairs after a moveto are implicit linetos.
      for (let i = 2; i + 1 < args.length; i += 2) {
        if (relative) {
          x += args[i];
          y += args[i + 1];
        } else {
          x = args[i];
          y = args[i + 1];
        }
        current.parts.push(`L ${fmt(x)} ${fmt(y)}`);
      }
      continue;
    }

    if (!current) current = { parts: [`M ${fmt(x)} ${fmt(y)}`], closed: false };
    const sub: { parts: string[]; closed: boolean } = current;

    if (lower === 'z') {
      sub.parts.push('Z');
      sub.closed = true;
      x = startX;
      y = startY;
      continue;
    }

    sub.parts.push(`${letter} ${args.map(fmt).join(' ')}`);
    for (let i = 0; i + count <= args.length; i += count) {
      const seg = args.slice(i, i + count);
      switch (lower) {
        case 'h':
          x = relative ? x + seg[0] : seg[0];
          break;
        case 'v':
          y = relative ? y + seg[0] : seg[0];
          break;
        default: {
          const ex = seg[count - 2];
          const ey = seg[count - 1];
          x = relative ? x + ex : ex;
          y = relative ? y + ey : ey;
        }
      }
    }
  }
  flush();
  return subpaths;
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 1e6) / 1e6);
}

/** Tokenizes path data, including compact arc flags such as "a1 1 0 00 5 5". */
export function parsePathData(d: string): Command[] {
  const commands: Command[] = [];
  let i = 0;
  const n = d.length;
  const isSeparator = (c: string) => c === ' ' || c === ',' || c === '\n' || c === '\r' || c === '\t' || c === '\f';
  const skip = () => {
    while (i < n && isSeparator(d[i])) i++;
  };
  const readNumber = (): number | null => {
    skip();
    const match = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(d.slice(i, i + 64));
    if (!match) return null;
    i += match[0].length;
    return Number(match[0]);
  };
  const readFlag = (): number | null => {
    skip();
    if (d[i] === '0' || d[i] === '1') return Number(d[i++]);
    return null;
  };

  while (i < n) {
    skip();
    if (i >= n) break;
    const letter = d[i];
    const lower = letter.toLowerCase();
    if (!(lower in ARG_COUNTS)) break; // malformed: stop, keep what was parsed
    i++;
    const count = ARG_COUNTS[lower];
    const args: number[] = [];
    if (count > 0) {
      for (;;) {
        const group: number[] = [];
        for (let k = 0; k < count; k++) {
          const value = lower === 'a' && (k === 3 || k === 4) ? readFlag() : readNumber();
          if (value === null) break;
          group.push(value);
        }
        if (group.length < count) break;
        args.push(...group);
        skip();
        if (i >= n || /[a-zA-Z]/.test(d[i])) break;
      }
    }
    commands.push({ letter, args });
  }
  return commands;
}
