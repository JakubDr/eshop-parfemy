# Ilustrační produktové obrázky VELORA

Produktové vizualizace i oba bannery byly vytvořeny pomocí AI a jsou ilustrační.

Frontend 1.2.0 používá dodanou složku `frontend/public/velora/`. Komponenta
`ProductImage` při sestavení importuje `products.json` a vyhledává podle
`parfem_id`. Ceny, dostupnost a názvy v rozhraní poskytuje API.

- `cards/<id>.webp` má 400 × 400 px. Používá se na kartách a u položek nákupů.
- `products/<id>.webp` má 960 × 960 px pro detail a zvětšení. Karty jej mohou
  vybrat přes `srcset` na displejích s vysokou hustotou pixelů.
- Chybějící ID nebo chyba načtení vrátí SVG podle `src/productVisuals.ts`.
- Kampaň pro ID 1 používá `hero.webp` (2172 × 724) a do šířky 700 px
  `hero-mobile.webp` (940 × 724). Při nedostupnosti vůně se vybere jiná
  skladová položka bez kampaně Dior. Bez takové položky se banner skryje.

| ID | Značka | Vůně | Koncentrace | ml |
|---:|---|---|---|---:|
| 1 | Dior | Sauvage Eau de Parfum | EDP | 100 |
| 2 | Dior | Dior Homme Intense | EDP | 100 |
| 3 | Chanel | Bleu de Chanel | EDP | 100 |
| 4 | Chanel | Coco Mademoiselle | EDP | 100 |
| 5 | Valentino | Uomo Born in Roma Intense | EDP | 100 |
| 6 | Valentino | Donna Born in Roma | EDP | 100 |
| 7 | Giorgio Armani | Acqua di Giò Profondo | EDP | 100 |
| 8 | Giorgio Armani | My Way | EDP | 90 |
| 9 | Versace | Dylan Blue | EDT | 100 |
| 10 | Versace | Bright Crystal | EDT | 90 |
| 11 | Yves Saint Laurent | Y Eau de Parfum | EDP | 100 |
| 12 | Yves Saint Laurent | Libre | EDP | 90 |
| 13 | Rabanne | 1 Million Parfum | Parfum | 100 |
| 14 | Rabanne | Fame | EDP | 80 |
| 15 | Hugo Boss | Bottled Elixir | Parfum | 100 |
| 16 | Hugo Boss | The Scent | EDT | 100 |
| 17 | Chanel | Paris–Édimbourg | EDT | 125 |
| 18 | Dior | Oud Ispahan | EDP | 125 |
| 19 | Giorgio Armani | Stronger With You Intensely | EDP | 100 |
| 20 | Versace | Eros | EDT | 100 |

## Výměna a kontrola

Aktualizujte odpovídající dvojici čtvercových WebP a záznam v mapě. Zachovejte
volný okraj kolem celého flakonu a ověřte práva k použití podkladů.
V kořeni projektu spusťte `node --test frontend/tests/product-images.test.mjs`.
Test porovná varianty se školním SQL souborem a ověří hlavičky dodaného formátu VP8.
Poté znovu sestavte frontend a v prohlížeči ověřte dekódování i kompozici.

## Písma

Lokální variabilní WOFF2 v `frontend/public/fonts/` pocházejí z balíčků
`@fontsource-variable/playfair-display` 5.3.1 a `@fontsource-variable/manrope`
5.3.2. Každá složka obsahuje licenci SIL OFL a sady Latin a Latin Extended.
Rozsahy znaků v `styles.css` odpovídají distribuovaným sadám.
