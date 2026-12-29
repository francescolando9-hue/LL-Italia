-- SegnalazioniMettiDaParte.sql - dopo un ritorno alla lista, mette da parte le tabelle delle segnalazioni.
-- Versione 202612290245. Solo ASCII. Si lancia come amministratore del database, con lo script dei comandi
-- SQL col token. Un pezzo solo, in una transazione: o si spostano tutte le tabelle, o nessuna.
--
-- Perche' serve: tornati alla lista, le righe nate nel database restano nelle tabelle, la copia iniziale
-- si ferma quando le trova e la storia non si puo' cancellare. Per ripassare al database servono tabelle
-- nuove. Queste NON si cancellano: cambiano schema, da "segnalazioni" a "segnalazioni_AAAAMMGGHHMM" (ora
-- italiana), con tutte le righe, i vincoli e il trigger che protegge la storia. I permessi dei ruoli non
-- le seguono.
--
-- Ordine: 1) interruttore su "fermo-database"; 2) EsportaDatabase e RiportaNellaLista, riuscito;
-- 3) interruttore su "lista"; 4) RitiraConferma; 5) questo file; 6) SegnalazioniDatabase.sql, che crea le
-- tabelle nuove e lascia i ruoli coi loro membri; 7) quando si ripassa, la copia iniziale da capo.
-- Fra il 5 e il 6 le procedure danno errore: con l'interruttore su "lista" nessuno le chiama.
SET XACT_ABORT ON;
DECLARE @Nuovo sysname, @Sql nvarchar(max);
IF OBJECT_ID('segnalazioni.Segnalazioni') IS NULL OR OBJECT_ID('segnalazioni.CopiaIniziale') IS NULL
    THROW 58040, 'Le tabelle delle segnalazioni non ci sono: niente da mettere da parte.', 1;
IF NOT EXISTS (SELECT 1 FROM segnalazioni.Segnalazioni) AND NOT EXISTS (SELECT 1 FROM segnalazioni.Interventi)
    THROW 58041, 'Le tabelle delle segnalazioni sono vuote: niente da mettere da parte.', 1;
IF (SELECT TOP (1) Fatto FROM segnalazioni.CopiaIniziale ORDER BY ID DESC) = N'confermata'
    THROW 58042, 'La copia risulta ancora confermata: l''app potrebbe usarla. Prima l''interruttore su "lista", poi RitiraConferma.', 1;
SET @Nuovo = N'segnalazioni_' + FORMAT(SYSUTCDATETIME() AT TIME ZONE 'UTC' AT TIME ZONE 'Central European Standard Time', 'yyyyMMddHHmm');
IF SCHEMA_ID(@Nuovo) IS NOT NULL THROW 58043, 'Lo schema di questo minuto c''e'' gia'': si riprova fra un minuto.', 1;

BEGIN TRANSACTION;
SET @Sql = N'CREATE SCHEMA ' + QUOTENAME(@Nuovo);
EXEC (@Sql);
SET @Sql = N'';
SELECT @Sql = @Sql + N'ALTER SCHEMA ' + QUOTENAME(@Nuovo) + N' TRANSFER segnalazioni.' + QUOTENAME(name) + N'; '
FROM sys.tables WHERE schema_id = SCHEMA_ID('segnalazioni');
EXEC (@Sql);
COMMIT TRANSACTION;

-- Riscontro: le tabelle spostate con le loro righe (atteso 5), e quelle rimaste (atteso 0).
SELECT s.name AS SchemaTabella, t.name AS Tabella, SUM(p.rows) AS Righe
FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1)
WHERE s.name IN (@Nuovo, N'segnalazioni') GROUP BY s.name, t.name ORDER BY s.name, t.name;
