# Produktové fotografie – VELORA (očekávaný seznam souborů)

Zdroj dat: školní dump `db/initdb/01-eshop_parfemy.sql` (20 parfémů). Klíčem je
`parfem_id` z databáze. Fotografie se vkládají do
`frontend/src/assets/products/` – komponenta `ProductImage` je načte přes
`import.meta.glob`, **bez jakékoli změny kódu**. Dokud soubor chybí, kreslí se
dekorativní SVG flakon (`FlaconScene`) s tvarem a paletou podle
`frontend/src/productVisuals.ts`.

Pravidla vložení (formát, licence, alt) viz `frontend/src/assets/products/README.md`.

| ID | Značka | Název vůně | Očekávaný soubor | SVG tvar + paleta | Stav |
|---:|---|---|---|---|---|
| 1 | Dior | Sauvage Eau de Parfum | `1-dior-sauvage-edp.webp` | sloupek · noir | chybí (kreslí se SVG) |
| 2 | Dior | Dior Homme Intense | `2-dior-homme-intense.webp` | kulatý · jantar | chybí (kreslí se SVG) |
| 3 | Chanel | Bleu de Chanel | `3-chanel-bleu-de-chanel.webp` | sloupek · azur | chybí (kreslí se SVG) |
| 4 | Chanel | Coco Mademoiselle | `4-chanel-coco-mademoiselle.webp` | čtverec · růžová | chybí (kreslí se SVG) |
| 5 | Valentino | Uomo Born in Roma Intense | `5-valentino-uomo-born-in-roma-intense.webp` | sudý · jantar | chybí (kreslí se SVG) |
| 6 | Valentino | Donna Born in Roma | `6-valentino-donna-born-in-roma.webp` | kulatý · růžová | chybí (kreslí se SVG) |
| 7 | Giorgio Armani | Acqua di Giò Profondo | `7-armani-acqua-di-gio-profond.webp` | kulatý · azur | chybí (kreslí se SVG) |
| 8 | Giorgio Armani | My Way | `8-armani-my-way.webp` | klenba · růžová | chybí (kreslí se SVG) |
| 9 | Versace | Dylan Blue | `9-versace-dylan-blue.webp` | sloupek · azur | chybí (kreslí se SVG) |
| 10 | Versace | Bright Crystal | `10-versace-bright-crystal.webp` | kulatý · krystal | chybí (kreslí se SVG) |
| 11 | Yves Saint Laurent | Y Eau de Parfum | `11-ysl-y-eau-de-parfum.webp` | sloupek · noir | chybí (kreslí se SVG) |
| 12 | Yves Saint Laurent | Libre | `12-ysl-libre.webp` | čtverec · šampaň | chybí (kreslí se SVG) |
| 13 | Rabanne | 1 Million Parfum | `13-rabanne-1-million-parfum.webp` | sudý · jantar | chybí (kreslí se SVG) |
| 14 | Rabanne | Fame | `14-rabanne-fame.webp` | kapka · růžová | chybí (kreslí se SVG) |
| 15 | Hugo Boss | Bottled Elixir | `15-hugo-boss-bottled-elixir.webp` | kulatý · jantar | chybí (kreslí se SVG) |
| 16 | Hugo Boss | The Scent | `16-hugo-boss-the-scent.webp` | oválný · noir | chybí (kreslí se SVG) |
| 17 | Chanel | Paris–Édimbourg | `17-chanel-paris-edimbourg.webp` | čtverec · krystal | chybí (kreslí se SVG) |
| 18 | Dior | Oud Ispahan | `18-dior-oud-ispahan.webp` | kapka · oud | chybí (kreslí se SVG) |
| 19 | Giorgio Armani | Stronger With You Intensely | `19-armani-stronger-with-you-intensely.webp` | sudý · jantar | chybí (kreslí se SVG) |
| 20 | Versace | Eros | `20-versace-eros.webp` | šestiúhelík · azur | chybí (kreslí se SVG) |

## Poznámky ke stavu
- **20/20 chybí** – složka `frontend/src/assets/products/` obsahuje jen `README.md`.
- Jakmile fotografie přibude, mění se stav na „vloženo“ a kresba flakonu se
  automaticky nahradí fotkou (záloha: pokud je soubor poškozený, komponenta se
  vrací ke SVG).
- Pro nový parfém bez mapování se tvar i paleta odvodí deterministicky z ID
  (`visualFor`) a očekává se soubor `<id>-produkt.webp`.
- Přípony: `webp` (preferováno) · `avif` · `png` · `jpg` · `jpeg` · `svg`.
- Po vložení souborů je třeba restartovat `npm run dev` / znovu `npm run build`
  (glob se vyhodnocuje při buildu).
