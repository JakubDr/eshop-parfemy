# E-mailové šablony VELORA (fáze 8A)

Šest českých HTML šablon s textovými alternativami pro budoucí oznamování
zákazníkům. **Jde pouze o designový návrh školního projektu** – aplikace
žádné e-maily neodesílá, SMTP není nastavené ani se nechystá.

## Pevná pravidla

- **Žádné skutečné odesílání** – žádný SMTP klient, žádné webhooky, žádný
  pokus o doručení. Šablony slouží jen k lokálnímu náhledu.
- **Žádné skutečné tokeny** – `{{ token }}` v šabloně je zástupný placeholder.
  Skutečný resetovací token nikdy nesmí skončit v repozitáři ani v náhledu.
- **Pouze syntetická data** – jména, objednávky, ceny i odkazy v náhledu jsou
  vymyšlené (`{{ ... }}` tokeny se dosazují až v prohlížeči).
- **Bezpečné escapování** – všechny dynamické hodnoty se musí escapovat před
  vložením do HTML (`escapeHtml` v náhledu demonstruje princip; produkční
  renderer musí použít auto-escaping šablonovací knihovny, např. Jinja2).
  Do `{{ ... }}` nikdy nevkládat hotové HTML.
- **Poctivost dema** – každá šablona nese pruh „ŠKOLNÍ DEMO – TENTO E-MAIL
  SE NEROZESÍLÁ“ a texty netvrdí nic, co aplikace nedělá (žádná skutečná
  platba, žádné ověření adresy).

## Struktura

| Soubor | Účel |
|---|---|
| `potvrzeni-registrace.html` / `.txt` | Přivítání po založení účtu |
| `prijeti-objednavky.html` / `.txt` | Potvrzení přijetí objednávky se seznamem zboží |
| `potvrzeni-demonstracni-platby.html` / `.txt` | Potvrzení *simulované* platby (školní demo) |
| `odeslani-objednavky.html` / `.txt` | Informace o odeslání a odhadu doručení |
| `storno-objednavky.html` / `.txt` | Potvrzení storna a vrácení zboží do skladu |
| `obnova-hesla.html` / `.txt` | Žádost o obnovu hesla (návrh – token je zástupný) |
| `index.html` | Lokální náhled všech šablon se syntetickými daty |

Tokeny se píšou `{{ jmeno_pojmenu }}` a opakovatelný seznam zboží se obalí
markery `<!-- BEGIN POLOZKY --> … <!-- END POLOZKY -->` (v `.txt` verzi
`# BEGIN POLOZKY … # END POLOZKY`). Náhled marker nahradí opakováním řádků.

## Lokální náhled

```powershell
# z kořene repozitáře (bez instalace něčeho nového):
backend\.venv\Scripts\python.exe -m http.server 5174 --directory emails
```

Otevřít `http://localhost:5174/`. Náhled umí přepínač šířky 600 px / 390 px
(doporučeno ověřit obě). Bez serveru to nefunguje – `fetch()` přes `file://`
prohlížeč blokuje.

## Co šablony zatím řeší a co ne

- ✅ Český text, diakritika, skloňování počtů, datumy/ceny ve formátu `cs-CZ`
  (v náhledu předpřipravené řetězce – renderer musí formátovat stejně).
- ✅ Responzivita (table layout + inline styly + `@media` do 480 px).
- ✅ Identita VELORA: tmavé pozadí `#0d0d0f`, panely `#17171a`, zlato `#c9a66b`,
  serifové nadpisy (Georgia – fontový fallback, Playfair v e-mailu nejde).
- ❌ Napojení na backend (žádný trigger endpoint, žádná fronta, žádný SMTP).
- ❌ Zásilky, unsubscribe, předvolby zákazníka – mimo rozsah fáze 8A.
