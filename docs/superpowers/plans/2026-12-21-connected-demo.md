# BandLink: povezana demonstracija

Prvi povezani tok koristi dva lokalna pregleda i privremeni nastup u memoriji. Guest portal šalje naziv pjesme na javni demo endpoint. Aplikacija benda dobija narudžbu i promjene statusa preko istog lokalnog servera. Više otvorenih prikaza benda dijeli i signale. Pokretanje bez lokalnog demo servera zadržava samostalni prikaz.

- [x] Provjeriti slanje za trajni link, prijelaze statusa i validaciju/ograničenje zahtjeva.
- [x] Prebaciti ikonice u oba prikaza na Phosphor i uređivati mobilne Gluestack komponente pomoću NativeWinda.
- [x] Povezati portal s lokalnim serverom i isporučiti izmjene aplikaciji benda preko SSE.
- [x] Provjeriti stvarni tok kroz dva prozora i objasniti kako pokrenuti demonstraciju.

Produkcijska prijava i članstvo, RLS, trajni QR za uređaje gostiju, Supabase Realtime i AI uvoz ostaju naredne stavke plana za MVP.
