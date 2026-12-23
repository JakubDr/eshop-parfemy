# Kontrolní seznam VELORA 1.4.0 – nasazeno

Stav k 23. 12. 2026 podle [provozního záznamu](deployment.md) a [kontroly dat](migrations.md).
[Zkouška](TESTING-V1.4.0.md) · [Plán aktualizace a návratu](RELEASE-V1.4.0.md)

## Před GitHub Release

- [x] Frontend, npm lock, QA a OpenAPI 1.4.0.
- [x] SQLite 243, MySQL 28, Playwright 76 a podmnožina 65 bez pošty,
  sestavení, typy QA, obrázky 2/2, mobil a desktop.
- [x] Obnova do samostatné DB na 0003 i 0005, migrace a kontrola ORM.
- [x] Kontrola změn vůči main, artefakty mimo Git, originály i staré revize zachovány.
- [x] Předlohy expirace a sond mimo aktivní overlay. Zálohování beze změny.
- [x] Čistý strom a revize cílového commitu, úspěšné CI včetně Pythonu 3.12.
- [x] Sestavení obou produkčních obrazů, kontrola manifestů a konfigurace,
  start bez práv roota, sedm párů šablon, Nginx, cache a sondy.
- [x] Souhlas člověka s publikací a jednotlivými git operacemi.
- [x] Tag, release, CI a digesty spuštěných obrazů z GHCR.

## Před migrací a otevřením provozu

- [x] Samostatné schválení overlaye, okna a rollbacku. Potvrdit správce,
  cílovou DB, namespace, PVC, revize a serverový diff.
- [x] HTTPS, přesměrování, ověření důvěryhodné proxy, síťových politik,
  zpracování klientské IP a shody podpisového klíče.
- [x] Vypnutá pošta a pracovník, shodná volba simulace.
- [x] Uzavřít vstup, zastavit staré verze a zápisy. Čerstvá záloha a ověřená
  obnova na oddělené instanci. Porovnat skutečná data a vztahy.
- [x] Jediná migrace bez automatických opakování. Kontrola po 0004 i 0005.
- [x] Obě API a webové repliky 1.4.0, verze OpenAPI, katalog, odmítnutí
  anonymní administrace, vynucení Secure a cache nového buildu.
- [x] Ověřit počet expirací bez zápisů. Po schválení aktivovat jediný plánovač
  a monitorovat. Nerozběhnout staré verze souběžně.
- [x] Zaznamenat čas, výsledky, odchylky a rozhodnutí o převzetí či návratu.
  Při částečném DDL ani po nových zápisech nevracet slepě starou zálohu.

## Neověřené v produkci

- [ ] Globální protokoly školy a chování dříve otevřené karty 1.3.0.
- [ ] Vydání skutečných hostovských cookies, nákup, změna hesla a zásah
  do zásob. Testy se zápisem proběhly pouze izolovaně.
