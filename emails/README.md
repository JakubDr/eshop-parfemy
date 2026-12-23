# Transakční e-maily VELORA

Sedm českých dvojic HTML a TXT obsluhuje `backend/app/mail.py`.
Patří sem registrace, přijetí objednávky, potvrzení simulace, odeslání,
storno, obnova hesla a upozornění na změnu hesla.
[Provozní pokyny a omezení](../docs/SECURITY-V1.4.0.md) platí pro vývojovou větev 1.4.0.

## Náhled bez doručování

Z kořene repozitáře spusťte
`backend\.venv\Scripts\python.exe -m http.server 5174 --bind 127.0.0.1 --directory emails`.
Otevřete `http://127.0.0.1:5174/` a vyzkoušejte šířky 600 a 390 px.
Náhled používá pouze syntetické hodnoty. Tlačítko obnovy nemá skutečný
resetovací údaj. Index ani zprávy nepatří do veřejných souborů frontendu.

## Zpracování

- Předmět vychází z prvního řádku TXT s označením `PREDMET`, druhý řádek
  `PREVIEW` slouží náhledu. HTML obsahuje vlastní skrytý úvod.
- Hodnoty `{{ nazev }}` se do HTML vkládají escapované právě jednou.
  Položky jsou mezi `<!-- BEGIN POLOZKY -->` a `<!-- END POLOZKY -->`,
  v TXT mezi `# BEGIN POLOZKY` a `# END POLOZKY`.
- V izolovaném testu nastavte `MAIL_MODE=test` nebo `local` a veřejný původ
  na loopback. V samostatné relaci po potvrzení akce volejte
  `zpracuj(session, schranka)` z `app.mail` do návratu False. Schránka je
  prázdný seznam v paměti. Zprávy do něj přibývají jako EmailMessage.
  Nikdy nevypisujte obsah zpráv, odkazy ani přístupové údaje do logů.
- Test `backend/tests/test_security_v140.py` kontroluje obě varianty,
  opakování, výpadek, izolaci režimů a odkazy. Produkční API nemá endpoint
  pro čtení schránky nebo náhled.
