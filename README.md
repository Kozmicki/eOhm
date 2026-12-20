# Electron

## Namjena

Aplikacija Electron namijenjena je svakodnevnom internom upravljanju električarskim obrtom. Objedinjuje poslovne podatke kako bi korisnik mogao pratiti klijente, ponude, poslove, materijal, troškove i opremu na jednom mjestu, pripremati dokumente te pregledavati poslovne pokazatelje.

Aplikacija je alat za organizaciju i internu evidenciju. Ne zamjenjuje knjigovodstvo, porezno savjetovanje, fiskalizacijski sustav ni informacijskog posrednika za eRačune.

## Kako koristiti aplikaciju

1. **Prijava:** prijavite se korisničkim računom. Ako baza još nema korisnika, na početnoj stranici dostupna je jednokratna inicijalizacija administratorskog računa. Ne postoji zadani administratorski e-mail ni lozinka.
2. **Početne postavke:** unesite podatke obrta, porezni status i druge poslovne podatke u Postavkama. Ti se podaci koriste u poslovnim dokumentima.
3. **Priprema poslovanja:** dodajte klijente i usluge u cjenik. Izradite ponudu od stavki cjenika ili ručno unesenih stavki te je spremite ili preuzmite kao PDF.
4. **Izvedba posla:** nakon prihvaćanja ponude organizirajte radni nalog i projekt. Bilježite status i rokove, utrošeni materijal i sate te povezane troškove.
5. **Interna financijska evidencija:** pripremite račun kao nacrt i po potrebi evidentirajte uplate. Unosi služe internoj evidenciji; sama priprema dokumenta ili bilježenje uplate ne izdaje niti fiskalizira račun.
6. **Praćenje:** koristite Nadzornu ploču za sažetak aktivnosti i Izvještaje za pregled prihoda, troškova, projekata, materijala i naplate. Dostupni su izvozi izvještaja u CSV i PDF.

Izbornik i dostupne akcije mogu ovisiti o korisničkoj ulozi. Administratori i menadžeri imaju pristup financijskim modulima, izvještajima i postavkama.

U Postavkama možete odabrati svijetlu ili tamnu temu. Izbor se pamti u pregledniku na uređaju koji koristite.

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
- **Knjigovodstvo:** mjesečni obračun primitaka i troškova, dobivenih iz evidentiranih uplata i poslovnih troškova, uz ručne podatke za porez, PDV i doprinose.
- **Postavke obrta:** upravljanje poslovnim podacima koji se koriste u aplikaciji i dokumentima.

### Materijal na dokumentima

Ponuda prikazuje prodajne cijene materijala, ali ne skida zalihu dok nije prihvaćena. Prihvaćanjem ponude ili spremanjem računa materijal se skida sa skladišta. Povezani račun i radni nalog koriste istu rezervaciju; nalog dodatno skida samo količinu veću od rezervirane. PDF naloga obračunava usluge i materijal bez dvostrukog obračuna rezerviranih količina. Izmjena količine usklađuje zalihu, a storniranje ili trajno brisanje vraća je kada više nema aktivnih povezanih dokumenata. Arhiviranje ne vraća zalihu. Dok postoji povezani dokument, promjena količine rezerviranog materijala nije dopuštena.

Izvještaj prikazuje kretanja materijala, poznati nabavni trošak i popis evidentiranih poslovnih troškova u odabranom razdoblju. Poznati trošak materijala pribraja se troškovima izvještaja i na nadzornoj ploči; ako je njegova nabava već unesena kao trošak, oba se iznosa pribrajaju. Za starije izdatke radnih naloga nabavna cijena nije pouzdano evidentirana pa je njihov trošak označen kao nepoznat i nije uključen u zbroj.

PDF izvještaj i CSV utrošenog materijala izostavljaju materijale čija je ukupna količina u odabranom razdoblju nula, kao i njihov trošak. Zbog toga se izvozi mogu razlikovati od pregleda izvještaja.

Troškovi izvještaja uključuju i ukupno procijenjene obveze za spremljene mjesečne obračune koji se preklapaju s odabranim razdobljem; za dio mjeseca uzima se cijela mjesečna procjena. Procjene se računaju prema aktualnim uplatama i poslovnim troškovima cijelog mjeseca i uključuju već plaćene iznose. Ako su plaćene obveze već evidentirane kao trošak, pribrajaju se oba iznosa. Iznose procjena u izvještajima vide administratori i menadžeri.

Financijski sažetak nadzorne ploče koristi podatke izvještaja bez datumskog filtra, uključujući poznati trošak materijala i procijenjene obveze. Grafikon prihoda prikazuje zadnjih 12 mjeseci.

Za promjene zaliha na dokumentima i povezivanje ponuda, računa i naloga potrebna je MongoDB replika (ili drugi MongoDB poslužitelj koji podržava transakcije). Bez podrške za transakcije operacija se odbija bez promjene zaliha.
