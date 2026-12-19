# Elektro ERP

Web aplikacija za upravljanje električarskim obrtom, izgrađena Node.js i Express arhitekturo kao jednom projekt datoteke te MongoDB/Mongoose bazom.

## Pokretanje

1. Kopirajte `.env.example` u `.env`.
2. Zamijenite `SESSION_SECRET`, `CSRF_SECRET` i `JWT_SECRET` s tri zasebna, nasumična ključa od najmanje 32 znaka. Na macOS/Linuxu možete ih generirati naredbom `openssl rand -base64 48`.
3. Pokrenite MongoDB, instalirajte ovisnosti i pokrenite aplikaciju:

```bash
npm install
npm start
```

Aplikacija je dostupna na `http://localhost:3000`.

Prvi administratorski račun kreira se kroz obrazac za inicijalizaciju na početnoj stranici i dostupan je samo dok baza nema korisnika. U aplikaciji nema zadane administratorske lozinke. Dokumenti se generiraju kao nacrti; PDF računi sami po sebi nisu fiskalizirani niti zamjenjuju integraciju s hrvatskim sustavima eRačuna i fiskalizacije.

Pokrenite provjere s `npm test`.

## Fiskalizacija i eRačun

**Stanje provjereno 19. prosinca 2026.** Aplikacija nema vezu s Poreznom upravom ni informacijskim posrednikom. Račun koji se ovdje generira uvijek je označen **NEFISKALIZIRANI NACRT**; status „Spreman za izdavanje” samo je interna oznaka. Ne generiraju se JIR, ZKI ni fiskalizacijski QR kodovi, a evidentirane uplate i pohranjeni odgovori ne šalju se automatski Poreznoj upravi. Statusi „Poslan na fiskalizaciju”, „Fiskaliziran” i „Odbijen” mogu se postaviti samo kroz internu obradu stvarnog odgovora integriranog servisa.

Pri pokretanju se stari statusi računa bez pohranjenog dokaza vanjskog servisa konzervativno vraćaju u „Nacrt”; status plaćanja ponovno se izračunava iz pohranjenih iznosa i roka dospijeća. Prije nadogradnje postojeće baze izradite i provjerite sigurnosnu kopiju.

Prema trenutačnim objavama Porezne uprave, od 1. siječnja 2026. obveze razmjene i fiskalizacije domaćih eRačuna u B2B poslovanju ovise o poreznom statusu; obveznici izvan sustava PDV-a u 2026. imaju obvezu zaprimanja, dok se obveza izdavanja za tu skupinu širi od 1. siječnja 2027. Fiskalizacija računa u krajnjoj potrošnji od 2026. primjenjuje se neovisno o načinu plaćanja, uz zakonske iznimke. eRačun je strukturirani elektronički dokument, a ne PDF. Za buduću integraciju treba odabrati dopušteni informacijski sustav ili posrednika, provjeriti ovlaštenja i certifikate te primijeniti aktualne specifikacije, uključujući EU normu, KPD, AS4 i pripadne poruke fiskalizacije/eIzvještavanja. Propise i porezni status obrta provjeriti sa stručnom osobom prije produkcijske uporabe.

Službeni izvori:

- [Zakon o fiskalizaciji, NN 89/2025](https://narodne-novine.nn.hr/eli/sluzbeni/2025/89/1233)
- [Pravilnik o eRačunu, NN 11/2026](https://narodne-novine.nn.hr/clanci/sluzbeni/full/2026_01_11_88.html)
- [Porezna uprava: eRačun, obveze i upute](https://porezna.gov.hr/fiskalizacija/bezgotovinski-racuni/eracun)
- [Porezna uprava: Fiskalizacija 2.0 i eIzvještavanje](https://porezna.gov.hr/fiskalizacija/bezgotovinski-racuni/fiskalizacija-bezgotovinskih-racuna)
- [Porezna uprava: tehničke specifikacije](https://porezna.gov.hr/fiskalizacija/bezgotovinski-racuni/bezgotovinski-racuni-novosti/o/tehnicke-specifikacije)
- [Izmjene KPD 2025. od 1. siječnja 2027., NN 119/2026](https://narodne-novine.nn.hr/eli/sluzbeni/2026/119/1423)
