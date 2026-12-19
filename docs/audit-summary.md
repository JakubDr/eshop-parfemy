# Shrnuti auditu puvodniho projektu (pro zrychleni kontextu)

Podrobny audit probehl v predchozi fazi (read-only, strojně parsenovane XML z
.mwb/.dia/.docx). Zde jen to nejdulezitejsi, co ovlivnuje vyvoj.

## Stav puvodniho projektu
- 4 soubory: SQL dump, MWB model, DIA diagram, DOCX dokumentace. Zadny kod, zadny Git.
- Dump: MySQL 8.0.46, schema `eshop_parfemy`, utf8mb4_0900_ai_ci, 9 tabulek,
  66 sloupcu, 8 FK, 27 CHECK, 23 indexu, 0 triggeru/viewu.
- Data: 10 zakazniku, 20 parfemu, 12 objednavek, 24 polozek, 12 plateb,
  4 dopravcu, 6 zpusobu dopravy, 8 znacek, 6 kategorii.
- Overeno: vsech 12 souctu `celkova_cena` sedi (polozky po slevach + doprava),
  referencni integrita bez orphanu, stavy objednavek/plateb konsistentni.

## Hlavni nesrovnalosti (POTVRZENO)
| ID | Nesrovnalost | Dopad |
|---|---|---|
| N1 | MWB model neobsahuje 27 CHECK omezeni (dump ano) | pri Synchronizaci modelu by CHECK zmizely |
| N2/N3 | DIA: 43/66 atributu a 4/8 vztahu nema napojeni carou | diagram nelze strojove pouzit |
| N5 | dump obsahuje `DROP TABLE IF EXISTS` | smazi data pri omylem importu na zivou DB |
| N6 | collation `_0900_ai_ci` vyzaduje MySQL >= 8.0 | import na 5.7/MariaDB selze |
| N7 | atribut `urceni` je na kategorii, ne na parfému | designova slabinu pro pozdejsi filtry |
| N8 | `celkova_cena` nema vazbu na polozky (bez triggeru) | hlida ji pouze aplikacni vrstva |
| N9 | `skladem` je staticky counter, chybi ledger pohybu | pro e-shop klicova functionalni mezera |
| N10 | email/psc/telefon maji jen `char_length` validaci | formatni validace musi byt v backendu |
| N13 | DOCX nepopisuje indexy/CHECK/UNIQUE | dokumentace za schema zaostava |

## Co chybi pro realny e-shop (ne chyby puvodniho zadani)
ucty/role, hesla, skladovy ledger, historie stavu objednavek, obrazky
produktu, vice dorucovacich adres, recenze, kosik, kupony, audit log.

## Rozhodnuti teto faze
- Puvodni schema se **menit nebude** – pouzije se presne tak, jak je (dump se
  pouzije pouze pri inicializaci prazdneho Docker volumu).
- Zmeny schématu az pozdeji prostrednictvim Alembic migraci.
- Zalohovane kopie originalu + jejich SHA-256 viz `docs/original/README.md`.
