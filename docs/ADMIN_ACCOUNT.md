# VELORA – založení prvního správce

Postup je určen pro pozdější schválenou operaci správce prostředí. Podle záznamu 1.3.0
z 22. 12. nebyl při kontrole aktivní správce a žádný se nezakládal.
V 8F se produkce nekontrolovala. Před založením ověřte pouze existenci
aktivního správce, kontext, schéma a [identitu obrazu](deployment.md).
Zajistěte, že žádný další správce účet současně nezakládá.

1. Předem ověřte, že účet dosud není zřízen, kdo bude jeho vlastníkem a že máte
   schválený přístup ke správnému prostředí. Modul může přidat i dalšího správce,
   sám nehlídá počet správců. Pokud již účet existuje, nejprve ověřte jeho vlastníka.
2. V autorizované konzoli otevřete interaktivní terminál s TTY v jedné běžící
   instanci backendu VELORA. Podle projektové dokumentace je školní namespace
   `hodiny`, pracovní adresář obrazu `/app`. Ověřte identitu aplikace a cílové DB
   bez výpisu proměnných prostředí. Použijte běžnou konfiguraci backendu.
   Při nejasnostech nepokračujte. Neotvírejte terminál se záznamem vstupu.
3. Spusťte jednou z `/app` tento příkaz.

   `python -m app.cli_create_admin`

4. Zadejte nový osobní e-mail správce (nejvýše 120 znaků), jméno a příjmení
   (každé 2 až 50 znaků). Použijte dosud nepoužitou adresu. Skript může
   připojit správce k aktivnímu profilu stejného e-mailu bez účtu včetně jeho
   objednávek. Při pochybnosti operaci před potvrzením přerušte pomocí Ctrl+C.
5. Zadejte dvakrát stejné unikátní heslo ze správce hesel. Doporučeno alespoň
   20 znaků, CLI přijímá 10 až 128 znaků včetně písmene a číslice. Vstup musí
   zůstat skrytý. Při varování o zobrazování hesla skončete. Heslo nepatří
   do příkazu, souboru, chatu, historie, roury ani do protokolu.
6. Očekávejte návratový kód 0 a potvrzení s ID účtu a profilu. Při existujícím
   účtu nebo neaktivním profilu skript skončí bez povýšení účtu. Při chybě
   ověřte stav před dalším pokusem. Neměňte role ručně přes SQL.
7. V nové soukromé relaci přes HTTPS otevřete VELORU, přihlaste se, přejděte na
   `/admin/prehled` a ověřte načtení přehledu a vlastního profilu bez možnosti
   deaktivace. Odhlaste se a zavřete terminál. Do provozního záznamu uložte
   pouze čas, odpovědnou osobu, ID účtu a výsledek.

Registrace na webu vytváří výhradně zákazníka. CLI neslouží k obnově hesla.
Před vydáním ověřte v rámci schválené provozní kontroly také shodný trvalý
podpisový klíč všech instancí, aniž byste vypisovali jeho hodnotu.
