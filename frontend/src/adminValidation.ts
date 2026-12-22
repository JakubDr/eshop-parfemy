export function chybyProduktu(nazev: string, cena: string, objem: string, zasoba?: string) {
  const chyby: Record<string, string> = {};
  if (nazev.trim().length < 2) chyby.nazev = "Zadejte alespoň dva znaky.";
  const castka = Number(cena.replace(",", "."));
  if (!/^\d+([.,]\d{1,2})?$/.test(cena.trim()) || castka <= 0 || castka > 999999) {
    chyby.cena = "Zadejte 0,01 až 999 999 Kč s nejvýše dvěma desetinnými místy.";
  }
  const ml = Number(objem.replace(",", "."));
  if (!/^\d+([.,]\d)?$/.test(objem.trim()) || ml <= 0 || ml > 2000) {
    chyby.objem = "Zadejte 0,1 až 2 000 ml s nejvýše jedním desetinným místem.";
  }
  if (zasoba !== undefined && (!/^\d+$/.test(zasoba.trim()) || Number(zasoba) > 30000)) {
    chyby.pocetniZasoba = "Zadejte celé číslo od 0 do 30 000.";
  }
  return chyby;
}
