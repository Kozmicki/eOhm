# eOhm instalacije

## Namjena

Aplikacija eOhm instalacije namijenjena je svakodnevnom internom upravljanju električarskim obrtom. Objedinjuje poslovne podatke kako bi korisnik mogao pratiti klijente, ponude, poslove, materijal, troškove i opremu na jednom mjestu, pripremati dokumente te pregledavati poslovne pokazatelje.

Aplikacija je alat za organizaciju i internu evidenciju. Ne zamjenjuje knjigovodstvo, porezno savjetovanje, fiskalizacijski sustav ni informacijskog posrednika za eRačune.

## Kako koristiti aplikaciju

1. **Prijava:** prijavite se korisničkim računom. Ako baza još nema korisnika, na početnoj stranici dostupna je jednokratna inicijalizacija administratorskog računa. Ne postoji zadani administratorski e-mail ni lozinka.
2. **Početne postavke:** unesite podatke obrta, porezni status i druge poslovne podatke u Postavkama. Ti se podaci koriste u poslovnim dokumentima.
3. **Priprema poslovanja:** dodajte klijente i usluge u cjenik. Izradite ponudu od stavki cjenika ili ručno unesenih stavki te je spremite ili preuzmite kao PDF.
4. **Izvedba posla:** nakon prihvaćanja ponude organizirajte radni nalog i projekt. Bilježite status i rokove, utrošeni materijal i sate te povezane troškove.
5. **Interna financijska evidencija:** pripremite račun kao nacrt i po potrebi evidentirajte uplate. Unosi služe internoj evidenciji; sama priprema dokumenta ili bilježenje uplate ne izdaje niti fiskalizira račun.
6. **Praćenje:** koristite Nadzornu ploču za sažetak aktivnosti i Izvještaje za pregled prihoda, troškova, projekata, materijala i naplate. Dostupni su izvozi izvještaja u CSV i PDF.

Izbornik i dostupne akcije mogu ovisiti o korisničkoj ulozi. Administratori i menadžeri imaju pristup financijskim modulima, izvještajima i postavkama.

Stranice imaju jednostavne adrese poput `/nadzorna-ploca` i `/klijenti`. Stare spremljene poveznice sa završetkom `.html` automatski se preusmjeravaju na nove adrese.

Kratak opis stranice prikazuje se prelaskom miša preko ikone „i” uz naslov, fokusiranjem tipkovnicom ili dodirom na mobitelu.

Kartice na nadzornoj ploči vode na odgovarajuće preglede; za projekte, ponude, račune i naloge početni se filtar može promijeniti u „Svi zapisi”. U tablicama su arhiviranje i trajno brisanje zasebne akcije. Trajno se mogu obrisati samo nepovezani interni nacrti računa bez uplata i odgovora servisa te novi, nepovezani radni nalozi bez evidentiranih radova ili materijala. Arhivirani dokumenti ostaju sačuvani. Novi računi i radni nalozi dobivaju najmanji slobodni broj za tekuću godinu, uključujući broj koji je oslobođen trajnim brisanjem; arhivirani brojevi nisu slobodni.

## Mogućnosti

- **Klijenti:** podaci o klijentima te povijest povezanih ponuda, naloga, računa i projekata.
- **Ponude i cjenik:** izrada ponuda od usluga ili vlastitih stavki, upravljanje cijenama i generiranje PDF-a. Stavke ponude čuvaju cijene korištene u trenutku izrade.
- **Radni nalozi i projekti:** praćenje klijenta, lokacije, statusa, planiranih termina, utrošenih sati i materijala te povezivanje poslovnih zapisa.
- **Računi i uplate:** priprema nacrta računa, pregled odvojenih statusa dokumenta i plaćanja, evidencija uplata i izvoz podataka. Računi su jasno označeni kao nefiskalizirani nacrti.
- **Materijal i skladište:** evidencija artikala, dobavljača, zaliha i kretanja materijala.
- **Troškovi, dobavljači, alat i oprema:** organiziranje poslovnih rashoda, nabave, dobavljača, inventara i servisnih informacija.
- **Dokumentacija:** priprema poslovnih dokumenata i pristup pohranjenim datotekama.
- **Nadzorna ploča i izvještaji:** sažeci internih evidencija, trendovi, troškovi po kategorijama, naplata i profitabilnost projekata, uz CSV/PDF izvoz.
- **Kalkulator isplativosti:** procjena troškova, prihoda, zarade, zarade po satu i marže prema unesenim pretpostavkama.
- **Postavke obrta:** upravljanje poslovnim podacima koji se koriste u aplikaciji i dokumentima.

## Fiskalizacija i eRačun

**Stanje provjereno 19. prosinca 2026.** Aplikacija nema vezu s Poreznom upravom ni informacijskim posrednikom. Račun koji se ovdje generira uvijek je označen **NEFISKALIZIRANI NACRT**; status „Spreman za izdavanje” samo je interna oznaka. Ne generiraju se JIR, ZKI ni fiskalizacijski QR kodovi, a evidentirane uplate i pohranjeni odgovori ne šalju se automatski Poreznoj upravi. Statusi „Poslan na fiskalizaciju”, „Fiskaliziran” i „Odbijen” mogu se postaviti samo kroz internu obradu stvarnog odgovora integriranog servisa.

Prije nadogradnje postojeće baze izradite i provjerite sigurnosnu kopiju. Stari statusi računa bez pohranjenog dokaza vanjskog servisa konzervativno se vraćaju u „Nacrt”; status plaćanja ponovno se izračunava iz pohranjenih iznosa i roka dospijeća.

Prema trenutačnim objavama Porezne uprave, od 1. siječnja 2026. obveze razmjene i fiskalizacije domaćih eRačuna u B2B poslovanju ovise o poreznom statusu; obveznici izvan sustava PDV-a u 2026. imaju obvezu zaprimanja, dok se obveza izdavanja za tu skupinu širi od 1. siječnja 2027. Fiskalizacija računa u krajnjoj potrošnji od 2026. primjenjuje se neovisno o načinu plaćanja, uz zakonske iznimke. eRačun je strukturirani elektronički dokument, a ne PDF. Za buduću integraciju treba odabrati dopušteni informacijski sustav ili posrednika, provjeriti ovlaštenja i certifikate te primijeniti aktualne specifikacije, uključujući EU normu, KPD, AS4 i pripadne poruke fiskalizacije/eIzvještavanja. Propise i porezni status obrta provjeriti sa stručnom osobom prije produkcijske uporabe.

Službeni izvori:

- [Zakon o fiskalizaciji, NN 89/2025](https://narodne-novine.nn.hr/eli/sluzbeni/2025/89/1233)
- [Pravilnik o eRačunu, NN 11/2026](https://narodne-novine.nn.hr/clanci/sluzbeni/full/2026_01_11_88.html)
- [Porezna uprava: eRačun, obveze i upute](https://porezna.gov.hr/fiskalizacija/bezgotovinski-racuni/eracun)
- [Porezna uprava: Fiskalizacija 2.0 i eIzvještavanje](https://porezna.gov.hr/fiskalizacija/bezgotovinski-racuni/fiskalizacija-bezgotovinskih-racuna)
- [Porezna uprava: tehničke specifikacije](https://porezna.gov.hr/fiskalizacija/bezgotovinski-racuni/bezgotovinski-racuni-novosti/o/tehnicke-specifikacije)
- [Izmjene KPD 2025. od 1. siječnja 2027., NN 119/2026](https://narodne-novine.nn.hr/eli/sluzbeni/2026/119/1423)
