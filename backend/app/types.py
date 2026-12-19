"""
Typy sloupců, ktere drzi fyickou podobu MySQL (UNSIGNED, TINYINT, YEAR, CHAR)
a Zarazen jsou prenosne i pro SQLite – diky `with_variant` se na SQLite pouzije
jednoduchy ekvivalent, takze testy logiky mohou bezet i bez MySQL.

Pomucka pro začátecnika: dump pouziva napr. `smallint unsigned` – to SQLAlchemy
bez pomocnych typu by na MySQL vytvoril jako signed `SMALLINT` (rozdil by se od
dumpu). Pomoci `with_variant` rekeme: "na MySQL chci MySQL SMALLINT UNSIGNED,
na jinych databazich staci obytecny SmallInteger".
"""
from sqlalchemy import BigInteger, Integer, SmallInteger, String
from sqlalchemy.dialects import mysql

# === cela cisla pro PK/FK (dump: INT/BIGINT/SMALLINT UNSIGNED) =================
IntUnsigned = Integer().with_variant(mysql.INTEGER(unsigned=True), "mysql")
SmallIntUnsigned = SmallInteger().with_variant(mysql.SMALLINT(unsigned=True), "mysql")
BigIntUnsigned = BigInteger().with_variant(mysql.BIGINT(unsigned=True), "mysql")

# === tinyint jako 0/1 příznak (dump: `tinyint NOT NULL DEFAULT '1'`) ==========
TinyInt = SmallInteger().with_variant(mysql.TINYINT(), "mysql")
TinyIntUnsigned = SmallInteger().with_variant(mysql.TINYINT(unsigned=True), "mysql")

# === rok_zalozeni (dump: `year`) ==============================================
Year = SmallInteger().with_variant(mysql.YEAR(), "mysql")


def char_type(length: int):
    """dump: `char(2)` – oproti VARCHAR je CHAR na MySQL doplnuje na delku;
    SQLite rozdil neřeší, proto varianta na běžný String."""
    return String(length).with_variant(mysql.CHAR(length), "mysql")
