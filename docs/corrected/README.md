# VELORA – školní databáze e-shopu s parfémy

Model eviduje zákazníky, sortiment, objednávky, dopravu a platby. Obsahuje **9 tabulek, 66 sloupců a 8 cizích klíčů**. Aplikační databáze VELORA 1.4.0 má 17 tabulek. Tento skript do ní neimportujte.

Zadání popisuje [TEXT.docx](TEXT.docx). Text je shodný s [originálem](../original/). K prohlížení slouží [hlavní diagram v PDF](preview/ER_diagram.pdf), [PNG](preview/ER_diagram.png) a [doplňkový přehled tabulek](preview/Prehled_tabulek.png). Přehled je samostatná ilustrace z dodaných podkladů.

## Jak číst diagram

Obdélník označuje entitu, ovál atribut a kosočtverec vztah. Podtržený atribut je primární klíč (PK). Zkratka FK označuje cizí klíč. Názvy atributů odpovídají sloupcům v SQL.

Údaj u entity říká, kolik jejích záznamů připadá na jeden záznam na druhém konci vztahu. **1** znamená právě jeden, **0,1** nejvýše jeden, **0,N** libovolný počet včetně nuly a **1,N** alespoň jeden.

| Entita | U levé entity | U pravé entity | Entita |
|---|---:|:---|---|
| Zákazník | 1 | 0,N | Objednávka |
| Způsob dopravy | 1 | 0,N | Objednávka |
| Dopravce | 1 | 0,N | Způsob dopravy |
| Objednávka | 1 | 1,N | Položka objednávky |
| Parfém | 1 | 0,N | Položka objednávky |
| Značka | 1 | 0,N | Parfém |
| Kategorie | 1 | 0,N | Parfém |
| Objednávka | 1 | 0,1 | Platba |

Všech osm FK má `NOT NULL`. Každá platba tedy patří právě jedné objednávce. Objednávka může být bez platby a `UNIQUE` na `platba.objednavka_id` brání druhé platbě. Složený unikátní klíč dovoluje každý parfém v objednávce jen jednou. Množství udává `pocet`.

**Alespoň jedna položka v objednávce** je pravidlo zadání. FK zajišťuje existenci objednávky pro každou položku. Samotné SQL dovolí uložit objednávku bez položek. Při dokončení objednávky je třeba ověřit i celkovou cenu po slevách včetně dopravy.

## Otevření a import

1. V Dia otevřete [ER_diagram.dia](ER_diagram.dia). Po přesunu objektů zkontrolujte polohu samostatných textových popisků kardinalit.
2. V MySQL Workbench otevřete [eshop_parfemy.mwb](eshop_parfemy.mwb) a diagram **VELORA - EER**.
3. Na izolované MySQL 8.4 ověřte, že schéma `eshop_parfemy_skola` neexistuje. V klientu se zastavením při první chybě spusťte [eshop_parfemy_SQL.sql](eshop_parfemy_SQL.sql) jako celek. V příkazové řádce MySQL lze použít `mysql -u UZIVATEL -p < eshop_parfemy_SQL.sql` z adresáře se skriptem v cmd.exe. Nepoužívejte `--force`. Pokud vytvoření schématu selže, nepokračujte.

## Opravy a ověření

- **Dia** – v originálu mělo 31 spojnic připojený jen jeden konec a 22 ani jeden. Nové rozložení sjednocuje koncovou konvenci a připouští značku i kategorii bez parfémů. Všech 82 spojnic má oba konce připojené. Kontrola vykreslené geometrie nenašla křížení. Export z Dia 0.97.2 prošel vizuální kontrolou. Jednostránkové PDF obsahuje bezeztrátově vložený nativní PNG export.
- **Workbench** – ze tří diagramů zůstal jeden s devíti tabulkami. Dva neúplné diagramy obsahovaly 16 spojnic bez FK a 32 neplatných odkazů na konce. Každá z osmi výsledných spojnic odkazuje na správný FK a obě tabulky. U platby je `many=0`. Hodnota `referencedMandatory=1` odpovídá povinnému odkazu na rodiče u všech FK. Pouze vazba položky na objednávku má také `mandatory=1` podle zadání. Význam příznaků vychází z [editoru vztahů Workbench](https://github.com/mysql/mysql-workbench/blob/8.0/plugins/db.mysql.editors/backend/mysql_relationship_editor.cpp).
- **SQL** – skript zakládá samostatné schéma, nic nemaže a dodržuje pořadí závislostí bez vypínání kontrol. Definice tabulek a původní data zůstaly zachovány. S MWB souhlasí typy, povinnost sloupců, klíče, akce FK a 23 indexů včetně 9 primárních a 7 dalších unikátních. Všech 27 podmínek `CHECK` je pouze v SQL. Pro vytvoření databáze s daty a kontrolami použijte dodaný skript.
- **Rozsah testů** – kontrola archivu MWB, vnitřní databáze a odkazů XML prošla. Workbench nebyl dostupný, proto zbývá otevření a vizuální kontrola EER.
- **Nativní import do MySQL 8.4.2** – v novém izolovaném schématu proběhl bez chyb a varování. Databáze obsahovala 9 tabulek, 66 sloupců, 8 FK, 27 aktivních podmínek `CHECK` a 102 řádků bez osiřelých odkazů. Součty všech 12 objednávek včetně dopravy a slev souhlasily s částkami plateb. MySQL dovolila objednávku bez platby a odmítla druhou platbu, prázdný odkaz na objednávku, odkaz na neexistující objednávku i nulový počet kusů.
