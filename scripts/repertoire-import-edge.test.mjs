import assert from 'node:assert/strict';
import test from 'node:test';
import { handleImport } from '../supabase/functions/import-repertoire/index.ts';

const band = '10000000-0000-4000-8000-000000000001';
const env = (key) => ({ SUPABASE_URL: 'https://band.test', OPENAI_API_KEY: 'test-only', SUPABASE_ANON_KEY: 'public-test' })[key];
const song = { title: 'Noćni valcer', artist: '', rhythm: 'Valcer', key: 'Am', lyrics: 'Prvi red\nDrugi red' };

test('ručna pretraga provjerava članstvo bez trošenja kvote uvoza', async () => {
  for (let i = 0; i < 4; i++) {
    const request = new Request('https://band.test/functions/v1/import-repertoire', {
      method: 'POST', headers: { Authorization: 'Bearer fixture', 'Content-Type': 'application/json' },
      body: JSON.stringify({ band, repertoire: band, songId: band }),
    });
    const result = await handleImport(request, key => key === 'BANDLINK_PRIVATE_LYRICS_BAND_ID' ? band : env(key), async url => {
      assert.ok(url.endsWith('bandlink_repertoire_state'));
      return Response.json({ songs: [], repertoires: [{ id: band }] });
    });
    assert.equal(result.status, 200);
  }
});

test('pregled postojećeg repertoara ne upisuje izmjene', async () => {
  const request = new Request('https://band.test/functions/v1/import-repertoire?preview=1', {
    method: 'POST', headers: { Authorization: 'Bearer fixture', 'Content-Type': 'application/json' },
    body: JSON.stringify({ band, repertoire: band, offset: 0 }),
  });
  const result = await handleImport(request, env, async url => {
    assert.ok(url.endsWith('bandlink_repertoire_state'));
    return Response.json({ songs: [{ ...song, id: band, repertoireId: band, title: 'Kao mesec u vodi' }], repertoires: [{ id: band }] });
  });
  assert.deepEqual(await result.json(), { total: 1, rows: [{ id: band, original: 'Kao mesec u vodi', title: 'Mesec u vodi', artist: 'Željko Samardžić', existing: false }] });
});

test('stihovi bez dijakritike ili interpunkcije daju naslove uz očuvanje upisanog izvođača', async () => {
  const entries = ['Furaj, mali', 'Kako se pise ljubav', 'Reci cu ti necu kriti', 'Furaj mali'];
  const songs = entries.map((title, i) => ({ ...song, title, artist: i === 3 ? 'Bend' : '' }));
  const response = await handleImport(document('spisak.pdf', '%PDF-1'), env, async url => {
    if (url.includes('/rpc/')) return new Response(null, { status: 204 });
    return Response.json({ status: 'completed', output: [{ type: 'message', content: [{
      type: 'output_text', text: JSON.stringify({ songs, hasMore: false }),
    }] }] });
  });
  const rows = (await response.json()).songs;
  assert.deepEqual(rows.map(row => row.title), entries);
  assert.deepEqual(rows.map(row => row.catalogTitle), ['Sredinom', 'Supermen', 'U tebe sam zaljubljen', undefined]);
  assert.deepEqual(rows.map(row => row.artist), ['Dino Merlin', 'Dino Merlin i Željko Joksimović', 'Rođa Raičević', 'Bend']);
  assert.deepEqual(rows.slice(0, 3).map(row => row.sourceTitle), entries.slice(0, 3));
});

test('uvoz automatski prepoznaje stih i čuva izvorni unos', async () => {
  const draft = { ...song, title: 'Kao mesec u vodi', lyrics: '' };
  const answer = await handleImport(document('spisak.pdf', '%PDF-1'), env, async url => {
    if (url.includes('/rpc/')) return new Response(null, { status: 204 });
    return Response.json({ status: 'completed', output: [{ type: 'message', content: [{
      type: 'output_text', text: JSON.stringify({ songs: [draft, { ...draft, title: 'Kao nikotin' }, { ...draft, title: 'Ljubavnik' }], hasMore: false }),
    }] }] });
  });
  assert.deepEqual((await answer.json()).songs, [
    { ...draft, catalogTitle: 'Mesec u vodi', artist: 'Željko Samardžić', sourceTitle: draft.title },
    { ...draft, title: 'Kao nikotin', catalogTitle: 'Nikotin', artist: 'Nataša Bekvalac', sourceTitle: 'Kao nikotin' },
    { ...draft, title: 'Ljubavnik' },
  ]);
});

test('dopuna u grupi čuva redosljed, poznatog izvođača i tekst', async () => {
  const rows = [song, { ...song, title: 'Prvi red drugi red' }, { ...song, title: 'Proba', artist: 'Unesen' }];
  const answer = await handleImport(document('spisak.pdf', '%PDF-1'), env, async (url, options) => {
    if (url.endsWith('bandlink_import_page')) return new Response(null, { status: 204 });
    if (url.endsWith('bandlink_repertoire_state')) return Response.json({ songs: [{ ...song, title: 'Drugi naslov', artist: 'Bend' }] });
    const body = JSON.parse(options.body);
    const data = body.text.format.name === 'bandlink_artists'
      ? { matches: [{ id: 0, title: 'Noćni valcer', artist: 'Izvođač' }] }
      : { songs: rows, hasMore: false };
    if (data.matches) {
      assert.deepEqual(body.tools, [{ type: 'web_search' }]);
      assert.deepEqual(JSON.parse(body.input), [{ id: 0, titleOrPhrase: song.title }]);
    }
    return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(data) }] }] });
  });
  const result = (await answer.json()).songs;
  assert.deepEqual(result.map(row => row.artist), ['Izvođač', 'Bend', 'Unesen']);
  assert.equal(result[1].title, 'Prvi red drugi red');
  assert.equal(result[1].catalogTitle, 'Drugi naslov');
  assert.equal(result[1].lyrics, song.lyrics);
});

test('nacrt sa eksplicitnim izvođačem ne pokreće dodatnu pretragu', async () => {
  const draft = { ...song, artist: 'Bend', lyrics: '' };
  const calls = [];
  const send = async (url) => {
    calls.push(String(url));
    if (url.includes('/rpc/')) return new Response(null, { status: 204 });
    return Response.json({ status: 'completed', output: [
      { type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ songs: [draft], hasMore: false }) }] },
    ] });
  };
  const result = await handleImport(document('privatno.pdf', '%PDF-1'),
    key => key === 'BANDLINK_PRIVATE_LYRICS_BAND_ID' ? band : env(key), send);
  assert.deepEqual(await result.json(), { songs: [draft], hasMore: false, offset: 0 });
  assert.deepEqual(calls, ['https://band.test/rest/v1/rpc/bandlink_import_page', 'https://api.openai.com/v1/responses']);
});
function document(name, data, token = 'Bearer fixture', offset = 0) {
  const form = new FormData();
  form.set('band', band);
  form.set('importId', band);
  form.set('offset', String(offset));
  form.set('document', new Blob([data]), name);
  return new Request('https://band.test/functions/v1/import-repertoire', { method: 'POST', headers: { Authorization: token }, body: form });
}

test('PDF i DOCX daju samo nacrt uz provjeru članstva prije AI poziva', async () => {
  for (const [name, contents] of [['spisak.pdf', '%PDF-1.7\n'], ['spisak.docx', new Uint8Array([80, 75, 3, 4, 9])]]) {
    const calls = [];
    const fetchMock = async (url, options) => {
      if (url.endsWith('bandlink_repertoire_state')) return Response.json({ songs: [] });
      if (JSON.parse(options.body).text?.format.name === 'bandlink_artists') return new Response(null, { status: 503 });
      calls.push(url);
      if (url.includes('/rpc/')) return new Response(null, { status: 204 });
      const body = JSON.parse(options.body);
      assert.equal(body.store, false);
      assert.equal(body.input[0].content[0].filename, name.endsWith('.pdf') ? 'repertoar.pdf' : 'repertoar.docx');
      assert.ok(body.input[0].content[0].file_data.endsWith(Buffer.from(contents).toString('base64')));
      assert.equal(body.text.format.strict, true);
      return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ songs: [song], hasMore: false }) }] }] });
    };
    const answer = await handleImport(document(name, contents), env, fetchMock);
    assert.equal(answer.status, 200);
    assert.deepEqual(await answer.json(), { songs: [song], hasMore: false, offset: 0 });
    assert.deepEqual(calls, ['https://band.test/rest/v1/rpc/bandlink_import_page', 'https://api.openai.com/v1/responses']);
  }
});

test('neispravan fajl i neovlašćeni član se ne šalju AI servisu', async () => {
  const unexpected = async () => { throw new Error('Mrežni poziv ne smije biti pokrenut'); };
  assert.equal((await handleImport(document('spisak.pdf', 'slučajan tekst'), env, unexpected)).status, 400);
  assert.equal((await handleImport(document('spisak.pdf', '%PDF-1', ''), env, unexpected)).status, 401);
  let count = 0;
  const denied = async (url) => {
    count++;
    assert.match(url, /bandlink_import_page$/);
    return new Response(null, { status: 403 });
  };
  assert.equal((await handleImport(document('spisak.pdf', '%PDF-1'), env, denied)).status, 403);
  assert.equal(count, 1);
});

test('prekinut odgovor modela ne prikazuje nekompletne pjesme', async () => {
  const incomplete = async (url) => url.includes('/rpc/')
    ? new Response(null, { status: 204 })
    : Response.json({ status: 'incomplete', output: [] });
  assert.equal((await handleImport(document('spisak.pdf', '%PDF-1'), env, incomplete)).status, 422);
});

test('nastavlja obradu preko 40 pjesama u jednom nacrtu', async () => {
  const songs = Array.from({ length: 45 }, (_, i) => ({
    title: 'Pjesma ' + (i + 1), artist: '', rhythm: '', key: 'Am', lyrics: '',
  }));
  let calls = 0;
  const send = async (url, options) => {
    if (url.includes('/rpc/')) return new Response(null, { status: 204 });
    if (JSON.parse(options.body).text.format.name === 'bandlink_artists') return new Response(null, { status: 503 });
    const offset = calls++ * 40;
    assert.match(JSON.parse(options.body).instructions, new RegExp('first ' + offset + ' entries'));
    assert.match(JSON.parse(options.body).instructions, /rhythm heading.*batch boundaries/);
    return Response.json({ status: 'completed', output: [{ type: 'message', content: [{
      type: 'output_text', text: JSON.stringify({ songs: songs.slice(offset, offset + 40), hasMore: offset === 0 }),
    }] }] });
  };
  const first = await handleImport(document('spisak.pdf', '%PDF-1'), env, send);
  assert.deepEqual(await first.json(), { songs: songs.slice(0, 40), hasMore: true, offset: 0 });
  const result = await handleImport(document('spisak.pdf', '%PDF-1', 'Bearer fixture', 40), env, send);
  assert.deepEqual(await result.json(), { songs: songs.slice(40), hasMore: false, offset: 40 });
  assert.equal(calls, 2);
});
