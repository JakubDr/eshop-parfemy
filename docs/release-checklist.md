# Kontrolní seznam VELORA 1.4.0 – připravuje se

Zaškrtnuté body platí pro místní ověření 23. 12. 2026.
[Zkouška](TESTING-V1.4.0.md) · [Plán aktualizace a návratu](RELEASE-V1.4.0.md)

## Před GitHub Release

- [x] Frontend, npm lock, QA a OpenAPI 1.4.0.
- [x] SQLite 243, MySQL 28, Playwright 76 a podmnožina 65 bez pošty,
  sestavení, typy QA, obrázky 2/2, mobil a desktop.
- [x] Obnova do samostatné DB na 0003 i 0005, migrace a kontrola ORM.
- [x] Kontrola změn vůči main, artefakty mimo Git, originály i staré revize zachovány.
- [x] Předlohy expirace a sond mimo aktivní overlay. Zálohování beze změny.
- [ ] Čistý strom a revize cílového commitu, úspěšné CI včetně Pythonu 3.12.
- [ ] Sestavení obou produkčních obrazů, kontrola vrstev a tajných údajů,
  start bez práv roota, sedm párů šablon, Nginx, cache a sondy.
- [ ] Souhlas člověka s publikací a jednotlivými git operacemi.
- [ ] Po vydání doložit tag, release, CI, obě verze v GHCR a jejich digesty.

## Před migrací a otevřením provozu

- [ ] Samostatné schválení overlaye, okna a rollbacku. Potvrdit správce,
  cílovou DB, namespace, PVC, revize a serverový diff.
- [ ] HTTPS a přesměrování, hlavičky důvěryhodných proxy, síťové politiky,
  efektivní IP pro limity, ochrana protokolů, společný klíč a UTC.
- [ ] Vypnutá pošta a pracovník, žádné SMTP údaje, shodná volba simulace.
- [ ] Uzavřít vstup, zastavit staré verze a zápisy. Čerstvá záloha a ověřená
  obnova na oddělené instanci. Porovnat skutečná data a vztahy.
- [ ] Jediná migrace bez automatických opakování. Kontrola po 0004 i 0005.
- [ ] Obě API a webové repliky 1.4.0, verze OpenAPI, katalog, odmítnutí
  anonymní administrace, správné cookies a obnovení staré karty.
- [ ] Ověřit počet expirací bez zápisů. Po schválení aktivovat jediný plánovač
  a monitorovat. Nerozběhnout staré verze souběžně.
- [ ] Zaznamenat čas, výsledky, odchylky a rozhodnutí o převzetí či návratu.
  Při částečném DDL ani po nových zápisech nevracet slepě starou zálohu.
