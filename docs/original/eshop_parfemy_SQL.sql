CREATE DATABASE  IF NOT EXISTS `eshop_parfemy` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;
USE `eshop_parfemy`;
-- MySQL dump 10.13  Distrib 8.0.46, for Win64 (x86_64)
--
-- Host: localhost    Database: eshop_parfemy
-- ------------------------------------------------------
-- Server version	8.0.46

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `dopravce`
--

DROP TABLE IF EXISTS `dopravce`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `dopravce` (
  `dopravce_id` smallint unsigned NOT NULL AUTO_INCREMENT,
  `nazev` varchar(80) NOT NULL,
  `web` varchar(255) DEFAULT NULL,
  `telefon` varchar(25) DEFAULT NULL,
  `aktivni` tinyint NOT NULL DEFAULT '1',
  PRIMARY KEY (`dopravce_id`),
  UNIQUE KEY `uq_dopravce_nazev` (`nazev`),
  CONSTRAINT `chk_dopravce_aktivni` CHECK ((`aktivni` in (0,1))),
  CONSTRAINT `chk_dopravce_nazev` CHECK ((char_length(trim(`nazev`)) > 0))
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `dopravce`
--

LOCK TABLES `dopravce` WRITE;
/*!40000 ALTER TABLE `dopravce` DISABLE KEYS */;
INSERT INTO `dopravce` VALUES (1,'Zásilkovna','https://www.zasilkovna.cz',NULL,1),(2,'PPL','https://www.ppl.cz',NULL,1),(3,'DPD','https://www.dpd.com/cz/cs',NULL,1),(4,'Česká pošta','https://www.ceskaposta.cz',NULL,1);
/*!40000 ALTER TABLE `dopravce` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `kategorie`
--

DROP TABLE IF EXISTS `kategorie`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `kategorie` (
  `kategorie_id` smallint unsigned NOT NULL AUTO_INCREMENT,
  `nazev` varchar(60) NOT NULL,
  `urceni` enum('damska','panska','unisex','detska') NOT NULL,
  `popis` text,
  `aktivni` tinyint NOT NULL DEFAULT '1',
  PRIMARY KEY (`kategorie_id`),
  UNIQUE KEY `uq_kategorie_nazev_urceni` (`nazev`,`urceni`),
  CONSTRAINT `chk_kategorie_aktivni` CHECK ((`aktivni` in (0,1))),
  CONSTRAINT `chk_kategorie_nazev` CHECK ((char_length(trim(`nazev`)) > 0))
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `kategorie`
--

LOCK TABLES `kategorie` WRITE;
/*!40000 ALTER TABLE `kategorie` DISABLE KEYS */;
INSERT INTO `kategorie` VALUES (1,'Květinové','damska','Jemné a elegantní vůně s květinovými tóny.',1),(2,'Ovocné','damska','Sladší a svěží vůně s ovocnými akordy.',1),(3,'Dřevité','panska','Vůně s dřevitými, kořeněnými a zemitými tóny.',1),(4,'Svěží','panska','Čisté, svěží a aromatické vůně pro každodenní použití.',1),(5,'Citrusové','unisex','Univerzální vůně s citrusovými a lehkými tóny.',1),(6,'Orientální','unisex','Výrazné vůně s ambrovými, pryskyřičnými a kořeněnými tóny.',1);
/*!40000 ALTER TABLE `kategorie` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `objednavka`
--

DROP TABLE IF EXISTS `objednavka`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `objednavka` (
  `objednavka_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `zakaznik_id` int unsigned NOT NULL,
  `doprava_id` smallint unsigned NOT NULL,
  `vytvoreno` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `stav` enum('nova','zaplacena','odeslana','dorucena','stornovana') NOT NULL DEFAULT 'nova',
  `celkova_cena` decimal(10,2) NOT NULL,
  `tracking_kod` varchar(40) DEFAULT NULL,
  `dorucovaci_ulice` varchar(120) NOT NULL,
  `dorucovaci_mesto` varchar(80) NOT NULL,
  `dorucovaci_psc` varchar(10) NOT NULL,
  `dorucovaci_zeme` char(2) NOT NULL DEFAULT 'CZ',
  `poznamka` text,
  PRIMARY KEY (`objednavka_id`),
  KEY `idx_objednavka_zakaznik` (`zakaznik_id`),
  KEY `idx_objednavka_doprava` (`doprava_id`),
  CONSTRAINT `fk_objednavka_zakaznik` FOREIGN KEY (`zakaznik_id`) REFERENCES `zakaznik` (`zakaznik_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_objednavka_zpusob_dopravy` FOREIGN KEY (`doprava_id`) REFERENCES `zpusob_dopravy` (`doprava_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_objednavka_celkova_cena` CHECK ((`celkova_cena` >= 0)),
  CONSTRAINT `chk_objednavka_mesto` CHECK ((char_length(trim(`dorucovaci_mesto`)) > 0)),
  CONSTRAINT `chk_objednavka_psc` CHECK ((char_length(trim(`dorucovaci_psc`)) > 0)),
  CONSTRAINT `chk_objednavka_ulice` CHECK ((char_length(trim(`dorucovaci_ulice`)) > 0)),
  CONSTRAINT `chk_objednavka_zeme` CHECK (regexp_like(`dorucovaci_zeme`,_utf8mb4'^[A-Z]{2}$'))
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `objednavka`
--

LOCK TABLES `objednavka` WRITE;
/*!40000 ALTER TABLE `objednavka` DISABLE KEYS */;
INSERT INTO `objednavka` VALUES (1,1,3,'2026-11-02 10:15:00','dorucena',5189.00,'PPL202611020001','U Lesa 18','Olomouc','779 00','CZ','Doručeno bez komplikací.'),(2,2,1,'2026-11-04 14:20:00','dorucena',5364.50,'ZAS202611040002','Nádražní 42','Ostrava','702 00','CZ','Vyzvednuto na výdejním místě.'),(3,3,2,'2026-11-06 09:40:00','odeslana',5460.00,'ZAS202611060003','Lidická 7','Brno','602 00','CZ','Platba při převzetí.'),(4,4,5,'2026-11-08 16:05:00','zaplacena',6889.00,NULL,'Masarykova 21','Opava','746 01','CZ','Objednávka čeká na expedici.'),(5,5,6,'2026-11-10 11:30:00','dorucena',5840.00,'CP202611100005','Jiráskova 13','Praha','110 00','CZ','Doručeno do Balíkovny.'),(6,6,3,'2026-11-12 13:15:00','odeslana',5359.50,'PPL202611120006','Komenského 5','Plzeň','301 00','CZ','Zásilka je na cestě.'),(7,7,1,'2026-11-14 08:55:00','zaplacena',5149.00,NULL,'Palackého 11','Zlín','760 01','CZ','Objednávka zaplacena online.'),(8,8,4,'2026-11-16 12:45:00','dorucena',6229.00,'PPL202611160008','Smetanova 16','Liberec','460 01','CZ','Doručeno do samoobslužného boxu.'),(9,9,2,'2026-11-28 15:10:00','nova',5119.00,NULL,'Dlouhá 9','České Budějovice','370 01','CZ','Nově vytvořená objednávka – čeká na platbu.'),(10,10,5,'2026-11-18 10:05:00','stornovana',9470.00,NULL,'Školní 3','Hradec Králové','500 02','CZ','Objednávka byla stornována a platba vrácena.'),(11,1,6,'2026-11-20 09:25:00','dorucena',5899.50,'CP202611200011','U Lesa 18','Olomouc','779 00','CZ','Opakovaný nákup zákazníka.'),(12,2,3,'2026-11-23 17:40:00','zaplacena',4800.00,NULL,'Nádražní 42','Ostrava','702 00','CZ','Objednávka zaplacena a připravuje se k expedici.');
/*!40000 ALTER TABLE `objednavka` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `parfem`
--

DROP TABLE IF EXISTS `parfem`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `parfem` (
  `parfem_id` int unsigned NOT NULL AUTO_INCREMENT,
  `znacka_id` smallint unsigned NOT NULL,
  `kategorie_id` smallint unsigned NOT NULL,
  `nazev` varchar(120) NOT NULL,
  `koncentrace` enum('EDC','EDT','EDP','Parfum','Extrait') NOT NULL,
  `objem_ml` decimal(5,1) NOT NULL,
  `cena` decimal(10,2) NOT NULL,
  `skladem` smallint unsigned NOT NULL DEFAULT '0',
  `hodnoceni` decimal(3,2) DEFAULT NULL,
  `popis` text,
  PRIMARY KEY (`parfem_id`),
  KEY `idx_parfem_znacka` (`znacka_id`),
  KEY `idx_parfem_kategorie` (`kategorie_id`),
  CONSTRAINT `fk_parfem_kategorie` FOREIGN KEY (`kategorie_id`) REFERENCES `kategorie` (`kategorie_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_parfem_znacka` FOREIGN KEY (`znacka_id`) REFERENCES `znacka` (`znacka_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_parfem_cena` CHECK ((`cena` >= 0)),
  CONSTRAINT `chk_parfem_hodnoceni` CHECK (((`hodnoceni` is null) or (`hodnoceni` between 0 and 5))),
  CONSTRAINT `chk_parfem_nazev` CHECK ((char_length(trim(`nazev`)) > 0)),
  CONSTRAINT `chk_parfem_objem` CHECK ((`objem_ml` > 0))
) ENGINE=InnoDB AUTO_INCREMENT=21 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `parfem`
--

LOCK TABLES `parfem` WRITE;
/*!40000 ALTER TABLE `parfem` DISABLE KEYS */;
INSERT INTO `parfem` VALUES (1,1,4,'Sauvage Eau de Parfum','EDP',100.0,3190.00,18,4.80,'Aromatická svěží vůně s kořeněnými a ambrovými tóny.'),(2,1,3,'Dior Homme Intense','EDP',100.0,2790.00,12,4.70,'Elegantní pánská vůně s kosatcem a dřevitým základem.'),(3,2,4,'Bleu de Chanel','EDP',100.0,3490.00,9,4.85,'Aromaticko-dřevitá vůně vhodná pro každodenní nošení.'),(4,2,1,'Coco Mademoiselle','EDP',100.0,3690.00,7,4.75,'Elegantní dámská vůně s citrusovým a květinovým charakterem.'),(5,3,3,'Uomo Born in Roma Intense','EDP',100.0,2990.00,14,4.65,'Výrazná pánská vůně s vanilkovými a dřevitými tóny.'),(6,3,2,'Donna Born in Roma','EDP',100.0,2850.00,11,4.60,'Moderní ovocně-květinová dámská vůně.'),(7,4,4,'Acqua di Giò Profondo','EDP',100.0,2790.00,16,4.70,'Svěží aromatická vůně inspirovaná mořem.'),(8,4,1,'My Way','EDP',90.0,2690.00,8,4.55,'Bílokvětinová dámská vůně s vanilkovým základem.'),(9,5,4,'Dylan Blue','EDT',100.0,1890.00,20,4.50,'Svěží aromatická pánská vůně s dřevitým základem.'),(10,5,2,'Bright Crystal','EDT',90.0,1790.00,13,4.45,'Lehká ovocně-květinová dámská vůně.'),(11,6,3,'Y Eau de Parfum','EDP',100.0,2890.00,10,4.70,'Aromatická pánská vůně s dřevitými tóny.'),(12,6,1,'Libre','EDP',90.0,3190.00,6,4.65,'Květinová vůně s levandulí a pomerančovým květem.'),(13,7,3,'1 Million Parfum','Parfum',100.0,2590.00,15,4.50,'Výrazná kořeněná vůně s ambrovým charakterem.'),(14,7,2,'Fame','EDP',80.0,2390.00,9,4.40,'Moderní ovocně-květinová dámská vůně.'),(15,8,3,'Bottled Elixir','Parfum',100.0,2690.00,12,4.60,'Intenzivní pánská vůně s dřevitými a kořeněnými tóny.'),(16,8,4,'The Scent','EDT',100.0,1990.00,17,4.35,'Elegantní aromatická pánská vůně.'),(17,2,5,'Paris–Édimbourg','EDT',125.0,2650.00,5,4.30,'Svěží citrusově-dřevitá vůně s univerzálním charakterem.'),(18,1,6,'Oud Ispahan','EDP',125.0,7900.00,3,4.75,'Výrazná orientální vůně s růží a oudovým akordem.'),(19,4,3,'Stronger With You Intensely','EDP',100.0,2490.00,14,4.65,'Sladší pánská vůně s vanilkovými a dřevitými tóny.'),(20,5,4,'Eros','EDT',100.0,2190.00,19,4.55,'Svěží aromatická vůně s mátou a citrusy.');
/*!40000 ALTER TABLE `parfem` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `platba`
--

DROP TABLE IF EXISTS `platba`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `platba` (
  `platba_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `objednavka_id` bigint unsigned NOT NULL,
  `metoda` enum('platebni_karta','bankovni_prevod','dobirka','hotovost') NOT NULL,
  `castka` decimal(10,2) NOT NULL,
  `stav` enum('cekajici','zaplacena','odmitnuta','vracena') NOT NULL DEFAULT 'cekajici',
  `datum_platby` datetime DEFAULT NULL,
  `transakce` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`platba_id`),
  UNIQUE KEY `uq_platba_objednavka` (`objednavka_id`),
  UNIQUE KEY `uq_platba_transakce` (`transakce`),
  CONSTRAINT `fk_platba_objednavka` FOREIGN KEY (`objednavka_id`) REFERENCES `objednavka` (`objednavka_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_platba_castka` CHECK ((`castka` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `platba`
--

LOCK TABLES `platba` WRITE;
/*!40000 ALTER TABLE `platba` DISABLE KEYS */;
INSERT INTO `platba` VALUES (1,1,'platebni_karta',5189.00,'zaplacena','2026-11-02 10:18:00','DEMO-TX-2026-0001'),(2,2,'bankovni_prevod',5364.50,'zaplacena','2026-11-04 16:05:00','DEMO-TX-2026-0002'),(3,3,'dobirka',5460.00,'cekajici',NULL,NULL),(4,4,'platebni_karta',6889.00,'zaplacena','2026-11-08 16:08:00','DEMO-TX-2026-0004'),(5,5,'bankovni_prevod',5840.00,'zaplacena','2026-11-10 13:12:00','DEMO-TX-2026-0005'),(6,6,'platebni_karta',5359.50,'zaplacena','2026-11-12 13:18:00','DEMO-TX-2026-0006'),(7,7,'platebni_karta',5149.00,'zaplacena','2026-11-14 08:58:00','DEMO-TX-2026-0007'),(8,8,'platebni_karta',6229.00,'zaplacena','2026-11-16 12:49:00','DEMO-TX-2026-0008'),(9,9,'platebni_karta',5119.00,'cekajici',NULL,NULL),(10,10,'bankovni_prevod',9470.00,'vracena','2026-11-18 10:10:00','DEMO-TX-2026-0010'),(11,11,'dobirka',5899.50,'zaplacena','2026-11-22 14:30:00',NULL),(12,12,'platebni_karta',4800.00,'zaplacena','2026-11-23 17:43:00','DEMO-TX-2026-0012');
/*!40000 ALTER TABLE `platba` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `polozka_objednavky`
--

DROP TABLE IF EXISTS `polozka_objednavky`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `polozka_objednavky` (
  `polozka_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `objednavka_id` bigint unsigned NOT NULL,
  `parfem_id` int unsigned NOT NULL,
  `pocet` smallint unsigned NOT NULL,
  `cena_za_kus` decimal(10,2) NOT NULL,
  `sleva_procent` decimal(5,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (`polozka_id`),
  UNIQUE KEY `uq_polozka_objednavky_objednavka_parfem` (`objednavka_id`,`parfem_id`),
  KEY `idx_polozka_objednavky_objednavka` (`objednavka_id`),
  KEY `idx_polozka_objednavky_parfem` (`parfem_id`),
  CONSTRAINT `fk_polozka_objednavky_objednavka` FOREIGN KEY (`objednavka_id`) REFERENCES `objednavka` (`objednavka_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_polozka_objednavky_parfem` FOREIGN KEY (`parfem_id`) REFERENCES `parfem` (`parfem_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_polozka_cena` CHECK ((`cena_za_kus` >= 0)),
  CONSTRAINT `chk_polozka_pocet` CHECK ((`pocet` > 0)),
  CONSTRAINT `chk_polozka_sleva` CHECK ((`sleva_procent` between 0 and 100))
) ENGINE=InnoDB AUTO_INCREMENT=25 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `polozka_objednavky`
--

LOCK TABLES `polozka_objednavky` WRITE;
/*!40000 ALTER TABLE `polozka_objednavky` DISABLE KEYS */;
INSERT INTO `polozka_objednavky` VALUES (1,1,1,1,3190.00,0.00),(2,1,9,1,1890.00,0.00),(3,2,4,1,3690.00,5.00),(4,2,10,1,1790.00,0.00),(5,3,5,1,2990.00,10.00),(6,3,15,1,2690.00,0.00),(7,4,7,1,2790.00,0.00),(8,4,16,2,1990.00,0.00),(9,5,11,1,2890.00,0.00),(10,5,12,1,3190.00,10.00),(11,6,2,1,2790.00,0.00),(12,6,13,1,2590.00,5.00),(13,7,8,1,2690.00,0.00),(14,7,14,1,2390.00,0.00),(15,8,3,1,3490.00,0.00),(16,8,17,1,2650.00,0.00),(17,9,6,1,2850.00,0.00),(18,9,20,1,2190.00,0.00),(19,10,18,1,7900.00,10.00),(20,10,19,1,2490.00,10.00),(21,11,1,1,3190.00,5.00),(22,11,7,1,2790.00,0.00),(23,12,5,1,2990.00,0.00),(24,12,9,1,1890.00,10.00);
/*!40000 ALTER TABLE `polozka_objednavky` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `zakaznik`
--

DROP TABLE IF EXISTS `zakaznik`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `zakaznik` (
  `zakaznik_id` int unsigned NOT NULL AUTO_INCREMENT,
  `jmeno` varchar(50) NOT NULL,
  `prijmeni` varchar(50) NOT NULL,
  `email` varchar(120) NOT NULL,
  `telefon` varchar(20) DEFAULT NULL,
  `datum_narozeni` date DEFAULT NULL,
  `registrace` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `aktivni` tinyint NOT NULL DEFAULT '1',
  `poznamka` text,
  PRIMARY KEY (`zakaznik_id`),
  UNIQUE KEY `uq_zakaznik_email` (`email`),
  CONSTRAINT `chk_zakaznik_aktivni` CHECK ((`aktivni` in (0,1))),
  CONSTRAINT `chk_zakaznik_email` CHECK ((char_length(trim(`email`)) > 3)),
  CONSTRAINT `chk_zakaznik_jmeno` CHECK ((char_length(trim(`jmeno`)) > 0)),
  CONSTRAINT `chk_zakaznik_prijmeni` CHECK ((char_length(trim(`prijmeni`)) > 0))
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `zakaznik`
--

LOCK TABLES `zakaznik` WRITE;
/*!40000 ALTER TABLE `zakaznik` DISABLE KEYS */;
INSERT INTO `zakaznik` VALUES (1,'Jana','Nováková','jana.novakova@example.com','+420 601 123 001','1998-04-12','2026-01-12 09:14:00',1,'Preferuje květinové vůně.'),(2,'Petr','Svoboda','petr.svoboda@example.com','+420 601 123 002','1992-09-23','2026-02-03 14:25:00',1,NULL),(3,'Tereza','Dvořáková','tereza.dvorakova@example.com','+420 601 123 003','2000-01-17','2026-02-19 11:08:00',1,'Zájem o novinky.'),(4,'Martin','Černý','martin.cerny@example.com','+420 601 123 004','1989-06-05','2026-03-01 08:42:00',1,NULL),(5,'Eliška','Procházková','eliska.prochazkova@example.com','+420 601 123 005','1996-11-30','2026-03-18 17:31:00',1,NULL),(6,'Adam','Kučera','adam.kucera@example.com','+420 601 123 006','1995-02-14','2026-04-07 10:19:00',1,'Upřednostňuje dřevité vůně.'),(7,'Lucie','Veselá','lucie.vesela@example.com','+420 601 123 007','2001-08-09','2026-04-22 12:05:00',1,NULL),(8,'Tomáš','Horák','tomas.horak@example.com','+420 601 123 008','1990-12-02','2026-05-16 16:47:00',1,NULL),(9,'Klára','Němcová','klara.nemcova@example.com','+420 601 123 009','1999-03-28','2026-06-11 13:22:00',1,'Preferuje svěží vůně.'),(10,'David','Marek','david.marek@example.com','+420 601 123 010','1987-07-19','2026-07-02 07:55:00',1,NULL);
/*!40000 ALTER TABLE `zakaznik` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `znacka`
--

DROP TABLE IF EXISTS `znacka`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `znacka` (
  `znacka_id` smallint unsigned NOT NULL AUTO_INCREMENT,
  `nazev` varchar(80) NOT NULL,
  `zeme_puvodu` char(2) DEFAULT NULL,
  `rok_zalozeni` year DEFAULT NULL,
  `web` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`znacka_id`),
  UNIQUE KEY `uq_znacka_nazev` (`nazev`),
  CONSTRAINT `chk_znacka_nazev` CHECK ((char_length(trim(`nazev`)) > 0))
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `znacka`
--

LOCK TABLES `znacka` WRITE;
/*!40000 ALTER TABLE `znacka` DISABLE KEYS */;
INSERT INTO `znacka` VALUES (1,'Dior','FR',1946,'https://www.dior.com'),(2,'Chanel','FR',1910,'https://www.chanel.com'),(3,'Valentino','IT',1960,'https://www.valentino.com'),(4,'Giorgio Armani','IT',1975,'https://www.armani.com'),(5,'Versace','IT',1978,'https://www.versace.com'),(6,'Yves Saint Laurent','FR',1961,'https://www.ysl.com'),(7,'Rabanne','ES',1966,'https://www.rabanne.com'),(8,'Hugo Boss','DE',1924,'https://www.hugoboss.com');
/*!40000 ALTER TABLE `znacka` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `zpusob_dopravy`
--

DROP TABLE IF EXISTS `zpusob_dopravy`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `zpusob_dopravy` (
  `doprava_id` smallint unsigned NOT NULL AUTO_INCREMENT,
  `dopravce_id` smallint unsigned NOT NULL,
  `nazev` varchar(80) NOT NULL,
  `cena` decimal(8,2) NOT NULL,
  `odhad_dni` tinyint unsigned NOT NULL,
  `sledovani` tinyint NOT NULL DEFAULT '0',
  `dobirka` tinyint NOT NULL DEFAULT '0',
  PRIMARY KEY (`doprava_id`),
  KEY `idx_zpusob_dopravy_dopravce` (`dopravce_id`),
  CONSTRAINT `fk_zpusob_dopravy_dopravce` FOREIGN KEY (`dopravce_id`) REFERENCES `dopravce` (`dopravce_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_zpusob_dopravy_cena` CHECK ((`cena` >= 0)),
  CONSTRAINT `chk_zpusob_dopravy_dobirka` CHECK ((`dobirka` in (0,1))),
  CONSTRAINT `chk_zpusob_dopravy_nazev` CHECK ((char_length(trim(`nazev`)) > 0)),
  CONSTRAINT `chk_zpusob_dopravy_odhad_dni` CHECK ((`odhad_dni` > 0)),
  CONSTRAINT `chk_zpusob_dopravy_sledovani` CHECK ((`sledovani` in (0,1)))
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `zpusob_dopravy`
--

LOCK TABLES `zpusob_dopravy` WRITE;
/*!40000 ALTER TABLE `zpusob_dopravy` DISABLE KEYS */;
INSERT INTO `zpusob_dopravy` VALUES (1,1,'Výdejní místo Zásilkovny',69.00,2,1,1),(2,1,'Z-BOX',79.00,2,1,1),(3,2,'PPL – doručení na adresu',109.00,1,1,1),(4,2,'PPL Parcelbox',89.00,1,1,0),(5,3,'DPD – doručení na adresu',119.00,2,1,1),(6,4,'Balíkovna',79.00,2,1,1);
/*!40000 ALTER TABLE `zpusob_dopravy` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-11-29 20:01:54
