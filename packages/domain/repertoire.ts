export type SongFields = { title: string; artist: string; rhythm: string; key: string; lyrics: string; section?: string; sourceTitle?: string; catalogTitle?: string };
export type GuitarArrangement = { text: string; source: string; label: string; originalKey: string; capo: number | null };
export type RepertoireSong = SongFields & { id: string; repertoireId: string; sourceOrder?: number | null; arrangement?: GuitarArrangement | null };

export type Repertoire = { id: string; name: string; isMain: boolean };
export type SaveSongResult = { ok: true; id: string } | { ok: false; error: string };

export const songLimits = { title: 120, artist: 120, rhythm: 60, key: 24, lyrics: 20000, section: 60, sourceTitle: 120, catalogTitle: 120 };
export const emptySong: SongFields = { title: '', artist: '', rhythm: '', key: '', lyrics: '' };

export function normalizeRhythm(value: string) {
  const name = value.trim().replace(/\s+/g, ' ');
  const folded = name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  if (['', 'nerazvrstano', 'nepoznat ritam', 'intro', 'uvod'].includes(folded)) return 'Nepoznat ritam';
  if (/^rumba(?:\s+(?:ii|ll|2|i|1))?$/.test(folded)) return 'Rumba';
  if (/^beat[ -]+brzi$/.test(folded)) return 'Beat brzi';
  if (/^or(?:i|ij)ental$/.test(folded)) return 'Orijental';
  if (/^sa[\s/-]*sa$/.test(folded)) return 'sa/sa';
  if (/^balad(a)?$/.test(folded)) return 'Balada';
  if (/^dis[ck]o$/.test(folded)) return 'Disko';
  if (folded === 'grcki') return 'Grčki';
  return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
}

export function normalizeKey(key: string) {
  return key.trim().replace(/(^|[/\\]\s*)([a-h])/gi, (_, prefix, note) => prefix + note.toUpperCase());
}

export function cleanSong(draft: SongFields): SongFields {
  const clean = (text: string) => text.trim().replace(/\s+/g, ' ');
  const sectionName = clean(draft.section || (/^(intro|uvod)$/i.test(draft.rhythm.trim()) ? draft.rhythm : ''));
  const section = /^intro$/i.test(sectionName) ? 'Intro' : sectionName;
  const title = clean(draft.title);
  return {
    title,
    artist: clean(draft.artist),
    rhythm: normalizeRhythm(draft.rhythm),
    key: normalizeKey(clean(draft.key)),
    ...(section && { section }),
    ...(draft.sourceTitle?.trim() && { sourceTitle: clean(draft.sourceTitle) }),
    ...(draft.catalogTitle?.trim() && { catalogTitle: clean(draft.catalogTitle) }),
    lyrics: draft.lyrics,
  };
}

export function withSavedSong(songs: RepertoireSong[], song: RepertoireSong): RepertoireSong[] {
  return songs.some((item) => item.id === song.id)
    ? songs.map((item) => item.id === song.id ? song : item)
    : [...songs, song];
}
