-- SegnalazioniMettiDaParte.sql - dopo un ritorno alla lista, mette da parte le tabelle delle segnalazioni.
-- Versione 202612290410. Solo ASCII. Si lancia come amministratore del database, con lo script dei comandi
-- SQL col token. Un pezzo solo, in una transazione: o si spostano tutte le tabelle, o nessuna.
--
-- Perche' serve: tornati alla lista, le righe nate nel database restano nelle tabelle, la copia iniziale
-- si ferma quando le trova e la storia non si puo' cancellare. Per ripassare al database servono tabelle
-- nuove. Queste NON si cancellano: cambiano schema, da "segnalazioni" a "segnalazioni_AAAAMMGGHHMM" (ora
-- italiana), con tutte le righe, i vincoli e il trigger che protegge la storia. I permessi dei ruoli non
-- le seguono.
--
-- Ordine: 1) interruttore su "fermo-database"; 2) EsportaDatabase e RiportaNellaLista, riuscito;
-- 3) EsportaLista e ConfermaRitorno, riuscito; 4) interruttore su "lista"; 5) questo file;
-- 6) SegnalazioniDatabase.sql, che crea le tabelle nuove e lascia i ruoli coi loro membri; 7) quando si
-- ripassa, la copia iniziale da capo.
-- Fra il 5 e il 6 le procedure danno errore: con l'interruttore su "lista" nessuno le chiama.
--
-- Una riga nata qui e mai riportata, una volta messa da parte, non la riporta piu' nessuno script: se ce ne
-- sono, si pretende il segno di ConfermaRitorno, piu' nuovo di ogni riga nata qui. Se non e' nato niente
-- (una copia rifatta da capo prima di accendere) il segno non serve.
SET XACT_ABORT ON;
DECLARE @Nuovo sysname, @Sql nvarchar(max), @Fatto nvarchar(20), @Quando datetime2(3);
IF OBJECT_ID('segnalazioni.Segnalazioni') IS NULL OR OBJECT_ID('segnalazioni.CopiaIniziale') IS NULL
    THROW 58040, 'Le tabelle delle segnalazioni non ci sono: niente da mettere da parte.', 1;
IF NOT EXISTS (SELECT 1 FROM segnalazioni.Segnalazioni) AND NOT EXISTS (SELECT 1 FROM segnalazioni.Interventi)
    THROW 58041, 'Le tabelle delle segnalazioni sono vuote: niente da mettere da parte.', 1;

BEGIN TRANSACTION;
-- Nessun altro scrive mentre si guarda e si sposta.
DECLARE @Righe int = (SELECT COUNT(*) FROM segnalazioni.Segnalazioni WITH (TABLOCKX, HOLDLOCK)) + (SELECT COUNT(*) FROM segnalazioni.Interventi WITH (TABLOCKX, HOLDLOCK))
    + (SELECT COUNT(*) FROM segnalazioni.Foto WITH (TABLOCKX, HOLDLOCK));
SELECT TOP (1) @Fatto = Fatto, @Quando = Created FROM segnalazioni.CopiaIniziale ORDER BY ID DESC;
IF @Fatto = N'confermata'
    THROW 58042, 'La copia risulta ancora confermata: l''app potrebbe usarla. Dopo un ritorno: EsportaLista e ConfermaRitorno. Se non e'' nato niente nel database: RitiraConferma.', 1;
IF EXISTS (SELECT 1 FROM segnalazioni.Segnalazioni WHERE DaLista = 0 AND (ISNULL(@Fatto, N'') <> N'riportata' OR Created >= @Quando))
    OR EXISTS (SELECT 1 FROM segnalazioni.Interventi WHERE DaLista = 0 AND (ISNULL(@Fatto, N'') <> N'riportata' OR Created >= @Quando))
    OR EXISTS (SELECT 1 FROM segnalazioni.Foto WHERE DaLista = 0 AND (ISNULL(@Fatto, N'') <> N'riportata' OR Created >= @Quando))
    THROW 58044, 'Ci sono righe nate nel database e non risulta che siano nella lista. Prima, con SegnalazioniPassaggio.ps1: EsportaLista in una cartella nuova, poi ConfermaRitorno con -Scrivi. Se e'' rosso, dice che cosa manca.', 1;
SET @Nuovo = N'segnalazioni_' + FORMAT(SYSUTCDATETIME() AT TIME ZONE 'UTC' AT TIME ZONE 'Central European Standard Time', 'yyyyMMddHHmm');
IF SCHEMA_ID(@Nuovo) IS NOT NULL THROW 58043, 'Lo schema di questo minuto c''e'' gia'': si riprova fra un minuto.', 1;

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
