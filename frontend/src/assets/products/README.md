# Produktové fotografie – VELORA

Sem fotograf vloží **skutečné fotografie** produktů. Složka je dnes prázdná
(záměrně – fotografie zatím nejsou), proto se všude kreslí elegantní SVG
ilustrace flakonu. Až fotografie přibude, objeví se automaticky, **bez změny
kódu** (komponenta `ProductImage` používá `import.meta.glob`).

## Název souboru
`<parfem_id>-<znacka>-<nazev>.webp` – např. `1-dior-sauvage-edp.webp`.
Rozhodující je **úvodní číslo** (= `parfem_id` z databáze) a pomlčka. Přípona:
preferován **WebP**, povoleny též `avif png jpg jpeg svg`.

Kompletní seznam očekávaných názvů je v `docs/PRODUCT_IMAGES.md` a v datech
`frontend/src/productVisuals.ts` (`VISUAL_BY_ID[*].image`).

## Pravidla
- Formát na výšku, poměr stran cca **4 : 5** (kompresuje se na plochu karty).
- Doplnit **popisek / alt** – komponenta ho generuje z názvu a značky.
- Fotky nesmí obsahovat cizí loga ani watermarky obchodů; nepoužívat
  hotlinking. Licence musí dovolovat školní demo.
- Po vložení stačí restartovat `npm run dev` (glob se vyhodnocuje při buildu).

## Poznámka
Dokud fotografie nejsou, ilustrace **nejsou** prezentovány jako skutečné
výrobky – jsou jasně dekorativní.
