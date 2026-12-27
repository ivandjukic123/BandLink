# BandLink na Supabaseu

U [Supabase Dashboardu](https://supabase.com/dashboard) otvori projekat BandLink i izaberi **Connect**. Kopiraj **Project URL** (oblika `https://<project-ref>.supabase.co`) i **Publishable key** (počinje sa `sb_publishable_`). Javni ključ možeš naći i pod **Settings → API Keys → Publishable and secret API keys**. [Supabase upute za ključeve](https://supabase.com/docs/guides/getting-started/api-keys)

Koristi Supabase projekat sa uključenim Auth provajderom **Email**. Primijeni [osnovnu migraciju](migrations/202612210001_bandlink_live.sql), zatim [uređivanje pjesama](migrations/202612210002_bandlink_repertoire.sql), [AI uvoz](migrations/202612210003_bandlink_ai_import.sql), [listu repertoara](migrations/202612210004_bandlink_repertoire_lists.sql), [brisanje repertoara](migrations/202612210005_bandlink_delete_repertoire.sql) i [uređivanje repertoara](migrations/202612210006_bandlink_repertoire_editing.sql), tim redosljedom. Na već podešenom projektu primijeni samo migracije koje još nisu izvršene.

U Supabase Dashboardu pod **Authentication → Users** kreiraj naloge članova s lozinkama i potvrdi njihove adrese. Nalozi bez članstva ne mogu otvoriti bend. Zatim kroz SQL Editor dodaj bend i članove. Zamijeni primjere stvarnim podacima, a UUID članova kopiraj iz Auth liste.

```sql
insert into public.bands (slug, name)
values ('harmonika-cg', 'Harmonika CG');

insert into public.band_members (band_id, user_id, display_name, role)
select id, '<auth-uuid-voditelja>'::uuid, 'Marko', 'owner'
from public.bands where slug = 'harmonika-cg';

insert into public.band_members (band_id, user_id, display_name, role)
select id, '<auth-uuid-clana>'::uuid, 'Ana', 'member'
from public.bands where slug = 'harmonika-cg';
```

U mobilnoj aplikaciji kopiraj `apps/mobile/.env.example` u `apps/mobile/.env` i podesi Supabase URL, javni `publishable` ključ i javnu HTTPS adresu portala. U portalu kopiraj `apps/guest/.env.example` u `apps/guest/.env` i podesi isti Supabase URL i javni ključ. Tajni i `service_role` ključ ostaju izvan oba klijenta.

- Mobilni razvoj: `npm run start -w @bandlink/mobile -- --clear`. Za Expo web pritisni `w` ili izgradi novi paket pomoću `npm run build -w @bandlink/mobile -- --clear`.
- Portal za objavu: `npm run build -w @bandlink/guest`. Izlaz je u `apps/guest/dist`.
- `npm run preview` uvijek pokreće lokalnu demonstraciju.

Portal objavi s preusmjeravanjem zahtjeva za `/b/*` na njegov `index.html`. Link za goste koristi trajni slug benda, npr. `/b/harmonika-cg`. Adresu portala i slug zadrži nakon štampe QR koda. QR vodi na isti link i kada nema aktivnog nastupa.

## Javna adresa portala preko Cloudflare Pages

1. Upiši Supabase Project URL i javni ključ u `apps/guest/.env`. Iz korijena BandLinka pokreni `npm run build -w @bandlink/guest`.
2. U Cloudflare Dashboardu otvori **Workers & Pages → Create application → Get started → Drag and drop your files**. Daj projektu naziv i učitaj samo `apps/guest/dist` ili ZIP čiji je `index.html` na vrhu. Klikni **Deploy site**. [Cloudflare upute za Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)
3. Kopiraj produkcijsku adresu `https://<naziv-projekta>.pages.dev` u `EXPO_PUBLIC_GUEST_SITE_URL` u mobilnom `.env`. U ovoj postavci ne dodaj `/b/<slug>`. Aplikacija sama dodaje putanju konkretnog benda.
4. Otvori `https://<naziv-projekta>.pages.dev/b/harmonika-cg` s telefona. Cloudflare Pages podrazumijevano učitava `index.html` za ovu putanju jer portal nema top-level `404.html`. Dok bend nema aktivan nastup, portal treba da prikaže to stanje. [Cloudflare upute za SPA putanje](https://developers.cloudflare.com/pages/configuration/serving-pages/#single-page-application-spa-rendering)

## Provjera na stvarnom nastupu

Aplikacija benda je na [bandlink-bend.pages.dev](https://bandlink-bend.pages.dev/). Za novu verziju izgradi `@bandlink/mobile` i objavi sadržaj `apps/mobile/dist` kao novu produkcijsku objavu postojećeg projekta `bandlink-bend` na Cloudflare Pages. Portal za goste koristi svoj projekat `bandlink-gosti` i trajni QR link.

Vlasnik na Početnoj upisuje lokaciju i pokreće nastup. U drugom prozoru otvori trajni link, pošalji naziv pjesme i provjeri da se pojavi u otvorenim Narudžbama. Prijavi drugog člana i provjeri signale između dvije sesije. Nakon završetka nastupa novi unos na istom linku treba biti zatvoren. Javni poziv za slanje ograničen je na 30 narudžbi u minuti po aktivnom nastupu i odbija zahtjev vezan za prethodni nastup.

Svaki bend može imati više repertoara. Prvi repertoar automatski postaje glavni, a zvjezdicom se bira drugi. Ranije pjesme nalaze se u **Glavnom repertoaru**. U aplikaciji otvori **Repertoar**, izaberi repertoar pa **Dodaj pjesmu**, ili otvori postojeću pjesmu i izaberi **Uredi pjesmu**. Članovi mogu mijenjati repertoar svog benda i kad nastup nije aktivan.

Svaki prijavljeni član benda može otvoriti repertoar svog benda i izabrati **Obriši repertoar** nakon [migracije za brisanje članova benda](migrations/202612220010_bandlink_member_repertoire_delete.sql). Potvrda trajno briše repertoar i njegove pjesme. Kada se obriše glavni repertoar, najstariji preostali postaje glavni.

Članovi benda mogu izabrati **Preimenuj repertoar** u otvorenom repertoaru ili **Obriši pjesmu** u detaljima pjesme. Brisanje pjesme traži potvrdu.

## AI uvoz PDF i DOCX dokumenata

Primijeni [migraciju za AI uvoz](migrations/202612210003_bandlink_ai_import.sql) poslije prve dvije migracije. Objavi Edge funkciju `import-repertoire` iz direktorijuma `supabase/functions/import-repertoire`. Kad koristiš Dashboard, isključi provjeru verifikacije naslijeđenog JWT-a na nivou gatewaya. Sama funkcija prosljeđuje korisnički token PostgREST-u, koji provjerava sesiju, članstvo i limit uvoza prije AI poziva.

Pod **Edge Functions → Secrets** dodaj `OPENAI_API_KEY` iz OpenAI API projekta s omogućenim API korišćenjem. Ključ se ne unosi u mobilni `.env` ni u chat. Po želji podesi `OPENAI_IMPORT_MODEL` na model koji podržava ulazne dokumente i strukturirane izlaze. [Upravljanje tajnama](https://supabase.com/docs/guides/functions/secrets) · [Podržani formati i modeli](https://developers.openai.com/api/docs/guides/file-inputs)

Izaberi **Repertoar → Uvezi repertoar pomoću AI**. Limit je 3 MB po dokumentu i tri dokumenta po bendu u periodu od jedne minute. Aplikacija sama nastavlja čitanje dužih spiskova i prikazuje jedan nacrt nakon završetka obrade. Za njegovo čuvanje primijeni [migraciju za uvoz cijelog repertoara](migrations/202612210007_bandlink_full_import.sql). Pregledaj nacrt, ispravi i izostavi pjesme i potvrdi upis u novi repertoar. Duplikati sa istim nazivom i izvođačem unutar tog dokumenta se preskaču. Uvoz dokument prosljeđuje direktno na obradu i ne čuva ga u BandLink skladištu.

Za privatni bend s dozvolom za uvoz tekstova, opcionalno podesi `BANDLINK_PRIVATE_LYRICS_BAND_ID` u tajnama Edge funkcije. Funkcija pretražuje Tekstomaniju po nazivu i izvođaču poslije AI obrade dokumenta. Kad izvođač nedostaje, pretražuje se naziv. Jedinstveno podudaranje popunjava izvođača i tekst, a više podudaranja daje izbor verzije u nacrtu. Tekst iz dokumenta ima prednost. Pronađeni tekst čuva se tek nakon potvrde. Za ranije sačuvane pjesme koristi **Popuni tekstove** u repertoaru i primijeni [migraciju za čuvanje dopuna](migrations/202612210008_bandlink_fill_repertoire_lyrics.sql). Dopuna mijenja samo prazna polja za tekst.

Pri novom uvozu privatnog repertoara BandLink prvo traži tekst s akordima na Pesmarici, pa tekst na Tekstomaniji ako akordi nisu pronađeni i pjesma nema tekst u dokumentu. Od više verzija istog izvođača prednost ima ona sa navedenim originalnim tonalitetom, zatim ona s više redova akorda. Ako se naslov podudara kod različitih izvođača, korisnik bira izvođača u nacrtu. [Migracija za gitarske aranžmane](migrations/202612210009_bandlink_guitar_arrangements.sql) čuva aranžman i izričito navedeni originalni tonalitet odvojeno od tonaliteta benda. Transponovanje koristi oznake H i B kao na Pesmarici, a prikaz se prelama po širini ekrana.

Reference: [Supabase Auth za React Native](https://supabase.com/docs/guides/auth/quickstarts/react-native) i [Supabase Realtime Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes).
