import type { GuitarArrangement, RepertoireSong } from './repertoire';

// Pesmarica's default notation uses H for B natural and B for B flat.
const chromatic = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'B', 'H'];
const roots: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 10, H: 11 };
const chord = /^[A-H][#b♭♯]?(?:(?:maj|min|m|sus|dim|aug|add|alt|\d|[+°ø#♯b♭-])*)(?:\/[A-H][#b♭♯]?)?$/;
const section = /^\[?(?:uvod|intro|strofa|verse|refren|ref\.?|chorus|most|bridge|solo|outro)(?:\s+\d+)?\]?(?:\s*[:.]\s*)?/i;

function chordRow(line: string) {
  const heading = line.match(/^\s*(?:uvod|intro|refren|ref\.?|solo|outro)\s*:\s*/i)?.[0] ?? '';
  const body = line.slice(heading.length);
  const tokens = [...body.matchAll(/[^\s|,]+/g)].flatMap((token) => {
    let index = token.index;
    return token[0].split(/-(?=[A-H])/).map((part) => {
      const entry = { part, index };
      index += part.length + 1;
      return entry;
    });
  });
  return tokens.length && tokens.every(({ part }) => chord.test(part)) ? { heading, body, tokens } : null;
}

function transposeNote(root: string, accidental: string, steps: number) {
  const change = accidental === '#' || accidental === '♯' ? 1 : accidental ? -1 : 0;
  return chromatic[((roots[root] + change + steps) % 12 + 12) % 12];
}

export function firstChord(text: string) {
  for (const line of text.split('\n')) {
    const row = chordRow(line);
    if (row) return row.tokens[0].part;
    for (const match of line.matchAll(/\[([^\]\n]+)\]/g)) {
      if (chord.test(match[1])) return match[1];
    }
  }
  return '';
}

export function withOriginalKey(chart?: GuitarArrangement | null) {
  return chart ? { ...chart, originalKey: firstChord(chart.text) } : undefined;
}

export function songChart(song: RepertoireSong) {
  if (song.arrangement) return withOriginalKey(song.arrangement);
  if (!hasWrittenChords(song.lyrics)) return undefined;
  return { text: song.lyrics, source: '', label: 'Akordi iz sačuvanog teksta', originalKey: firstChord(song.lyrics), capo: null };
}

function pitch(value: string) {
  const note = value.trim().replace(/\s*(?:mol|minor)$/i, 'm').replace(/\s*(?:dur|major)$/i, '')
    .replace(/^([a-h])/i, root => root.toUpperCase())
    .replace(/^([A-H])is/i, '$1#').replace(/^([A-H])es/i, '$1b')
    .replace(/^([AE])s/i, '$1b');
  if (!chord.test(note)) return null;
  const root = note.match(/^([A-H])([#b♭♯]?)/)!;
  return chromatic.indexOf(transposeNote(root[1], root[2], 0));
}

export function bandSteps(original: string, target: string) {
  const from = pitch(original);
  const to = pitch(target);
  if (from === null || to === null) return null;
  const difference = (to - from + 12) % 12;
  return difference > 6 ? difference - 12 : difference;
}

export function moveChord(token: string, steps: number) {
  if (!steps) return token;
  return token.replace(/^([A-H])([#b♭♯]?)/, (_, root, sign) => transposeNote(root, sign, steps))
    .replace(/\/([A-H])([#b♭♯]?)$/, (_, root, sign) => '/' + transposeNote(root, sign, steps));
}

export function transposeChart(text: string, steps: number) {
  if (!steps) return text;
  return text.split('\n').map((line) => {
    const parsed = chordRow(line);
    if (!parsed) {
      return line.replace(/\[([^\]\n]+)\]/g, (inside, token) => chord.test(token) ? '[' + moveChord(token, steps) + ']' : inside);
    }
    const { heading, body, tokens } = parsed;
    let result = '';
    let end = 0;
    for (const { part, index } of tokens) {
      const gap = body.slice(end, index);
      result += /[^\s]/.test(gap) ? gap : ' '.repeat(Math.max(end ? 1 : 0, index - result.length));
      result += moveChord(part, steps);
      end = index + part.length;
    }
    return heading + result + body.slice(end);
  }).join('\n');
}

type SongWord = { text: string; chords: string[] };
export type ChartRow = { kind: 'section' | 'plain'; text: string }
  | { kind: 'space' }
  | { kind: 'music'; words: SongWord[] };

function lyricRow(text: string, tokens: { part: string; index: number }[], steps: number): ChartRow {
  const display = (part: string) => steps && chord.test(part) ? moveChord(part, steps) : part;
  const words = [...text.matchAll(/\S+/g)].map((word) => ({ text: word[0], index: word.index, chords: [] as string[] }));
  if (!words.length) return { kind: 'music', words: tokens.map(({ part }) => ({ text: '', chords: [display(part)] })) };
  const trailing: SongWord[] = [];
  let cursor = 0;
  for (const { part, index } of tokens) {
    while (cursor + 1 < words.length && words[cursor + 1].index <= index) cursor++;
    if (index >= text.trimEnd().length) trailing.push({ text: '', chords: [display(part)] });
    else words[cursor].chords.push(display(part));
  }
  return { kind: 'music', words: [...words.map(({ text, chords }) => ({ text, chords })), ...trailing] };
}

export function layoutChart(text: string, steps = 0): ChartRow[] {
  const lines = text.replace(/\t/g, '    ').split('\n');
  const rows: ChartRow[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const parsed = chordRow(line);
    if (parsed) {
      if (parsed.heading.trim()) rows.push({ kind: 'section', text: parsed.heading.trim().replace(/:$/, '') });
      const next = lines[i + 1];
      const canPair = !parsed.heading && next?.trim() && !chordRow(next)
        && !isSection(next) && !next.includes('[') && !/^\s*[A-H]\|/.test(next);
      const bars = canPair ? [] : [...parsed.body.matchAll(/\|+/g)].map((bar) => ({ part: bar[0], index: bar.index }));
      rows.push(lyricRow(canPair ? lines[++i] : '', [...parsed.tokens, ...bars].sort((a, b) => a.index - b.index), steps));
    } else if (!line.trim()) {
      if (rows.length && rows.at(-1)?.kind !== 'space') rows.push({ kind: 'space' });
    } else if (isSection(line)) {
      rows.push({ kind: 'section', text: line.trim().replace(/^\[|\]|:$/g, '') });
    } else {
      const tokens: { part: string; index: number }[] = [];
      let removed = 0;
      const clean = line.replace(/\[([^\]\n]+)\]/g, (full, part: string, index: number) => {
        if (!chord.test(part)) return full;
        tokens.push({ part, index: index - removed });
        removed += full.length;
        return '';
      });
      rows.push(tokens.length ? lyricRow(clean, tokens, steps) : { kind: 'plain', text: line.trim() });
    }
  }
  return rows;
}

export function hasWrittenChords(text: string) {
  if ([...text.matchAll(/\[([^\]\n]+)\]/g)].some((match) => chord.test(match[1]))) return true;
  return text.split('\n').some((line) => {
    const row = chordRow(line);
    return row ? row.tokens.length > 1 || row.tokens.some(({ part }) => part.length > 1) : false;
  });
}

function isSection(line: string) {
  const value = line.trim();
  const heading = value.match(section)?.[0];
  return !!heading && (!value.slice(heading.length).trim() || /^\s*\(x?\d+x?\)\s*$/i.test(value.slice(heading.length)));
}
