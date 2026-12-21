---
name: VELORA – produktové fotografie
description: Postup vkládání skutečných fotek produktů do VELORA (názvy souborů, import.meta.glob, rebuild, aktualizace docs/PRODUCT_IMAGES.md) bez zásahu do databáze
---

# VELORA – produktové fotografie

Systém je připraven na fotografie **bez změny kódu i schématu**: komponenta
`frontend/src/components/ProductImage.tsx` načítá `import.meta.glob` nad
`frontend/src/assets/products/` a podle úvodního čísla souboru (`parfem_id`)
použije fotku; jinak kreslí dekorativní SVG (`FlaconScene.tsx` +
`productVisuals.ts`).

## Název souboru
`<parfem_id>-<znacka>-<nazev>.webp` – rozhodující je **úvodní číslo + pomlčka**.
Kompletní seznam očekávaných názvů (20 produktů): `docs/PRODUCT_IMAGES.md`.
Přípony: `webp` (preferováno) · `avif` · `png` · `jpg` · `jpeg` · `svg`.
Pravidla (formát 4:5, licence, zákaz hotlinkingu a cizích log) viz
`frontend/src/assets/products/README.md`.

## Postup po vložení fotek
1. Zkopíruj soubory do `frontend/src/assets/products/` (bez podadresářů).
2. Zkontroluj jména proti `docs/PRODUCT_IMAGES.md` (ID musí sedět na produkt z dumpu).
3. `cd frontend` → `cmd /c "npm run build"` – glob se vyhodnocuje při buildu
   (dev/server restart je nutné u `npm run dev`).
4. Ověř v prohlížeči (Playwright): karta/detail produktu zobrazí `<img>` místo SVG
   (např. `document.querySelector('.card__media img')`), žádná rozbitá jména.
5. Aktualizuj sloupec „Stav“ v `docs/PRODUCT_IMAGES.md` (chybí → vloženo) a
   záznam v `docs/WORK_PROGRESS.md`.
6. Screenshoty důkazu do `artifacts/` (nekommitovat).

## Kdy zasáhnout do kódu
Jen pokud chceš změnit poměr stran, objekt fit nebo chování zálohy – vše v
`ProductImage.tsx` / `styles.css`. **Nikdy nepřidávej tabulku `parfem_foto`**
bez předchozí dohody – databázová nadstavba fotek (Alembic revize, nahrávání,
ořezávání) patří do fáze 1.2.0 podle `docs/ROADMAP.md` a vyžaduje souhlas člověka.

## Zadání pro fotografa
- 20 fotek, výška na výšku, pozadí neutrální (mírně teplá šedá sedí paletě),
  flakon uprostřed, bez textu a watermarků.
- Licence musí dovolovat školní demo (CC0/CC-BY s atribucí v commitu).
- Dodávat jako `<id>-<znacka>-<nazev>.webp` (viz seznam v docs).
