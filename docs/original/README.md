# Slozka `docs/original/` – archiv skolnich podkladu

Sem byly **zkopirovány** (ne presunuty!) vsechny 4 puvodni soubory ze skoly
`C:\Users\x\AI-Work\JinyProjekt\drastik\project\`. Puvodni slozka zustala
nedotcena (precteno jen pro ucely auditu).

| Soubor | Vyznam | SHA-256 (2026-12-19) |
|---|---|---|
| `eshop_parfemy_SQL.sql` | schema + vzorova data (mysqldump, MySQL 8.0.46) | `8E68E17F012AAFCD983CC12CE2C0F5B4E81F83D86435F89B5CD4E848EDC0ACCF` |
| `eshop_parfemy.mwb` | model MySQL Workbench (9 tabulek, 8 FK, 0 CHECK) | `0A44E3C9F2605EB669CBC9D6745B99567B8B5BC49F0757452DDE9474C6243ED7` |
| `ER_diagram.dia` | konceptualni ER diagram (Dia; semantika OK, vazby caru castecne rozbité) | `CB4C824F312394F8AF5E89B7F9A4D567A96A87A2A4F39C7FCB72485CE49FC529` |
| `TEXT.docx` | skolni pisemna dokumentace (autor Jakub, 2026-11-29) | `98D32D5437083DB9806A1B6056CA027B08A1303C2BF4B233EEE2D8418C050736` |

Overeni shody kopii s originals (musi byt totozne):

```powershell
Get-FileHash -Algorithm SHA256 .\docs\original\*
Get-FileHash -Algorithm SHA256 C:\Users\x\AI-Work\JinyProjekt\drastik\project\*
```

Puvodni soubory **neupravovat, nepresouvat** – jsou to podklady odevzdane skole.
