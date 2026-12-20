/**
 * Ceska jazyková pomůcka – správné skloňování počtu.
 *
 * Pravidlo čestiny: 1 → základní tvar, 2–4 → množné číslo, 5+ → 2. stupeň
 * (např. 1 kus / 2 kusy / 5 kusů). Používáme ji všude, kde v UI vypisujeme
 * počet – aby se nikdy neobjevilo „1 kusů“ nebo „2 parfémů“.
 */

/** Vráti text „<počet> <skloňovaný tvar>“ podle pravidla 1 / 2–4 / 5+. */
export function cetnost(pocet: number, jedna: string, dve_ctyri: string, pet_a_vic: string): string {
  const n = Math.abs(pocet);
  const tvar = n === 1 ? jedna : n >= 2 && n <= 4 ? dve_ctyri : pet_a_vic;
  return `${pocet} ${tvar}`;
}

/** Odhad dodání v dnech skloňovaný („~1 den“, „~2 dny“, „~5 dní“). */
export function odhadDodani(dni: number): string {
  return `~${cetnost(dni, "den", "dny", "dní")}`;
}
