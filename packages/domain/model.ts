export type Song = { title: string; artist: string; rhythm: string; section?: string; sourceTitle?: string; catalogTitle?: string; sourceOrder?: number | null };
export type GroupBy = 'all' | 'rhythm' | 'artist';
export type Status = 'new' | 'accepted' | 'played' | 'rejected';

export const statusLabels: Record<Status, string> = {
  new: 'Na čekanju', accepted: 'Prihvaćena', played: 'Prihvaćena', rejected: 'Odbijena',
};

const transitions: Record<Status, Status[]> = {
  new: ['accepted', 'rejected'], accepted: ['rejected'], played: [], rejected: [],
};

export function nextStatuses(status: Status) {
  return transitions[status];
}

export function validateTitle(value: string): string | null {
  const title = value.trim().replace(/\s+/g, ' ');
  return title.length >= 1 && title.length <= 120 ? title : null;
}

export const normalizeSearch = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'dj');

export function groupSongs<T extends Song>(songs: T[], by: GroupBy, query: string) {
  const needle = normalizeSearch(query.trim());
  const groups = new Map<string, T[]>();
  const sorted = [...songs].sort((a, b) => (a.sourceOrder ?? Infinity) - (b.sourceOrder ?? Infinity));

  for (const song of sorted) {
    if (!normalizeSearch(`${song.title} ${song.artist} ${song.rhythm} ${song.section || ''} ${song.sourceTitle || ''} ${song.catalogTitle || ''}`).includes(needle)) continue;
    const label = by === 'all' ? 'Sve pjesme'
      : by === 'artist' ? (song.artist.trim() || 'Nepoznat izvođač') : (song.rhythm.trim() || 'Nepoznat ritam');
    const section = by === 'rhythm' && label === 'Nepoznat ritam' ? song.section || '' : '';
    const groupKey = section ? label + '\n' + section : label;
    const group = groups.get(groupKey) ?? [];
    group.push(song);
    groups.set(groupKey, group);
  }

  return [...groups].map(([key, songs]) => {
    const [label, section] = key.split('\n');
    return { label, songs, ...(section && { section }) };
  });
}
