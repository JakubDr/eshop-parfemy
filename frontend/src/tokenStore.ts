/**
 * Jedine misto, kde byva JWT token.
 *
 * Bezpecnostni kompromis (vedome rozhodnuti):
 *  - Hlavni zdroj je PROMENNA V PAMETI (memoryToken) – zustava platna po celou
 *    dobu zivosti nastroje.
 *  - Navic ji drzim v `sessionStorage`, aby POCETNI RESET (F5) nezpusobil, ze
 *    uzivatel vypadne z prihlaseni – to by u prezentovatelneho e-shopu bylo
 *    nemile. `sessionStorage` ale pri zavreni karty/zobrazeni samovolne vymizi,
 *    na rozdil od `localStorage` tak token prezije jen tuto relaci.
 *  - Rozhodne nepouzivame cookie s tokenem (CSRF) ani dlouhodoby localStorage.
 *
 * `try/catch` kolem pristupu je protoze nektere prohlizece (neprizpusobive
 * rezimy) pristup do sessionStorage hazi vyjimkou – aplikace pak nesmi spadnout.
 */
const TOKEN_KEY = "eshop.auth.token";

function readSession(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

let memoryToken: string | null = readSession();

export function getToken(): string | null {
  return memoryToken;
}

export function setToken(token: string): void {
  memoryToken = token;
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* pamet zustava platna – ulozeni selhalo, ale to nas nezastavi */
  }
}

export function clearToken(): void {
  memoryToken = null;
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* nic – token je stejně pryč */
  }
}
