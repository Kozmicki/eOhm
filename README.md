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
