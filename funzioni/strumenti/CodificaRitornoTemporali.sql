-- Ritorno indietro delle tabelle temporali di CodificaOriginale.sql: Fasi, Attivita, Lavorazioni e
-- LavorazioniFasi tornano tabelle normali. DA NON LANCIARE senza il si' di Francesco. Solo ASCII.
-- Amministratore Entra, script dei comandi SQL (AppEseguiSqlConToken.ps1).
--
-- Per ogni tabella, in una transazione sua (se qualcosa sbaglia, quella tabella resta com'era):
--   1. SYSTEM_VERSIONING = OFF (la storia diventa una tabella normale);
--   2. tolto il PERIOD FOR SYSTEM_TIME;
--   3. tolti i DEFAULT e le colonne di periodo ValidoDa e ValidoA (nascoste: nessuna lettura le usa);
--   4. la tabella ...Storia NON si cancella: si rinomina ...StoriaRitornoAAAAMMGGHHMMSS (ora italiana del
--      lancio) e codifica_lettura non la legge piu'. Resta per chi amministra.
-- Le righe vere non si toccano: nessun INSERT, UPDATE o DELETE sulle tabelle di codifica.
-- Rieseguibile: ogni passo si fa solo se serve; un secondo lancio non cambia niente.
-- Dopo il ritorno, CodificaOriginale.sql si rilancia e rifa' la conversione da capo: le colonne non ci sono
-- piu' (le aggiunge), il nome ...Storia e' libero (crea una storia nuova, vuota), i DEFAULT DF_..._ValidoDa e
-- DF_..._ValidoA non ci sono (li crea), e rimette il permesso di lettura sulla storia nuova.
-- Pezzi: 1 conteggi di prima; 4 una tabella ciascuno; 1 conteggi di dopo; 1 riscontro (atteso: esito OK).
SET NOCOUNT ON;
CREATE TABLE #O (Ora char(14) NOT NULL);
INSERT INTO #O (Ora) SELECT FORMAT(SYSDATETIMEOFFSET() AT TIME ZONE 'Central European Standard Time', 'yyyyMMddHHmmss');
CREATE TABLE #R (Tabella sysname NOT NULL, Prima int NOT NULL, Dopo int NULL, StoriaPrima int NULL,
                 StoriaNuova sysname NULL, StoriaDopo int NULL);
INSERT INTO #R (Tabella, Prima) SELECT N'Fasi', COUNT(*) FROM codifica.Fasi;
INSERT INTO #R (Tabella, Prima) SELECT N'Attivita', COUNT(*) FROM codifica.Attivita;
INSERT INTO #R (Tabella, Prima) SELECT N'Lavorazioni', COUNT(*) FROM codifica.Lavorazioni;
INSERT INTO #R (Tabella, Prima) SELECT N'LavorazioniFasi', COUNT(*) FROM codifica.LavorazioniFasi;
DECLARE @T sysname, @S nvarchar(400), @c int;
DECLARE t CURSOR LOCAL FAST_FORWARD FOR SELECT Tabella FROM #R;
OPEN t; FETCH NEXT FROM t INTO @T;
WHILE @@FETCH_STATUS = 0
BEGIN
    IF OBJECT_ID(N'codifica.' + @T + N'Storia') IS NOT NULL
    BEGIN
        SET @S = N'SELECT @c = COUNT(*) FROM codifica.' + QUOTENAME(@T + N'Storia') + N';';
        EXEC sp_executesql @S, N'@c int OUTPUT', @c = @c OUTPUT;
        UPDATE #R SET StoriaPrima = @c WHERE Tabella = @T;
    END;
    FETCH NEXT FROM t INTO @T;
END;
CLOSE t; DEALLOCATE t;
GO

-- Fasi
SET XACT_ABORT ON;
DECLARE @Nuovo sysname = N'FasiStoriaRitorno' + (SELECT Ora FROM #O);
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM sys.tables WHERE object_id = OBJECT_ID('codifica.Fasi') AND temporal_type = 2)
    EXEC(N'ALTER TABLE codifica.Fasi SET (SYSTEM_VERSIONING = OFF);');
IF EXISTS (SELECT 1 FROM sys.periods WHERE object_id = OBJECT_ID('codifica.Fasi'))
    EXEC(N'ALTER TABLE codifica.Fasi DROP PERIOD FOR SYSTEM_TIME;');
IF OBJECT_ID('codifica.DF_Fasi_ValidoDa') IS NOT NULL EXEC(N'ALTER TABLE codifica.Fasi DROP CONSTRAINT DF_Fasi_ValidoDa;');
IF OBJECT_ID('codifica.DF_Fasi_ValidoA') IS NOT NULL EXEC(N'ALTER TABLE codifica.Fasi DROP CONSTRAINT DF_Fasi_ValidoA;');
IF COL_LENGTH('codifica.Fasi', 'ValidoDa') IS NOT NULL EXEC(N'ALTER TABLE codifica.Fasi DROP COLUMN ValidoDa;');
IF COL_LENGTH('codifica.Fasi', 'ValidoA') IS NOT NULL EXEC(N'ALTER TABLE codifica.Fasi DROP COLUMN ValidoA;');
IF OBJECT_ID('codifica.FasiStoria') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.tables WHERE object_id = OBJECT_ID('codifica.Fasi') AND temporal_type = 2)
BEGIN
    IF OBJECT_ID(N'codifica.' + @Nuovo) IS NOT NULL THROW 59101, N'Ritorno temporali: il nome della storia rinominata c''e'' gia''.', 1;
    EXEC(N'REVOKE SELECT ON codifica.FasiStoria FROM codifica_lettura;');
    EXEC sp_rename N'codifica.FasiStoria', @Nuovo;
    UPDATE #R SET StoriaNuova = @Nuovo WHERE Tabella = N'Fasi';
END;
COMMIT;
GO

-- Attivita
SET XACT_ABORT ON;
DECLARE @Nuovo sysname = N'AttivitaStoriaRitorno' + (SELECT Ora FROM #O);
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM sys.tables WHERE object_id = OBJECT_ID('codifica.Attivita') AND temporal_type = 2)
    EXEC(N'ALTER TABLE codifica.Attivita SET (SYSTEM_VERSIONING = OFF);');
IF EXISTS (SELECT 1 FROM sys.periods WHERE object_id = OBJECT_ID('codifica.Attivita'))
    EXEC(N'ALTER TABLE codifica.Attivita DROP PERIOD FOR SYSTEM_TIME;');
IF OBJECT_ID('codifica.DF_Attivita_ValidoDa') IS NOT NULL EXEC(N'ALTER TABLE codifica.Attivita DROP CONSTRAINT DF_Attivita_ValidoDa;');
IF OBJECT_ID('codifica.DF_Attivita_ValidoA') IS NOT NULL EXEC(N'ALTER TABLE codifica.Attivita DROP CONSTRAINT DF_Attivita_ValidoA;');
IF COL_LENGTH('codifica.Attivita', 'ValidoDa') IS NOT NULL EXEC(N'ALTER TABLE codifica.Attivita DROP COLUMN ValidoDa;');
IF COL_LENGTH('codifica.Attivita', 'ValidoA') IS NOT NULL EXEC(N'ALTER TABLE codifica.Attivita DROP COLUMN ValidoA;');
IF OBJECT_ID('codifica.AttivitaStoria') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.tables WHERE object_id = OBJECT_ID('codifica.Attivita') AND temporal_type = 2)
BEGIN
    IF OBJECT_ID(N'codifica.' + @Nuovo) IS NOT NULL THROW 59101, N'Ritorno temporali: il nome della storia rinominata c''e'' gia''.', 1;
    EXEC(N'REVOKE SELECT ON codifica.AttivitaStoria FROM codifica_lettura;');
    EXEC sp_rename N'codifica.AttivitaStoria', @Nuovo;
    UPDATE #R SET StoriaNuova = @Nuovo WHERE Tabella = N'Attivita';
END;
COMMIT;
GO

-- Lavorazioni
SET XACT_ABORT ON;
DECLARE @Nuovo sysname = N'LavorazioniStoriaRitorno' + (SELECT Ora FROM #O);
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM sys.tables WHERE object_id = OBJECT_ID('codifica.Lavorazioni') AND temporal_type = 2)
    EXEC(N'ALTER TABLE codifica.Lavorazioni SET (SYSTEM_VERSIONING = OFF);');
IF EXISTS (SELECT 1 FROM sys.periods WHERE object_id = OBJECT_ID('codifica.Lavorazioni'))
    EXEC(N'ALTER TABLE codifica.Lavorazioni DROP PERIOD FOR SYSTEM_TIME;');
IF OBJECT_ID('codifica.DF_Lavorazioni_ValidoDa') IS NOT NULL EXEC(N'ALTER TABLE codifica.Lavorazioni DROP CONSTRAINT DF_Lavorazioni_ValidoDa;');
IF OBJECT_ID('codifica.DF_Lavorazioni_ValidoA') IS NOT NULL EXEC(N'ALTER TABLE codifica.Lavorazioni DROP CONSTRAINT DF_Lavorazioni_ValidoA;');
IF COL_LENGTH('codifica.Lavorazioni', 'ValidoDa') IS NOT NULL EXEC(N'ALTER TABLE codifica.Lavorazioni DROP COLUMN ValidoDa;');
IF COL_LENGTH('codifica.Lavorazioni', 'ValidoA') IS NOT NULL EXEC(N'ALTER TABLE codifica.Lavorazioni DROP COLUMN ValidoA;');
IF OBJECT_ID('codifica.LavorazioniStoria') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.tables WHERE object_id = OBJECT_ID('codifica.Lavorazioni') AND temporal_type = 2)
BEGIN
    IF OBJECT_ID(N'codifica.' + @Nuovo) IS NOT NULL THROW 59101, N'Ritorno temporali: il nome della storia rinominata c''e'' gia''.', 1;
    EXEC(N'REVOKE SELECT ON codifica.LavorazioniStoria FROM codifica_lettura;');
    EXEC sp_rename N'codifica.LavorazioniStoria', @Nuovo;
    UPDATE #R SET StoriaNuova = @Nuovo WHERE Tabella = N'Lavorazioni';
END;
COMMIT;
GO

-- LavorazioniFasi
SET XACT_ABORT ON;
DECLARE @Nuovo sysname = N'LavorazioniFasiStoriaRitorno' + (SELECT Ora FROM #O);
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM sys.tables WHERE object_id = OBJECT_ID('codifica.LavorazioniFasi') AND temporal_type = 2)
    EXEC(N'ALTER TABLE codifica.LavorazioniFasi SET (SYSTEM_VERSIONING = OFF);');
IF EXISTS (SELECT 1 FROM sys.periods WHERE object_id = OBJECT_ID('codifica.LavorazioniFasi'))
    EXEC(N'ALTER TABLE codifica.LavorazioniFasi DROP PERIOD FOR SYSTEM_TIME;');
IF OBJECT_ID('codifica.DF_LavorazioniFasi_ValidoDa') IS NOT NULL EXEC(N'ALTER TABLE codifica.LavorazioniFasi DROP CONSTRAINT DF_LavorazioniFasi_ValidoDa;');
IF OBJECT_ID('codifica.DF_LavorazioniFasi_ValidoA') IS NOT NULL EXEC(N'ALTER TABLE codifica.LavorazioniFasi DROP CONSTRAINT DF_LavorazioniFasi_ValidoA;');
IF COL_LENGTH('codifica.LavorazioniFasi', 'ValidoDa') IS NOT NULL EXEC(N'ALTER TABLE codifica.LavorazioniFasi DROP COLUMN ValidoDa;');
IF COL_LENGTH('codifica.LavorazioniFasi', 'ValidoA') IS NOT NULL EXEC(N'ALTER TABLE codifica.LavorazioniFasi DROP COLUMN ValidoA;');
IF OBJECT_ID('codifica.LavorazioniFasiStoria') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.tables WHERE object_id = OBJECT_ID('codifica.LavorazioniFasi') AND temporal_type = 2)
BEGIN
    IF OBJECT_ID(N'codifica.' + @Nuovo) IS NOT NULL THROW 59101, N'Ritorno temporali: il nome della storia rinominata c''e'' gia''.', 1;
    EXEC(N'REVOKE SELECT ON codifica.LavorazioniFasiStoria FROM codifica_lettura;');
    EXEC sp_rename N'codifica.LavorazioniFasiStoria', @Nuovo;
    UPDATE #R SET StoriaNuova = @Nuovo WHERE Tabella = N'LavorazioniFasi';
END;
COMMIT;
GO

-- Conteggi di dopo (sola lettura).
SET NOCOUNT ON;
UPDATE #R SET Dopo = (SELECT COUNT(*) FROM codifica.Fasi) WHERE Tabella = N'Fasi';
UPDATE #R SET Dopo = (SELECT COUNT(*) FROM codifica.Attivita) WHERE Tabella = N'Attivita';
UPDATE #R SET Dopo = (SELECT COUNT(*) FROM codifica.Lavorazioni) WHERE Tabella = N'Lavorazioni';
UPDATE #R SET Dopo = (SELECT COUNT(*) FROM codifica.LavorazioniFasi) WHERE Tabella = N'LavorazioniFasi';
DECLARE @T sysname, @N sysname, @S nvarchar(400), @c int;
DECLARE t CURSOR LOCAL FAST_FORWARD FOR SELECT Tabella, StoriaNuova FROM #R WHERE StoriaNuova IS NOT NULL;
OPEN t; FETCH NEXT FROM t INTO @T, @N;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @S = N'SELECT @c = COUNT(*) FROM codifica.' + QUOTENAME(@N) + N';';
    EXEC sp_executesql @S, N'@c int OUTPUT', @c = @c OUTPUT;
    UPDATE #R SET StoriaDopo = @c WHERE Tabella = @T;
    FETCH NEXT FROM t INTO @T, @N;
END;
CLOSE t; DEALLOCATE t;
GO

-- Riscontro (sola lettura). Atteso: temporali 0, periodi 0, colonne di periodo 0, per ogni tabella
-- righe prima = dopo, storia rinominata con le stesse righe di prima (o "gia' fatto" a un secondo lancio),
-- nessuna storia letta da codifica_lettura, esito OK.
WITH Q AS (
    SELECT 1 AS Ordine, N'temporali (delle 4)' AS cosa, CAST(COUNT(*) AS nvarchar(200)) AS valore,
           CASE WHEN COUNT(*) = 0 THEN 0 ELSE 1 END AS Ko
    FROM sys.tables WHERE object_id IN (OBJECT_ID('codifica.Fasi'), OBJECT_ID('codifica.Attivita'), OBJECT_ID('codifica.Lavorazioni'), OBJECT_ID('codifica.LavorazioniFasi'))
      AND temporal_type = 2
    UNION ALL
    SELECT 2, N'periodi (delle 4)', CAST(COUNT(*) AS nvarchar(200)), CASE WHEN COUNT(*) = 0 THEN 0 ELSE 1 END
    FROM sys.periods WHERE object_id IN (OBJECT_ID('codifica.Fasi'), OBJECT_ID('codifica.Attivita'), OBJECT_ID('codifica.Lavorazioni'), OBJECT_ID('codifica.LavorazioniFasi'))
    UNION ALL
    SELECT 3, N'colonne ValidoDa e ValidoA (delle 4)', CAST(COUNT(*) AS nvarchar(200)), CASE WHEN COUNT(*) = 0 THEN 0 ELSE 1 END
    FROM sys.columns WHERE object_id IN (OBJECT_ID('codifica.Fasi'), OBJECT_ID('codifica.Attivita'), OBJECT_ID('codifica.Lavorazioni'), OBJECT_ID('codifica.LavorazioniFasi'))
      AND name IN ('ValidoDa', 'ValidoA')
    UNION ALL
    SELECT 4, N'righe ' + Tabella, N'prima ' + CAST(Prima AS nvarchar(20)) + N', dopo ' + CAST(Dopo AS nvarchar(20)),
           CASE WHEN Dopo = Prima THEN 0 ELSE 1 END
    FROM #R
    UNION ALL
    SELECT 5, N'storia ' + Tabella,
           CASE WHEN StoriaNuova IS NOT NULL THEN N'prima ' + CAST(ISNULL(StoriaPrima, 0) AS nvarchar(20)) + N', ora codifica.' + StoriaNuova + N' con ' + CAST(StoriaDopo AS nvarchar(20))
                WHEN StoriaPrima IS NULL THEN N'niente da rinominare (gia'' fatto, o mai convertita)'
                ELSE N'NON rinominata (' + CAST(StoriaPrima AS nvarchar(20)) + N' righe)' END,
           CASE WHEN StoriaNuova IS NOT NULL AND StoriaDopo = StoriaPrima THEN 0 WHEN StoriaNuova IS NULL AND StoriaPrima IS NULL THEN 0 ELSE 1 END
    FROM #R
    UNION ALL
    SELECT 6, N'storie lette da codifica_lettura', CAST(COUNT(*) AS nvarchar(200)), CASE WHEN COUNT(*) = 0 THEN 0 ELSE 1 END
    FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id
    WHERE pr.name = 'codifica_lettura' AND OBJECT_SCHEMA_NAME(p.major_id) = 'codifica' AND OBJECT_NAME(p.major_id) LIKE '%Storia%'
)
SELECT cosa, valore, CASE WHEN Ko = 0 THEN N'OK' ELSE N'KO' END AS esito FROM Q
UNION ALL
SELECT N'esito', CASE WHEN SUM(Ko) = 0 THEN N'OK' ELSE N'KO' END, CASE WHEN SUM(Ko) = 0 THEN N'OK' ELSE N'KO' END FROM Q;
