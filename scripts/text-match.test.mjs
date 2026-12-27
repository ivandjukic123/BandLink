import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

test('pozadinska dopuna koristi stih, izvorni naslov i tekst iz istog uvoza', async context => {
  const db = new PGlite();
  context.after(() => db.close());
  await db.exec(`
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select '10000000-0000-4000-8000-000000000001'::uuid $$;
    create role anon; create role authenticated;
    create publication supabase_realtime;
  `);
  const dir = new URL('../supabase/migrations/', import.meta.url);
  for (const file of (await readdir(dir)).filter(name => /000[1-49]_|002[1-5]_/.test(name)).sort()) {
    const sql = await readFile(new URL(file, dir), 'utf8');
    await db.exec(sql.replace(/select cron.schedule.*;/, ''));
  }
  const band = '20000000-0000-4000-8000-000000000001';
  await db.exec(`insert into auth.users values(auth.uid());
    insert into public.bands(id,slug,name) values('${band}','proba','Proba');
    insert into public.band_members(band_id,user_id,display_name,role) values('${band}',auth.uid(),'Ana','owner');`);
  const songs = [
    { title: 'Pjesma A', lyrics: 'Đurđev\nčamac plovi', artist: 'Ana' },
    { title: 'Djurdjev camac', lyrics: '' },
    { title: 'Drugi unos', catalogTitle: 'Pjesma A' },
    { title: 'Pjesma A', lyrics: 'Moj tekst' },
    { title: 'Pjesma B', lyrics: 'Zajednički red' },
    { title: 'Pjesma C', lyrics: 'Zajednički red' },
    { title: 'Zajednicki red' },
  ];
  songs[3].artist = 'Drugi';
  const { rows: [{ list }] } = await db.query("select public.bandlink_confirm_import($1,'Test',$2) as list", [band, JSON.stringify(songs)]);
  await db.exec('select public.bandlink_fill_import_jobs()');
  const { rows } = await db.query('select lyrics from public.band_songs where repertoire_id=$1 order by source_order', [list.id]);
  assert.deepEqual(rows.map(row => row.lyrics), [songs[0].lyrics, songs[0].lyrics, '', 'Moj tekst', songs[4].lyrics, songs[5].lyrics, '']);
  const { rows: [{ status }] } = await db.query('select public.bandlink_import_status($1) as status', [list.id]);
  assert.equal(status.withText, 5);
  assert.equal(status.remaining, 0);
});
