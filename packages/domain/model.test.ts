import assert from 'node:assert/strict';
import test from 'node:test';
import { groupSongs, nextStatuses, validateTitle } from './model.ts';
import { cleanSong, normalizeRhythm } from './repertoire.ts';

test('redosljed, sekcije i različite oznake ritma i tonaliteta', () => {
  const song = cleanSong({ title: 'Šta si to u meni našla', artist: '', key: 'dm/em', rhythm: 'Intro', lyrics: '' });
  assert.equal(song.title, 'Šta si to u meni našla');
  assert.equal(groupSongs([{ ...song, catalogTitle: 'Grlica' }], 'all', 'grlica')[0].songs[0].title, song.title);
  assert.equal(song.key, 'Dm/Em');
  assert.equal(song.section, 'Intro');
  assert.equal(song.rhythm, 'Nepoznat ritam');
  assert.deepEqual(['Oriental','Orijental','rumba','RUMBA','Sa sa','sa/sa'].map(normalizeRhythm),
    ['Orijental','Orijental','Rumba','Rumba','sa/sa','sa/sa']);
  const rows = [{ ...song, sourceOrder: 2 }, { ...song, title: 'Zadnja', sourceOrder: 1 }];
  assert.equal(groupSongs(rows, 'all', '')[0].songs[0].title, 'Zadnja');
  assert.equal(groupSongs(rows, 'rhythm', '')[0].section, 'Intro');
});

test('transponovanje čuva tekst, razmake, bas i prepoznaje H i B', () => {
  const chart = 'Uvod: Am    G/H\nC-Dm | H7 B\nOvo je [Am] probni stih.';
  assert.equal(transposeChart(chart, 0), chart);
  assert.equal(transposeChart(chart, 2), 'Uvod: Hm    A/C#\nD-Em | C#7 C\nOvo je [Hm] probni stih.');
});

test('naslov je obavezan i ima ograničenu dužinu', () => {
  assert.equal(validateTitle('   '), null);
  assert.equal(validateTitle('x'.repeat(121)), null);
  assert.equal(validateTitle('  Noćni   valcer  '), 'Noćni valcer');
});

test('repertoar se grupiše i pretražuje bez kvačica', () => {
  const songs = [{ title: 'Noćni valcer', artist: 'Jadran', rhythm: 'Valcer' }];
  assert.deepEqual(groupSongs(songs, 'rhythm', 'nocni'), [{ label: 'Valcer', songs }]);
  assert.deepEqual(groupSongs(songs, 'artist', 'nepoznato'), []);
});

test('odbijena i izvedena narudžba su završene', () => {
  assert.deepEqual(nextStatuses('new'), ['accepted', 'rejected']);
  assert.deepEqual(nextStatuses('accepted'), ['rejected']);
  assert.deepEqual(nextStatuses('played'), []);
  assert.deepEqual(nextStatuses('rejected'), []);
});
import { bandSteps, firstChord, hasWrittenChords, layoutChart, transposeChart, withOriginalKey } from './chords.ts';

test('početni akord ima prednost nad napomenom, a tonalitet benda mijenja samo prikaz', () => {
  const text = 'Originalni tonalitet: C\nUvod: Am E7/G#\n[Am]Probni red';
  const chart = withOriginalKey({ text, originalKey: 'C', capo: null, source: '', label: 'Proba' })!;
  assert.equal(chart.originalKey, 'Am');
  assert.equal(chart.text, text);
  assert.equal(bandSteps(chart.originalKey, 'D mol'), 5);
  assert.equal(transposeChart(text, 5), 'Originalni tonalitet: C\nUvod: Dm A7/C#\n[Dm]Probni red');
  assert.equal(firstChord('Strofa\n[H]Proba'), 'H');
  assert.equal(bandSteps('H', 'B'), -1);
  assert.equal(bandSteps('F#m', 'G♭m'), 0);
  assert.equal(bandSteps('C', 'nepoznato'), null);
});

test('prepoznaje zapisane akorde u ručno unesenom tekstu', () => {
  assert.equal(hasWrittenChords('Am    E7\nProbni tekst'), true);
  assert.equal(hasWrittenChords('Ovo je [Am] probni stih.'), true);
  assert.equal(hasWrittenChords('Probni tekst\nA\novdje se nastavlja'), false);
});

test('prelom uparuje akorde sa riječima i zadržava njihov položaj pri transponovanju', () => {
  assert.deepEqual(layoutChart('Ref.\nAm    E7\nJedna riječ ostaje\n\nUvod: Dm | G\n[C]Probni [F]red', 1), [
    { kind: 'section', text: 'Ref.' },
    { kind: 'music', words: [
      { text: 'Jedna', chords: ['Bm'] }, { text: 'riječ', chords: ['F7'] }, { text: 'ostaje', chords: [] },
    ] },
    { kind: 'space' },
    { kind: 'section', text: 'Uvod' },
    { kind: 'music', words: [{ text: '', chords: ['D#m'] }, { text: '', chords: ['|'] }, { text: '', chords: ['G#'] }] },
    { kind: 'music', words: [{ text: 'Probni', chords: ['C#'] }, { text: 'red', chords: ['F#'] }] },
  ]);
});
