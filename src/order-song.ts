import { normalizeSearch } from '../../../packages/domain/model';
import type { Repertoire, RepertoireSong } from '../../../packages/domain/repertoire';

export const orderSongKey = (title: string) => normalizeSearch(title).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function matchOrderSongs(title: string, songs: RepertoireSong[], repertoires: Repertoire[]) {
  const key = orderSongKey(title);
  if (!key) return [];
  const main = repertoires.find((item) => item.isMain)?.id;
  return songs.filter((song) => orderSongKey(song.title) === key || orderSongKey(song.catalogTitle || '') === key)
    .sort((a, b) => Number(b.repertoireId === main) - Number(a.repertoireId === main));
}
