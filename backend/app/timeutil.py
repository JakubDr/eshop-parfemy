"""
Práce s časem.

MySQL `DATETIME` (na rozdíl od `TIMESTAMP`) NEUKLÁDÁ časovou pásmo – hodnota
se uloží přesně taková, jaká přijde. Proto všude zapisujeme NAIVNÍ UTC
(standardní konvence pro DATETIME sloupce). Kdybychom poslali TZ-aware
datetime, PyMySQL by ho poslal s příponou `+00:00` a MySQL by ho ve strict
režimu odmítl / zkrátil. SQLite má stejnou nevýhodu – naivní UTC je tudíž
jednoznačná volba pro obě databáze.

Serverové defaulty (`CURRENT_TIMESTAMP`) u MySQL závisí na časovém pásmu
relace – to je známá vlastnost schématu z dumpu; vlastní zápisy tím řízené
jsou a jednotné.
"""
from datetime import datetime, timezone


def utc_now_naive() -> datetime:
    """Aktuální čas v UTC BEZ časového pásma – vhodné pro MySQL DATETIME."""
    return datetime.now(timezone.utc).replace(tzinfo=None)
