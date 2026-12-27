# BandLink · Supabase za nastup

Članovi koje voditelj doda ulaze e-poštom i lozinkom. RLS ograničava podatke na bendove kojima pripadaju. Voditelj može pokrenuti ili završiti nastup. Naziv i trajni slug benda daju URL /b/<slug>, koji ostaje isti kroz različite nastupe. Gosti ne koriste nalog.

- [x] Testirati dozvole, jedinstven aktivni nastup, trajni link i dozvoljene promjene u Postgresu.
- [x] Dodati migraciju, javne RPC pozive i Supabase Realtime publikaciju.
- [x] Povezati prijavu, izbor benda, nastup, QR i postojeće ekrane na Supabase.
- [x] Ukloniti evidenciju članova po pjesmi i uvećati kartice.
- [x] Provjeriti web pakete, lokalni demo i tok prijave u pregledaču sa simuliranim Supabase servisom.
- [ ] Primijeniti migraciju i provjeriti tok na stvarnom Supabase projektu kada se podese URL, javni ključ i adresa portala.
