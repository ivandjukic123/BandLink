# BandLink MVP

Mobilni alat za muzičare tokom nastupa i jedna javna stranica za gosta. Srpski/crnogorski, latinica. Referenca je dostavljeni kolaž uz pisane korekcije korisnika.

Prvi presjek prati jednu radnju od početka do kraja: gost otvara trajni link benda, unosi naziv pjesme i šalje zahtjev. Bend vidi zahtjev i mijenja status. Mobilni pregled sa demonstracionim podacima omogućava pregled bez naloga. Produkcijski tok ide kroz Supabase; javni pristup se svodi na stanje nastupa i slanje zahtjeva. Trajni QR vodi uvijek na isti URL, a aktivni nastup se određuje na serveru.

Tamni ekrani koriste podlogu #101019, površine #191925, tekst #F8F5FF, prigušeni tekst #B6B0C5, ljubičastu #C1A3FF i zelenu #77E6B4 za aktivne statuse. Sistemski sans serif daje čitljivost. Na Početnoj kartica nastupa nosi vizuelni akcenat, a narudžbe, repertor i signali imaju velike dodirne površine. Guest portal koristi svijetlu podlogu i isti ljubičasti identitet.

Donja navigacija ostaje vidljiva na prijavljenim ekranima: Početna, Repertoar, Narudžbe, Signali. Repertoar se grupiše po ritmu, izvođaču ili ostaje ravan. Detalji sadrže tekst i tonalitet. Narudžbe nemaju kontrole reprodukcije. Kartice signala raspoređene su u dvije kolone i imaju visinu najmanje 104 dp. Gost ne unosi broj stola niti bakšiš.

Supabase povezivanje uključuje prijavu i članstvo, RLS, aktivni nastup, javni API s ograničenjem zahtjeva i Realtime. AI uvoz PDF/DOCX izdvojen je u naredni korak MVP-a: dokument daje nacrt koji član pregleda i potvrđuje prije upisa. Plaćanje i prepoznavanje muzike ostaju poslije MVP-a.
