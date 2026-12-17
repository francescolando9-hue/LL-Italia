-- Passaggio dell'originale di fasi, attivita e lavorazioni dai file al database: IL SEGNO.
-- DA NON LANCIARE senza il si' di Francesco. Solo ASCII. Si lancia come amministratore Entra, con lo
-- script dei comandi SQL col token, sul database dei dati.
--
-- Ordine del passaggio:
--   1. ultimo carico dai file: CodificaCarica.ps1 (deve dire "caricato" o "invariato");
--   2. CodificaPassaggio.ps1 -Prova (confronto chiave per chiave: 0 differenze), poi senza -Prova
--      (PreparaPassaggio, esportazione identica ai file al byte, RegistraEsportazione): codice 0;
--   3. QUESTO file: mette codifica.Stato = 'database'. La procedura CambiaOriginale lo rifiuta (51211)
--      se manca l'esportazione identica agli ultimi file caricati;
--   4. riscontro qui sotto, e un CodificaCarica.ps1 rilanciato deve essere rifiutato (errore 50020).
-- Le lavorazioni con un'unita' fuori dall'elenco chiuso non fermano il passaggio: si contano qui. Quelle in uso
-- fermano la prima pubblicazione dal database finche' le Fatture non le correggono (CorreggiLavorazioni).
-- Ritorno: CodificaRitornoFile.sql, finche' dal database non e' stata pubblicata nessuna versione.

-- Prima del segno: i numeri da guardare (sola lettura).
SELECT N'originale' AS cosa, CAST(Originale AS nvarchar(100)) AS valore FROM codifica.Stato
UNION ALL SELECT N'righe Fasi', CAST(COUNT(*) AS nvarchar(100)) FROM codifica.Fasi WHERE NelMaster = 1
UNION ALL SELECT N'righe Attivita', CAST(COUNT(*) AS nvarchar(100)) FROM codifica.Attivita WHERE NelMaster = 1
UNION ALL SELECT N'righe Lavorazioni', CAST(COUNT(*) AS nvarchar(100)) FROM codifica.Lavorazioni WHERE NelMaster = 1
UNION ALL SELECT N'righe LavorazioniFasi', CAST(COUNT(*) AS nvarchar(100)) FROM codifica.LavorazioniFasi WHERE NelMaster = 1
UNION ALL SELECT N'ultimo carico fasi', CAST(Versione + N' ' + ImprontaFile AS nvarchar(100))
          FROM (SELECT TOP 1 Versione, ImprontaFile FROM codifica.Caricamenti WHERE Master = N'FasiAttivita.json' ORDER BY ID DESC) c
UNION ALL SELECT N'ultimo carico lavorazioni', CAST(Versione + N' ' + ImprontaFile AS nvarchar(100))
          FROM (SELECT TOP 1 Versione, ImprontaFile FROM codifica.Caricamenti WHERE Master = N'Lavorazioni.json' ORDER BY ID DESC) c
UNION ALL SELECT N'esportazione d''origine', CAST(ISNULL(Sha256Fasi, N'(manca)') + N' ' + ISNULL(Sha256Lavorazioni, N'(manca)') AS nvarchar(200))
          FROM codifica.Versioni WHERE Origine = 'file'
UNION ALL SELECT N'lavorazioni con unita fuori elenco (in uso)', CAST(CAST(COUNT(*) AS nvarchar(20)) + N' (' + CAST(ISNULL(SUM(CAST(l.InUso AS int)), 0) AS nvarchar(20)) + N')' AS nvarchar(100))
          FROM codifica.Lavorazioni l WHERE l.NelMaster = 1
            AND NOT EXISTS (SELECT 1 FROM codifica.UnitaMisura u WHERE u.UM = l.UM COLLATE Latin1_General_100_BIN2 AND u.InUso = 1);
GO

-- Il segno.
EXEC codifica.CambiaOriginale @Originale = 'database', @Chi = NULL;
GO

-- Riscontro: originale 'database'; una versione, d'origine, pubblicata ed esportata.
SELECT N'originale' AS cosa, CAST(Originale AS nvarchar(100)) AS valore FROM codifica.Stato
UNION ALL SELECT N'versioni', CAST(COUNT(*) AS nvarchar(100)) FROM codifica.Versioni
UNION ALL SELECT N'versione d''origine', CAST(VersioneFasi + N' / ' + VersioneLavorazioni + N' ' + Stato AS nvarchar(100))
          FROM codifica.Versioni WHERE Origine = 'file';
