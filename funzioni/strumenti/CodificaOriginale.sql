-- Fasi, attivita e lavorazioni con l'ORIGINALE NEL DATABASE (schema "codifica"), dopo CodificaDatabase.sql.
-- Si lancia solo dopo il si' di Francesco, come amministratore Entra del server, sul database dei dati,
-- con lo script dei comandi SQL col token (diviso sulle righe GO, un pezzo alla volta, si ferma al
-- primo errore). Solo ASCII. Rieseguibile: crea solo cio' che manca; procedure e viste con CREATE OR
-- ALTER; i GRANT ripetuti non cambiano niente. I MEMBRI dei ruoli non stanno qui (repository pubblico).
--
-- Cosa fa:
--  1. tabelle Versioni, Modifiche, Testi, UnitaMisura e la sequenza dei codici LAV;
--  2. Fasi, Attivita, Lavorazioni e LavorazioniFasi diventano tabelle TEMPORALI (la storia la scrive il
--     database, nelle tabelle ...Storia); le righe restano quelle che c'erano;
--  3. le procedure di modifica: si lavora in una VERSIONE IN BOZZA, una sola aperta per volta. Ogni
--     procedura di bozza controlla subito la modifica rigiocando tutta la bozza sulle tabelle vere in una
--     transazione che si annulla, e solo se regge la registra in Modifiche. Con @Prova = 1 controlla e
--     basta. La pubblicazione rigioca la bozza, fa i controlli d'insieme, da' i numeri di versione e
--     conferma. Le regole stanno quindi in un posto solo: codifica.ApplicaModifica;
--  4. il passaggio: PreparaPassaggio (testi, unita', versione d'origine, sequenza) e CambiaOriginale
--     (il segno codifica.Stato), solo amministratore e coi controlli che servono;
--  5. ruoli codifica_bozza e codifica_pubblica, piu' le letture nuove a codifica_lettura;
--  6. riscontro finale.
--
-- Fino a CambiaOriginale 'database' le procedure di modifica rifiutano: l'originale resta il file.
-- Nomi e chiavi con la grafia esatta: un nome nuovo uguale a uno che c'e' a meno delle maiuscole e'
-- rifiutato; le coppie e le unita' si cercano in binario (Latin1_General_100_BIN2).
-- "Un nome non cambia mai" (regola del master): nessuna procedura rinomina fasi, attivita o lavorazioni.
-- Nessun DELETE: una voce si spegne (InUso = 0), un legame si toglie con NelMaster = 0, una bozza si annulla.
-- "Chi lo chiede" (@Chi) e' un parametro di ogni procedura, oltre a ORIGINAL_LOGIN() che resta sempre
-- registrato (chi si e' collegato davvero; SUSER_SNAME() non si usa: su Azure SQL da' 40529 quando si
-- impersona un utente, come fa CollaudoCodificaPermessi.sql, e con l'impersonazione darebbe il nome sbagliato).
-- Una pagina dell'app potra' chiamarle dicendo per chi lo fa. Oggi nessun permesso alle funzioni.
-- Date e ore in UTC (SYSUTCDATETIME); il numero di versione AAAA-MM-GG.n usa la data italiana.
-- Collaudo: strumenti/CollaudoCodifica.ps1 controlla questo file (ASCII, oggetti, ruoli, nessun DELETE).

-- 1. Tabelle nuove e sequenza
IF OBJECT_ID('codifica.Versioni') IS NULL
CREATE TABLE codifica.Versioni (
    ID                  int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Versioni PRIMARY KEY,
    Origine             varchar(8)    NOT NULL CONSTRAINT CK_Versioni_Origine CHECK (Origine IN ('file', 'database')),
    Stato               varchar(10)   NOT NULL CONSTRAINT CK_Versioni_Stato CHECK (Stato IN ('bozza', 'pubblicata', 'annullata')),
    VersioneFasi        nvarchar(20)  NULL,     -- data alla pubblicazione
    VersioneLavorazioni nvarchar(20)  NULL,
    Motivo              nvarchar(400) NOT NULL,
    Decisione           nvarchar(400) NOT NULL, -- chi l'ha decisa e quando, come nei commenti degli script di oggi
    ApertaIl            datetime2(3)  NOT NULL CONSTRAINT DF_Versioni_ApertaIl DEFAULT (SYSUTCDATETIME()),
    ApertaDa            nvarchar(255) NOT NULL CONSTRAINT DF_Versioni_ApertaDa DEFAULT (ORIGINAL_LOGIN()),
    ChiApre             nvarchar(255) NULL,
    ChiusaIl            datetime2(3)  NULL,     -- pubblicata o annullata
    ChiusaDa            nvarchar(255) NULL,
    ChiChiude           nvarchar(255) NULL,
    ImprontaFasi        char(64)      NULL,     -- impronta dichiarata del FasiAttivita.json di questa versione
    ImprontaLavorazioni char(64)      NULL,
    Sha256Fasi          char(64)      NULL,     -- SHA-256 dei byte esportati
    Sha256Lavorazioni   char(64)      NULL,
    EsportataIl         datetime2(3)  NULL
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Versioni_UnaBozza' AND object_id = OBJECT_ID('codifica.Versioni'))
CREATE UNIQUE INDEX UX_Versioni_UnaBozza ON codifica.Versioni (Stato) WHERE Stato = 'bozza';
GO
IF OBJECT_ID('codifica.Modifiche') IS NULL
CREATE TABLE codifica.Modifiche (
    VersioneID  int           NOT NULL CONSTRAINT FK_Modifiche_Versione REFERENCES codifica.Versioni (ID),
    Ordine      int           NOT NULL,
    Tipo        varchar(30)   NOT NULL CONSTRAINT CK_Modifiche_Tipo CHECK (Tipo IN ('AggiungiFase', 'AggiungiAttivita',
                    'AggiungiLavorazione', 'AggiungiFaseALavorazione', 'TogliFaseDaLavorazione', 'SostituisciLavorazione',
                    'ImpostaInUso', 'CorreggiLavorazioni', 'CorreggiTesti')),
    Dati        nvarchar(max) NOT NULL CONSTRAINT CK_Modifiche_Dati CHECK (ISJSON(Dati) = 1),
    ChiLoChiede nvarchar(255) NULL,
    EseguitaDa  nvarchar(255) NOT NULL CONSTRAINT DF_Modifiche_Da DEFAULT (ORIGINAL_LOGIN()),
    EseguitaIl  datetime2(3)  NOT NULL CONSTRAINT DF_Modifiche_Il DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Modifiche PRIMARY KEY (VersioneID, Ordine)
);
GO
IF OBJECT_ID('codifica.Testi') IS NULL
CREATE TABLE codifica.Testi (
    Chiave         varchar(30)   NOT NULL CONSTRAINT PK_Testi PRIMARY KEY
                                 CONSTRAINT CK_Testi_Chiave CHECK (Chiave IN ('descrizioneFasi', 'descrizioneLavorazioni', 'mappaElencoPrecedente', 'fileFasi')),
    Testo          nvarchar(max) NOT NULL,
    VersioneMaster nvarchar(20)  NOT NULL,
    Modified       datetime2(3)  NOT NULL CONSTRAINT DF_Testi_Modified DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT CK_Testi_Mappa CHECK (Chiave <> 'mappaElencoPrecedente' OR ISJSON(Testo) = 1)
);
GO
-- Elenco chiuso delle unita' (Fatture, 17/12): cad., m, m2, m3, kg, t, ora, kW, kWp, a corpo. Nessuna unita'
-- vuota. La chiave e' in binario: Kg non e' kg. L'elenco lo fanno rispettare le procedure di modifica e la
-- pubblicazione, NON il carico dai file (il master di oggi ha unita' fuori elenco: le conta il passaggio).
IF OBJECT_ID('codifica.UnitaMisura') IS NULL
CREATE TABLE codifica.UnitaMisura (
    UM         nvarchar(10)  COLLATE Latin1_General_100_BIN2 NOT NULL CONSTRAINT PK_UnitaMisura PRIMARY KEY
                             CONSTRAINT CK_UnitaMisura_UM CHECK (LEN(UM) > 0),
    InUso      bit           NOT NULL CONSTRAINT DF_UnitaMisura_InUso DEFAULT (1),
    Modified   datetime2(3)  NOT NULL CONSTRAINT DF_UnitaMisura_Modified DEFAULT (SYSUTCDATETIME()),
    ModifiedBy nvarchar(255) NOT NULL CONSTRAINT DF_UnitaMisura_By DEFAULT (ORIGINAL_LOGIN())
);
GO
-- m2 e m3 con NCHAR(178) e NCHAR(179): il file resta ASCII. Rieseguibile: aggiunge solo le mancanti.
INSERT INTO codifica.UnitaMisura (UM)
SELECT v.UM FROM (VALUES (N'cad.'), (N'm'), (N'm' + NCHAR(178)), (N'm' + NCHAR(179)), (N'kg'), (N't'), (N'ora'), (N'kW'), (N'kWp'), (N'a corpo')) v (UM)
WHERE NOT EXISTS (SELECT 1 FROM codifica.UnitaMisura u WHERE u.UM = v.UM COLLATE Latin1_General_100_BIN2);
GO
-- Chi esegue: sulle tabelle gia' create da un lancio di prima i DEFAULT con SUSER_SNAME() si sostituiscono con
-- ORIGINAL_LOGIN() (CREATE TABLE non li cambia). Rieseguibile: tocca solo un DEFAULT che ha ancora SUSER_SNAME.
-- Cambia lo schema, non le righe: i nomi gia' registrati restano.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM sys.default_constraints WHERE name = 'DF_Versioni_ApertaDa' AND parent_object_id = OBJECT_ID('codifica.Versioni') AND definition LIKE '%suser[_]sname%')
BEGIN
    ALTER TABLE codifica.Versioni DROP CONSTRAINT DF_Versioni_ApertaDa;
    ALTER TABLE codifica.Versioni ADD CONSTRAINT DF_Versioni_ApertaDa DEFAULT (ORIGINAL_LOGIN()) FOR ApertaDa;
END;
IF EXISTS (SELECT 1 FROM sys.default_constraints WHERE name = 'DF_Modifiche_Da' AND parent_object_id = OBJECT_ID('codifica.Modifiche') AND definition LIKE '%suser[_]sname%')
BEGIN
    ALTER TABLE codifica.Modifiche DROP CONSTRAINT DF_Modifiche_Da;
    ALTER TABLE codifica.Modifiche ADD CONSTRAINT DF_Modifiche_Da DEFAULT (ORIGINAL_LOGIN()) FOR EseguitaDa;
END;
IF EXISTS (SELECT 1 FROM sys.default_constraints WHERE name = 'DF_UnitaMisura_By' AND parent_object_id = OBJECT_ID('codifica.UnitaMisura') AND definition LIKE '%suser[_]sname%')
BEGIN
    ALTER TABLE codifica.UnitaMisura DROP CONSTRAINT DF_UnitaMisura_By;
    ALTER TABLE codifica.UnitaMisura ADD CONSTRAINT DF_UnitaMisura_By DEFAULT (ORIGINAL_LOGIN()) FOR ModifiedBy;
END;
COMMIT;
GO
-- Il prossimo codice LAV. PreparaPassaggio la porta oltre il codice piu' alto caricato. Un codice preso
-- da una bozza poi annullata resta un buco: non si riusa.
IF OBJECT_ID('codifica.ProssimaLavorazione') IS NULL
CREATE SEQUENCE codifica.ProssimaLavorazione AS int START WITH 1 INCREMENT BY 1 MINVALUE 1 MAXVALUE 99999 NO CYCLE CACHE 10;
GO

-- 2. Tabelle temporali. Le colonne di periodo sono HIDDEN: le letture con l'elenco delle colonne non
--    cambiano. DATA_CONSISTENCY_CHECK su tabelle gia' piene.
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE object_id = OBJECT_ID('codifica.Fasi') AND temporal_type = 2)
BEGIN
    IF COL_LENGTH('codifica.Fasi', 'ValidoDa') IS NULL
        EXEC(N'ALTER TABLE codifica.Fasi ADD
            ValidoDa datetime2(7) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL CONSTRAINT DF_Fasi_ValidoDa DEFAULT (SYSUTCDATETIME()),
            ValidoA  datetime2(7) GENERATED ALWAYS AS ROW END   HIDDEN NOT NULL CONSTRAINT DF_Fasi_ValidoA  DEFAULT (CONVERT(datetime2(7), ''9999-12-31 23:59:59.9999999'')),
            PERIOD FOR SYSTEM_TIME (ValidoDa, ValidoA);');
    EXEC(N'ALTER TABLE codifica.Fasi SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = codifica.FasiStoria, DATA_CONSISTENCY_CHECK = ON));');
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE object_id = OBJECT_ID('codifica.Attivita') AND temporal_type = 2)
BEGIN
    IF COL_LENGTH('codifica.Attivita', 'ValidoDa') IS NULL
        EXEC(N'ALTER TABLE codifica.Attivita ADD
            ValidoDa datetime2(7) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL CONSTRAINT DF_Attivita_ValidoDa DEFAULT (SYSUTCDATETIME()),
            ValidoA  datetime2(7) GENERATED ALWAYS AS ROW END   HIDDEN NOT NULL CONSTRAINT DF_Attivita_ValidoA  DEFAULT (CONVERT(datetime2(7), ''9999-12-31 23:59:59.9999999'')),
            PERIOD FOR SYSTEM_TIME (ValidoDa, ValidoA);');
    EXEC(N'ALTER TABLE codifica.Attivita SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = codifica.AttivitaStoria, DATA_CONSISTENCY_CHECK = ON));');
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE object_id = OBJECT_ID('codifica.Lavorazioni') AND temporal_type = 2)
BEGIN
    IF COL_LENGTH('codifica.Lavorazioni', 'ValidoDa') IS NULL
        EXEC(N'ALTER TABLE codifica.Lavorazioni ADD
            ValidoDa datetime2(7) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL CONSTRAINT DF_Lavorazioni_ValidoDa DEFAULT (SYSUTCDATETIME()),
            ValidoA  datetime2(7) GENERATED ALWAYS AS ROW END   HIDDEN NOT NULL CONSTRAINT DF_Lavorazioni_ValidoA  DEFAULT (CONVERT(datetime2(7), ''9999-12-31 23:59:59.9999999'')),
            PERIOD FOR SYSTEM_TIME (ValidoDa, ValidoA);');
    EXEC(N'ALTER TABLE codifica.Lavorazioni SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = codifica.LavorazioniStoria, DATA_CONSISTENCY_CHECK = ON));');
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE object_id = OBJECT_ID('codifica.LavorazioniFasi') AND temporal_type = 2)
BEGIN
    IF COL_LENGTH('codifica.LavorazioniFasi', 'ValidoDa') IS NULL
        EXEC(N'ALTER TABLE codifica.LavorazioniFasi ADD
            ValidoDa datetime2(7) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL CONSTRAINT DF_LavorazioniFasi_ValidoDa DEFAULT (SYSUTCDATETIME()),
            ValidoA  datetime2(7) GENERATED ALWAYS AS ROW END   HIDDEN NOT NULL CONSTRAINT DF_LavorazioniFasi_ValidoA  DEFAULT (CONVERT(datetime2(7), ''9999-12-31 23:59:59.9999999'')),
            PERIOD FOR SYSTEM_TIME (ValidoDa, ValidoA);');
    EXEC(N'ALTER TABLE codifica.LavorazioniFasi SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = codifica.LavorazioniFasiStoria, DATA_CONSISTENCY_CHECK = ON));');
END;
GO

-- 3. I testi dell'esportazione dell'ultima versione pubblicata, in un JSON solo (lo legge CodificaEsporta).
CREATE OR ALTER VIEW codifica.VistaTestiEsportazione AS
SELECT v.ID AS VersioneID, v.VersioneFasi, v.VersioneLavorazioni,
       (SELECT v.VersioneFasi AS [fasiAttivita.versione],
               (SELECT Testo FROM codifica.Testi WHERE Chiave = 'descrizioneFasi') AS [fasiAttivita.descrizione],
               JSON_QUERY((SELECT Testo FROM codifica.Testi WHERE Chiave = 'mappaElencoPrecedente')) AS [fasiAttivita.mappaElencoPrecedente],
               v.VersioneLavorazioni AS [lavorazioni.versione],
               (SELECT Testo FROM codifica.Testi WHERE Chiave = 'descrizioneLavorazioni') AS [lavorazioni.descrizione],
               (SELECT Testo FROM codifica.Testi WHERE Chiave = 'fileFasi') AS [lavorazioni.fileFasi]
        FOR JSON PATH, WITHOUT_ARRAY_WRAPPER) AS Json
FROM codifica.Versioni v
WHERE v.ID = (SELECT MAX(ID) FROM codifica.Versioni WHERE Stato = 'pubblicata');
GO

-- 4. Le regole: UNA modifica sulle tabelle vere, coi controlli. Interna: nessun permesso a nessuno.
--    Errori 51000-51099. @VF e @VL sono le versioni scritte in VersioneMaster ('bozza' nelle prove).
CREATE OR ALTER PROCEDURE codifica.ApplicaModifica
    @Tipo varchar(30), @Dati nvarchar(max), @VF nvarchar(20), @VL nvarchar(20)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @Ora datetime2(3) = SYSUTCDATETIME();
    DECLARE @Nome nvarchar(4000) = JSON_VALUE(@Dati, '$.nome'),
            @Fase nvarchar(4000) = JSON_VALUE(@Dati, '$.fase'),
            @Att  nvarchar(4000) = JSON_VALUE(@Dati, '$.attivita'),
            @Cod  nvarchar(4000) = JSON_VALUE(@Dati, '$.codice'),
            @Orig nvarchar(4000) = JSON_VALUE(@Dati, '$.origine');

    IF @Tipo = 'AggiungiFase'
    BEGIN
        DECLARE @Ambito nvarchar(4000) = JSON_VALUE(@Dati, '$.ambito');
        IF @Nome IS NULL OR LEN(@Nome) = 0 OR LEN(@Nome) > 60 OR @Nome <> LTRIM(RTRIM(@Nome)) OR DATALENGTH(@Nome) <> DATALENGTH(LTRIM(RTRIM(@Nome)))
            THROW 51001, N'AggiungiFase: nome vuoto, oltre 60 caratteri o con spazi ai lati.', 1;
        IF @Ambito IS NULL OR @Ambito COLLATE Latin1_General_100_BIN2 NOT IN (N'cantiere', N'urbanizzazione', N'generale')
            THROW 51002, N'AggiungiFase: ambito fuori elenco (cantiere, urbanizzazione, generale).', 1;
        IF EXISTS (SELECT 1 FROM codifica.Fasi WHERE Nome COLLATE Latin1_General_100_CI_AS = @Nome COLLATE Latin1_General_100_CI_AS)
            THROW 51003, N'AggiungiFase: una fase con questo nome c''e'' gia'', anche solo a meno delle maiuscole.', 1;
        INSERT INTO codifica.Fasi (Nome, Ambito, InUso, NelMaster, Ordine, VersioneMaster, Modified)
        SELECT @Nome, @Ambito, 1, 1, ISNULL(MAX(Ordine), 0) + 1, @VF, @Ora FROM codifica.Fasi;
        RETURN;
    END;

    IF @Tipo = 'AggiungiAttivita'
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM codifica.Fasi WHERE Nome COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2 AND NelMaster = 1 AND InUso = 1)
            THROW 51004, N'AggiungiAttivita: la fase non c''e'' o non e'' in uso (grafia esatta).', 1;
        IF @Nome IS NULL OR LEN(@Nome) = 0 OR LEN(@Nome) > 120 OR DATALENGTH(@Nome) <> DATALENGTH(LTRIM(RTRIM(@Nome))) OR @Orig IS NULL OR LEN(@Orig) > 40
            THROW 51005, N'AggiungiAttivita: nome vuoto, oltre 120 caratteri o con spazi ai lati, oppure origine mancante o oltre 40.', 1;
        IF EXISTS (SELECT 1 FROM codifica.Attivita WHERE Fase COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2
                     AND Nome COLLATE Latin1_General_100_CI_AS = @Nome COLLATE Latin1_General_100_CI_AS)
            THROW 51006, N'AggiungiAttivita: in questa fase un''attivita con questo nome c''e'' gia'', anche solo a meno delle maiuscole.', 1;
        INSERT INTO codifica.Attivita (Fase, Nome, InUso, NelMaster, Origine, Ordine, VersioneMaster, Modified)
        SELECT f.Nome, @Nome, 1, 1, @Orig,
               ISNULL((SELECT MAX(Ordine) FROM codifica.Attivita a WHERE a.Fase = f.Nome), 0) + 1, @VF, @Ora
        FROM codifica.Fasi f WHERE f.Nome COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2;
        RETURN;
    END;

    IF @Tipo = 'AggiungiLavorazione'
    BEGIN
        DECLARE @UM nvarchar(4000) = JSON_VALUE(@Dati, '$.um'), @TipoL nvarchar(4000) = JSON_VALUE(@Dati, '$.tipo');
        DECLARE @FL TABLE (Fase nvarchar(4000) COLLATE DATABASE_DEFAULT);
        INSERT INTO @FL SELECT value FROM OPENJSON(@Dati, '$.fasi');
        IF @Cod IS NULL OR @Cod NOT LIKE 'LAV[0-9][0-9][0-9][0-9][0-9]' OR LEN(@Cod) <> 8 OR EXISTS (SELECT 1 FROM codifica.Lavorazioni WHERE Codice = @Cod)
            THROW 51007, N'AggiungiLavorazione: codice fuori forma o gia'' dato.', 1;
        IF @Nome IS NULL OR LEN(@Nome) = 0 OR LEN(@Nome) > 200 OR DATALENGTH(@Nome) <> DATALENGTH(LTRIM(RTRIM(@Nome))) OR @Orig IS NULL OR LEN(@Orig) > 40
            THROW 51008, N'AggiungiLavorazione: nome vuoto, oltre 200 caratteri o con spazi ai lati, oppure origine mancante o oltre 40.', 1;
        IF @UM IS NULL OR NOT EXISTS (SELECT 1 FROM codifica.UnitaMisura WHERE UM = @UM COLLATE Latin1_General_100_BIN2 AND InUso = 1)
            THROW 51009, N'Unita'' di misura fuori dall''elenco delle unita'' in uso (grafia esatta).', 1;
        IF @TipoL IS NULL OR @TipoL COLLATE Latin1_General_100_BIN2 NOT IN (N'Lavorazione', N'Fornitura', N'Posa', N'Consumo')
            THROW 51010, N'Tipo fuori elenco (Lavorazione, Fornitura, Posa, Consumo).', 1;
        IF NOT EXISTS (SELECT 1 FROM @FL) OR EXISTS (SELECT Fase FROM @FL GROUP BY Fase HAVING COUNT(*) > 1)
            THROW 51011, N'AggiungiLavorazione: servono una o piu'' fasi, senza ripetizioni.', 1;
        IF EXISTS (SELECT 1 FROM @FL x WHERE NOT EXISTS (
                SELECT 1 FROM codifica.Attivita a JOIN codifica.Fasi f ON f.Nome = a.Fase
                WHERE a.Fase COLLATE Latin1_General_100_BIN2 = x.Fase COLLATE Latin1_General_100_BIN2
                  AND a.Nome COLLATE Latin1_General_100_BIN2 = @Att COLLATE Latin1_General_100_BIN2
                  AND a.NelMaster = 1 AND a.InUso = 1 AND f.NelMaster = 1 AND f.InUso = 1))
            THROW 51012, N'Una coppia fase e attivita che non c''e'' o non e'' in uso (grafia esatta).', 1;
        IF EXISTS (SELECT 1 FROM codifica.Lavorazioni WHERE InUso = 1 AND NelMaster = 1
                     AND Attivita COLLATE Latin1_General_100_BIN2 = @Att COLLATE Latin1_General_100_BIN2
                     AND Nome COLLATE Latin1_General_100_CI_AS = @Nome COLLATE Latin1_General_100_CI_AS)
            THROW 51013, N'AggiungiLavorazione: nella stessa attivita c''e'' gia'' una lavorazione in uso con questo nome.', 1;
        INSERT INTO codifica.Lavorazioni (Codice, Attivita, Nome, UM, Tipo, Origine, InUso, NelMaster, SostituitaDa, VersioneMaster, Modified)
        VALUES (@Cod, @Att, @Nome, @UM, @TipoL, @Orig, 1, 1, NULL, @VL, @Ora);
        INSERT INTO codifica.LavorazioniFasi (Codice, Fase, NelMaster, VersioneMaster, Modified)
        SELECT @Cod, f.Nome, 1, @VL, @Ora FROM @FL x JOIN codifica.Fasi f ON f.Nome COLLATE Latin1_General_100_BIN2 = x.Fase COLLATE Latin1_General_100_BIN2;
        RETURN;
    END;

    IF @Tipo IN ('AggiungiFaseALavorazione', 'TogliFaseDaLavorazione', 'SostituisciLavorazione', 'ImpostaInUso')
       AND JSON_VALUE(@Dati, '$.oggetto') IS DISTINCT FROM N'fase' AND JSON_VALUE(@Dati, '$.oggetto') IS DISTINCT FROM N'attivita'
       AND NOT EXISTS (SELECT 1 FROM codifica.Lavorazioni WHERE Codice = @Cod AND NelMaster = 1)
        THROW 51014, N'La lavorazione non c''e''.', 1;

    IF @Tipo = 'AggiungiFaseALavorazione'
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM codifica.Lavorazioni l JOIN codifica.Attivita a ON a.Nome COLLATE Latin1_General_100_BIN2 = l.Attivita COLLATE Latin1_General_100_BIN2
                       JOIN codifica.Fasi f ON f.Nome = a.Fase
                       WHERE l.Codice = @Cod AND a.Fase COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2
                         AND a.NelMaster = 1 AND a.InUso = 1 AND f.NelMaster = 1 AND f.InUso = 1)
            THROW 51012, N'Una coppia fase e attivita che non c''e'' o non e'' in uso (grafia esatta).', 1;
        IF EXISTS (SELECT 1 FROM codifica.LavorazioniFasi WHERE Codice = @Cod AND Fase COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2 AND NelMaster = 1)
            THROW 51015, N'AggiungiFaseALavorazione: la lavorazione e'' gia'' in questa fase.', 1;
        UPDATE codifica.LavorazioniFasi SET NelMaster = 1, VersioneMaster = @VL, Modified = @Ora
        WHERE Codice = @Cod AND Fase COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2;
        IF @@ROWCOUNT = 0
            INSERT INTO codifica.LavorazioniFasi (Codice, Fase, NelMaster, VersioneMaster, Modified)
            SELECT @Cod, Nome, 1, @VL, @Ora FROM codifica.Fasi WHERE Nome COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2;
        RETURN;
    END;

    IF @Tipo = 'TogliFaseDaLavorazione'
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM codifica.LavorazioniFasi WHERE Codice = @Cod AND Fase COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2 AND NelMaster = 1)
            THROW 51016, N'TogliFaseDaLavorazione: la lavorazione non e'' in questa fase.', 1;
        IF (SELECT COUNT(*) FROM codifica.LavorazioniFasi WHERE Codice = @Cod AND NelMaster = 1) = 1
            THROW 51017, N'TogliFaseDaLavorazione: e'' l''ultima fase della lavorazione; una lavorazione non resta senza fase.', 1;
        UPDATE codifica.LavorazioniFasi SET NelMaster = 0, VersioneMaster = @VL, Modified = @Ora
        WHERE Codice = @Cod AND Fase COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2;
        RETURN;
    END;

    IF @Tipo = 'SostituisciLavorazione'
    BEGIN
        DECLARE @Nuova nvarchar(4000) = JSON_VALUE(@Dati, '$.nuova');
        IF @Nuova = @Cod OR NOT EXISTS (SELECT 1 FROM codifica.Lavorazioni WHERE Codice = @Nuova AND NelMaster = 1 AND InUso = 1 AND SostituitaDa IS NULL)
            THROW 51018, N'SostituisciLavorazione: la nuova deve esistere, essere in uso, non essere sostituita e non essere la stessa.', 1;
        IF EXISTS (SELECT 1 FROM codifica.Lavorazioni WHERE Codice = @Cod AND SostituitaDa IS NOT NULL)
            THROW 51019, N'SostituisciLavorazione: la lavorazione e'' gia'' sostituita.', 1;
        UPDATE codifica.Lavorazioni SET InUso = 0, SostituitaDa = @Nuova, VersioneMaster = @VL, Modified = @Ora WHERE Codice = @Cod;
        RETURN;
    END;

    IF @Tipo = 'ImpostaInUso'
    BEGIN
        DECLARE @Ogg nvarchar(4000) = JSON_VALUE(@Dati, '$.oggetto'), @Si bit = TRY_CAST(JSON_VALUE(@Dati, '$.inUso') AS bit);
        IF @Si IS NULL THROW 51026, N'ImpostaInUso: inUso deve essere true o false.', 1;
        IF @Ogg = N'fase'
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM codifica.Fasi WHERE Nome COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2 AND NelMaster = 1)
                THROW 51020, N'ImpostaInUso: la voce non c''e'' (grafia esatta).', 1;
            IF EXISTS (SELECT 1 FROM codifica.Fasi WHERE Nome COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2 AND InUso = @Si)
                THROW 51025, N'ImpostaInUso: la voce e'' gia'' cosi''.', 1;
            IF @Si = 0 AND EXISTS (SELECT 1 FROM codifica.Attivita WHERE Fase COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2 AND NelMaster = 1 AND InUso = 1)
                THROW 51021, N'ImpostaInUso: la fase ha attivita in uso; prima si spengono quelle.', 1;
            UPDATE codifica.Fasi SET InUso = @Si, VersioneMaster = @VF, Modified = @Ora WHERE Nome COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2;
            RETURN;
        END;
        IF @Ogg = N'attivita'
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM codifica.Attivita WHERE Fase COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2
                             AND Nome COLLATE Latin1_General_100_BIN2 = @Att COLLATE Latin1_General_100_BIN2 AND NelMaster = 1)
                THROW 51020, N'ImpostaInUso: la voce non c''e'' (grafia esatta).', 1;
            IF EXISTS (SELECT 1 FROM codifica.Attivita WHERE Fase COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2
                         AND Nome COLLATE Latin1_General_100_BIN2 = @Att COLLATE Latin1_General_100_BIN2 AND InUso = @Si)
                THROW 51025, N'ImpostaInUso: la voce e'' gia'' cosi''.', 1;
            IF @Si = 0 AND EXISTS (SELECT 1 FROM codifica.LavorazioniFasi lf JOIN codifica.Lavorazioni l ON l.Codice = lf.Codice
                                   WHERE lf.NelMaster = 1 AND l.NelMaster = 1 AND l.InUso = 1
                                     AND lf.Fase COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2
                                     AND l.Attivita COLLATE Latin1_General_100_BIN2 = @Att COLLATE Latin1_General_100_BIN2)
                THROW 51022, N'ImpostaInUso: l''attivita ha lavorazioni in uso in questa fase; prima si spengono o si tolgono da questa fase.', 1;
            IF @Si = 1 AND EXISTS (SELECT 1 FROM codifica.Fasi WHERE Nome COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2 AND InUso = 0)
                THROW 51023, N'ImpostaInUso: la fase e'' spenta; prima si accende quella.', 1;
            UPDATE codifica.Attivita SET InUso = @Si, VersioneMaster = @VF, Modified = @Ora
            WHERE Fase COLLATE Latin1_General_100_BIN2 = @Fase COLLATE Latin1_General_100_BIN2 AND Nome COLLATE Latin1_General_100_BIN2 = @Att COLLATE Latin1_General_100_BIN2;
            RETURN;
        END;
        IF @Ogg = N'lavorazione'
        BEGIN
            IF EXISTS (SELECT 1 FROM codifica.Lavorazioni WHERE Codice = @Cod AND InUso = @Si)
                THROW 51025, N'ImpostaInUso: la voce e'' gia'' cosi''.', 1;
            IF @Si = 1 AND EXISTS (SELECT 1 FROM codifica.Lavorazioni WHERE Codice = @Cod AND SostituitaDa IS NOT NULL)
                THROW 51024, N'ImpostaInUso: una lavorazione sostituita non si riaccende.', 1;
            IF @Si = 1 AND EXISTS (SELECT 1 FROM codifica.LavorazioniFasi lf JOIN codifica.Lavorazioni l ON l.Codice = lf.Codice
                                   WHERE lf.Codice = @Cod AND lf.NelMaster = 1 AND NOT EXISTS (
                                       SELECT 1 FROM codifica.Attivita a JOIN codifica.Fasi f ON f.Nome = a.Fase
                                       WHERE a.Fase = lf.Fase AND a.Nome COLLATE Latin1_General_100_BIN2 = l.Attivita COLLATE Latin1_General_100_BIN2
                                         AND a.InUso = 1 AND a.NelMaster = 1 AND f.InUso = 1))
                THROW 51012, N'Una coppia fase e attivita che non c''e'' o non e'' in uso (grafia esatta).', 1;
            UPDATE codifica.Lavorazioni SET InUso = @Si, VersioneMaster = @VL, Modified = @Ora WHERE Codice = @Cod;
            RETURN;
        END;
        THROW 51027, N'ImpostaInUso: oggetto fuori elenco (fase, attivita, lavorazione).', 1;
    END;

    IF @Tipo = 'CorreggiLavorazioni'
    BEGIN
        -- Solo unita', tipo e origine; un campo assente o null resta com'e'. Mai nome, attivita o codice.
        DECLARE @E TABLE (Codice nvarchar(4000) COLLATE DATABASE_DEFAULT, UM nvarchar(4000) COLLATE DATABASE_DEFAULT,
                          Tipo nvarchar(4000) COLLATE DATABASE_DEFAULT, Origine nvarchar(4000) COLLATE DATABASE_DEFAULT,
                          Vietati int);
        INSERT INTO @E
        SELECT Codice, UM, Tipo, Origine,
               CASE WHEN JSON_VALUE(e.value, '$.nome') IS NOT NULL OR JSON_VALUE(e.value, '$.attivita') IS NOT NULL THEN 1 ELSE 0 END
        FROM OPENJSON(@Dati, '$.elenco') e
        CROSS APPLY OPENJSON(e.value) WITH (Codice nvarchar(4000) '$.codice', UM nvarchar(4000) '$.um',
                                            Tipo nvarchar(4000) '$.tipo', Origine nvarchar(4000) '$.origine');
        IF NOT EXISTS (SELECT 1 FROM @E) THROW 51029, N'CorreggiLavorazioni: elenco vuoto.', 1;
        IF EXISTS (SELECT 1 FROM @E WHERE Vietati = 1) THROW 51030, N'CorreggiLavorazioni: nome e attivita non si correggono (un nome non cambia mai).', 1;
        IF EXISTS (SELECT 1 FROM @E WHERE UM IS NULL AND Tipo IS NULL AND Origine IS NULL) THROW 51028, N'CorreggiLavorazioni: una riga senza niente da correggere.', 1;
        IF EXISTS (SELECT Codice FROM @E GROUP BY Codice HAVING COUNT(*) > 1) THROW 51031, N'CorreggiLavorazioni: lo stesso codice due volte.', 1;
        IF EXISTS (SELECT 1 FROM @E e WHERE NOT EXISTS (SELECT 1 FROM codifica.Lavorazioni l WHERE l.Codice = e.Codice AND l.NelMaster = 1))
            THROW 51014, N'La lavorazione non c''e''.', 1;
        IF EXISTS (SELECT 1 FROM @E e WHERE e.UM IS NOT NULL AND NOT EXISTS (SELECT 1 FROM codifica.UnitaMisura u WHERE u.UM = e.UM COLLATE Latin1_General_100_BIN2 AND u.InUso = 1))
            THROW 51009, N'Unita'' di misura fuori dall''elenco delle unita'' in uso (grafia esatta).', 1;
        IF EXISTS (SELECT 1 FROM @E WHERE Tipo IS NOT NULL AND Tipo COLLATE Latin1_General_100_BIN2 NOT IN (N'Lavorazione', N'Fornitura', N'Posa', N'Consumo'))
            THROW 51010, N'Tipo fuori elenco (Lavorazione, Fornitura, Posa, Consumo).', 1;
        IF EXISTS (SELECT 1 FROM @E WHERE LEN(Origine) > 40) THROW 51032, N'CorreggiLavorazioni: origine oltre 40 caratteri.', 1;
        UPDATE l SET UM = ISNULL(e.UM, l.UM), Tipo = ISNULL(e.Tipo, l.Tipo), Origine = ISNULL(e.Origine, l.Origine),
                     VersioneMaster = @VL, Modified = @Ora
        FROM codifica.Lavorazioni l JOIN @E e ON e.Codice = l.Codice;
        RETURN;
    END;

    IF @Tipo = 'CorreggiTesti'
    BEGIN
        -- OPENJSON con nvarchar(max): JSON_VALUE darebbe NULL oltre 4000 caratteri.
        DECLARE @Chiave nvarchar(4000) = JSON_VALUE(@Dati, '$.chiave'),
                @Testo nvarchar(max) = COALESCE(JSON_QUERY(@Dati, '$.testo'), (SELECT t FROM OPENJSON(@Dati) WITH (t nvarchar(max) '$.testo')));
        IF @Chiave IS NULL OR @Chiave COLLATE Latin1_General_100_BIN2 NOT IN (N'descrizioneFasi', N'descrizioneLavorazioni', N'mappaElencoPrecedente')
            THROW 51033, N'CorreggiTesti: chiave fuori elenco (descrizioneFasi, descrizioneLavorazioni, mappaElencoPrecedente).', 1;
        IF @Testo IS NULL OR LEN(@Testo) = 0 THROW 51034, N'CorreggiTesti: testo vuoto.', 1;
        IF @Chiave = N'mappaElencoPrecedente' AND (ISJSON(@Testo) <> 1 OR LEFT(LTRIM(@Testo), 1) <> N'[')
            THROW 51035, N'CorreggiTesti: la mappa deve essere un elenco JSON.', 1;
        UPDATE codifica.Testi SET Testo = @Testo, VersioneMaster = CASE WHEN @Chiave = N'descrizioneLavorazioni' THEN @VL ELSE @VF END, Modified = @Ora
        WHERE Chiave = @Chiave;
        IF @@ROWCOUNT = 0 THROW 51036, N'CorreggiTesti: i testi non ci sono ancora (manca PreparaPassaggio).', 1;
        RETURN;
    END;

    THROW 51099, N'Modifica di un tipo non previsto.', 1;
END;
GO

-- Rigioca tutta la bozza aperta sulle tabelle vere. Interna. Va chiamata dentro una transazione.
CREATE OR ALTER PROCEDURE codifica.ApplicaBozza
    @VersioneID int, @VF nvarchar(20), @VL nvarchar(20)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF @@TRANCOUNT = 0 THROW 51090, N'ApplicaBozza va chiamata dentro una transazione.', 1;
    DECLARE @i int = 0, @Tipo varchar(30), @Dati nvarchar(max);
    WHILE 1 = 1
    BEGIN
        SELECT TOP 1 @i = Ordine, @Tipo = Tipo, @Dati = Dati FROM codifica.Modifiche
        WHERE VersioneID = @VersioneID AND Ordine > @i ORDER BY Ordine;
        IF @@ROWCOUNT = 0 BREAK;
        EXEC codifica.ApplicaModifica @Tipo, @Dati, @VF, @VL;
    END;
END;
GO

-- Registra una modifica nella bozza aperta, dopo averla provata insieme a quelle di prima. Interna.
CREATE OR ALTER PROCEDURE codifica.RegistraModifica
    @Tipo varchar(30), @Dati nvarchar(max), @Prova bit, @Chi nvarchar(255)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF @@TRANCOUNT > 0 THROW 51091, N'Le procedure di modifica non si chiamano dentro una transazione aperta.', 1;
    IF NOT EXISTS (SELECT 1 FROM codifica.Stato WHERE Originale = 'database')
        THROW 51092, N'L''originale e'' ancora il file: le modifiche si fanno sul master, finche'' non c''e'' il passaggio.', 1;
    DECLARE @V int = (SELECT ID FROM codifica.Versioni WHERE Stato = 'bozza');
    IF @V IS NULL THROW 51093, N'Nessuna versione in bozza: prima ApriVersione.', 1;
    BEGIN TRANSACTION;
        EXEC codifica.ApplicaBozza @V, N'bozza', N'bozza';
        EXEC codifica.ApplicaModifica @Tipo, @Dati, N'bozza', N'bozza';
    ROLLBACK TRANSACTION;
    DECLARE @Ordine int = NULL;
    IF @Prova = 0
    BEGIN
        SELECT @Ordine = ISNULL(MAX(Ordine), 0) + 1 FROM codifica.Modifiche WHERE VersioneID = @V;
        INSERT INTO codifica.Modifiche (VersioneID, Ordine, Tipo, Dati, ChiLoChiede) VALUES (@V, @Ordine, @Tipo, @Dati, @Chi);
    END;
    SELECT CASE WHEN @Prova = 1 THEN N'prova riuscita, niente scritto' ELSE N'registrata nella bozza' END AS Esito,
           @V AS VersioneID, @Ordine AS Ordine, @Tipo AS Tipo, @Dati AS Dati;
END;
GO

-- 5. Le procedure di bozza (ruolo codifica_bozza). Ognuna fa il JSON della modifica e la registra.
CREATE OR ALTER PROCEDURE codifica.ApriVersione
    @Motivo nvarchar(400), @Decisione nvarchar(400), @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM codifica.Stato WHERE Originale = 'database')
        THROW 51092, N'L''originale e'' ancora il file: le modifiche si fanno sul master, finche'' non c''e'' il passaggio.', 1;
    IF LEN(ISNULL(@Motivo, N'')) = 0 OR LEN(ISNULL(@Decisione, N'')) = 0 THROW 51094, N'ApriVersione: servono motivo e decisione.', 1;
    IF EXISTS (SELECT 1 FROM codifica.Versioni WHERE Stato = 'bozza') THROW 51095, N'ApriVersione: c''e'' gia'' una bozza aperta; si pubblica o si annulla prima.', 1;
    INSERT INTO codifica.Versioni (Origine, Stato, Motivo, Decisione, ChiApre) VALUES ('database', 'bozza', @Motivo, @Decisione, @Chi);
    SELECT N'bozza aperta' AS Esito, CAST(SCOPE_IDENTITY() AS int) AS VersioneID;
END;
GO
CREATE OR ALTER PROCEDURE codifica.AggiungiFase
    @Nome nvarchar(60), @Ambito nvarchar(20), @Prova bit = 0, @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Dati nvarchar(max) = (SELECT @Nome AS nome, @Ambito AS ambito FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
    EXEC codifica.RegistraModifica 'AggiungiFase', @Dati, @Prova, @Chi;
END;
GO
CREATE OR ALTER PROCEDURE codifica.AggiungiAttivita
    @Fase nvarchar(60), @Nome nvarchar(120), @Origine nvarchar(40), @Prova bit = 0, @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Dati nvarchar(max) = (SELECT @Fase AS fase, @Nome AS nome, @Origine AS origine FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
    EXEC codifica.RegistraModifica 'AggiungiAttivita', @Dati, @Prova, @Chi;
END;
GO
-- @Fasi: elenco JSON dei nomi delle fasi, per esempio ["Lotto1","Lotto2"]. Il codice lo da' la sequenza
-- (con @Prova = 1 si mostra il codice provvisorio, senza consumare la sequenza).
CREATE OR ALTER PROCEDURE codifica.AggiungiLavorazione
    @Fasi nvarchar(max), @Attivita nvarchar(120), @Nome nvarchar(200), @UM nvarchar(10), @Tipo nvarchar(20),
    @Origine nvarchar(40), @Prova bit = 0, @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF ISJSON(@Fasi) <> 1 OR LEFT(LTRIM(@Fasi), 1) <> N'[' THROW 51011, N'AggiungiLavorazione: servono una o piu'' fasi, senza ripetizioni.', 1;
    DECLARE @n int;
    IF @Prova = 1
        SELECT @n = ISNULL(MAX(CAST(SUBSTRING(Codice, 4, 5) AS int)), 0) + 1 FROM codifica.Lavorazioni;
    ELSE
        SET @n = NEXT VALUE FOR codifica.ProssimaLavorazione;
    DECLARE @Codice char(8) = 'LAV' + RIGHT('00000' + CAST(@n AS varchar(5)), 5);
    DECLARE @Dati nvarchar(max) = (SELECT @Codice AS codice, JSON_QUERY(@Fasi) AS fasi, @Attivita AS attivita, @Nome AS nome,
                                          @UM AS um, @Tipo AS tipo, @Origine AS origine
                                   FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
    EXEC codifica.RegistraModifica 'AggiungiLavorazione', @Dati, @Prova, @Chi;
END;
GO
CREATE OR ALTER PROCEDURE codifica.AggiungiFaseALavorazione
    @Codice char(8), @Fase nvarchar(60), @Prova bit = 0, @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Dati nvarchar(max) = (SELECT @Codice AS codice, @Fase AS fase FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
    EXEC codifica.RegistraModifica 'AggiungiFaseALavorazione', @Dati, @Prova, @Chi;
END;
GO
CREATE OR ALTER PROCEDURE codifica.TogliFaseDaLavorazione
    @Codice char(8), @Fase nvarchar(60), @Prova bit = 0, @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Dati nvarchar(max) = (SELECT @Codice AS codice, @Fase AS fase FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
    EXEC codifica.RegistraModifica 'TogliFaseDaLavorazione', @Dati, @Prova, @Chi;
END;
GO
CREATE OR ALTER PROCEDURE codifica.SostituisciLavorazione
    @Codice char(8), @Nuova char(8), @Prova bit = 0, @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Dati nvarchar(max) = (SELECT @Codice AS codice, @Nuova AS nuova FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
    EXEC codifica.RegistraModifica 'SostituisciLavorazione', @Dati, @Prova, @Chi;
END;
GO
-- @Oggetto: 'fase' (con @Fase), 'attivita' (con @Fase e @Attivita), 'lavorazione' (con @Codice).
CREATE OR ALTER PROCEDURE codifica.ImpostaInUso
    @Oggetto nvarchar(20), @InUso bit, @Fase nvarchar(60) = NULL, @Attivita nvarchar(120) = NULL, @Codice char(8) = NULL,
    @Prova bit = 0, @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Dati nvarchar(max) = (SELECT @Oggetto AS oggetto, @InUso AS inUso, @Fase AS fase, @Attivita AS attivita, @Codice AS codice
                                   FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
    EXEC codifica.RegistraModifica 'ImpostaInUso', @Dati, @Prova, @Chi;
END;
GO
-- Una lavorazione: unita', tipo, origine (NULL = resta com'e').
CREATE OR ALTER PROCEDURE codifica.CorreggiLavorazione
    @Codice char(8), @UM nvarchar(10) = NULL, @Tipo nvarchar(20) = NULL, @Origine nvarchar(40) = NULL,
    @Prova bit = 0, @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    -- Senza INCLUDE_NULL_VALUES: un campo NULL resta fuori, quindi resta com'e'.
    DECLARE @Dati nvarchar(max) = N'{"elenco":' + (SELECT @Codice AS codice, @UM AS um, @Tipo AS tipo, @Origine AS origine FOR JSON PATH) + N'}';
    EXEC codifica.RegistraModifica 'CorreggiLavorazioni', @Dati, @Prova, @Chi;
END;
GO
-- Un elenco: [{"codice":"LAV00001","um":"m2"}, ...]. Gli stessi controlli, in una modifica sola.
CREATE OR ALTER PROCEDURE codifica.CorreggiLavorazioni
    @Elenco nvarchar(max), @Prova bit = 0, @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF ISJSON(@Elenco) <> 1 OR LEFT(LTRIM(@Elenco), 1) <> N'[' THROW 51029, N'CorreggiLavorazioni: elenco vuoto.', 1;
    DECLARE @Dati nvarchar(max) = N'{"elenco":' + @Elenco + N'}';
    EXEC codifica.RegistraModifica 'CorreggiLavorazioni', @Dati, @Prova, @Chi;
END;
GO
-- @Chiave: descrizioneFasi, descrizioneLavorazioni o mappaElencoPrecedente (per la mappa, il testo JSON).
CREATE OR ALTER PROCEDURE codifica.CorreggiTesti
    @Chiave varchar(30), @Testo nvarchar(max), @Prova bit = 0, @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Dati nvarchar(max) = CASE WHEN @Chiave = 'mappaElencoPrecedente' AND ISJSON(@Testo) = 1
        THEN (SELECT @Chiave AS chiave, JSON_QUERY(@Testo) AS testo FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)
        ELSE (SELECT @Chiave AS chiave, @Testo AS testo FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES) END;
    EXEC codifica.RegistraModifica 'CorreggiTesti', @Dati, @Prova, @Chi;
END;
GO

-- 6. Pubblicazione. Interna: rigioca la bozza, fa i controlli d'insieme, da' i numeri di versione;
--    con @Prova = 1 annulla tutto e restituisce il riepilogo. Errori 51100-51199.
--    @AttivitaSenzaLavorazioni: 'blocca' (di base) o 'avvisa' per la regola "ogni attivita in uso ha almeno
--    una lavorazione in uso". Gli altri controlli bloccano sempre.
CREATE OR ALTER PROCEDURE codifica.ChiudiVersione
    @Prova bit, @AttivitaSenzaLavorazioni varchar(10), @Chi nvarchar(255)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF @@TRANCOUNT > 0 THROW 51091, N'Le procedure di modifica non si chiamano dentro una transazione aperta.', 1;
    IF NOT EXISTS (SELECT 1 FROM codifica.Stato WHERE Originale = 'database')
        THROW 51092, N'L''originale e'' ancora il file: le modifiche si fanno sul master, finche'' non c''e'' il passaggio.', 1;
    IF @AttivitaSenzaLavorazioni NOT IN ('blocca', 'avvisa') THROW 51100, N'@AttivitaSenzaLavorazioni: blocca o avvisa.', 1;
    DECLARE @V int = (SELECT ID FROM codifica.Versioni WHERE Stato = 'bozza');
    IF @V IS NULL THROW 51093, N'Nessuna versione in bozza: prima ApriVersione.', 1;
    IF NOT EXISTS (SELECT 1 FROM codifica.Modifiche WHERE VersioneID = @V) THROW 51101, N'La bozza e'' vuota.', 1;

    -- Numeri di versione: data italiana, n = il primo libero quel giorno fra carichi e versioni pubblicate.
    DECLARE @Oggi char(10) = CONVERT(char(10), CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'Central European Standard Time' AS date), 23);
    DECLARE @NL int = 1 + ISNULL((SELECT MAX(TRY_CAST(SUBSTRING(v, 12, 10) AS int)) FROM (
                SELECT Versione AS v FROM codifica.Caricamenti WHERE Master = N'Lavorazioni.json'
                UNION ALL SELECT VersioneLavorazioni FROM codifica.Versioni WHERE Stato = 'pubblicata') x
            WHERE v LIKE @Oggi + '.%'), 0);
    DECLARE @NF int = 1 + ISNULL((SELECT MAX(TRY_CAST(SUBSTRING(v, 12, 10) AS int)) FROM (
                SELECT Versione AS v FROM codifica.Caricamenti WHERE Master = N'FasiAttivita.json'
                UNION ALL SELECT VersioneFasi FROM codifica.Versioni WHERE Stato = 'pubblicata') x
            WHERE v LIKE @Oggi + '.%'), 0);
    -- Il FasiAttivita.json cambia versione solo se la bozza tocca fasi, attivita o i suoi testi.
    DECLARE @CambiaFasi bit = CASE WHEN EXISTS (SELECT 1 FROM codifica.Modifiche WHERE VersioneID = @V AND (
                Tipo IN ('AggiungiFase', 'AggiungiAttivita')
                OR (Tipo = 'ImpostaInUso' AND JSON_VALUE(Dati, '$.oggetto') IN (N'fase', N'attivita'))
                OR (Tipo = 'CorreggiTesti' AND JSON_VALUE(Dati, '$.chiave') IN (N'descrizioneFasi', N'mappaElencoPrecedente')))) THEN 1 ELSE 0 END;
    DECLARE @VL nvarchar(20) = @Oggi + N'.' + CAST(@NL AS nvarchar(10));
    DECLARE @VF nvarchar(20) = CASE WHEN @CambiaFasi = 1 THEN @Oggi + N'.' + CAST(@NF AS nvarchar(10))
                                    ELSE (SELECT TOP 1 VersioneFasi FROM codifica.Versioni WHERE Stato = 'pubblicata' ORDER BY ID DESC) END;

    -- Variabile tabella: il ROLLBACK non la svuota.
    DECLARE @P TABLE (Regola nvarchar(100) COLLATE DATABASE_DEFAULT, Voce nvarchar(400) COLLATE DATABASE_DEFAULT, Blocca bit);
    BEGIN TRANSACTION;
        EXEC codifica.ApplicaBozza @V, @VF, @VL;
        -- Ogni attivita in uso (in una fase in uso) ha almeno una lavorazione in uso.
        INSERT INTO @P SELECT N'attivita in uso senza lavorazioni in uso', a.Fase + N' | ' + a.Nome,
                              CASE WHEN @AttivitaSenzaLavorazioni = 'blocca' THEN 1 ELSE 0 END
        FROM codifica.Attivita a JOIN codifica.Fasi f ON f.Nome = a.Fase
        WHERE a.InUso = 1 AND a.NelMaster = 1 AND f.InUso = 1 AND f.NelMaster = 1 AND NOT EXISTS (
            SELECT 1 FROM codifica.LavorazioniFasi lf JOIN codifica.Lavorazioni l ON l.Codice = lf.Codice
            WHERE lf.NelMaster = 1 AND l.NelMaster = 1 AND l.InUso = 1 AND lf.Fase = a.Fase
              AND l.Attivita COLLATE Latin1_General_100_BIN2 = a.Nome COLLATE Latin1_General_100_BIN2);
        -- Nessuna lavorazione in uso legata a una coppia che non c'e' o e' spenta.
        INSERT INTO @P SELECT N'lavorazione in uso su una coppia spenta o assente', l.Codice + N' ' + lf.Fase + N' | ' + l.Attivita, 1
        FROM codifica.Lavorazioni l JOIN codifica.LavorazioniFasi lf ON lf.Codice = l.Codice AND lf.NelMaster = 1
        WHERE l.InUso = 1 AND l.NelMaster = 1 AND NOT EXISTS (
            SELECT 1 FROM codifica.Attivita a JOIN codifica.Fasi f ON f.Nome = a.Fase
            WHERE a.Fase = lf.Fase AND a.Nome COLLATE Latin1_General_100_BIN2 = l.Attivita COLLATE Latin1_General_100_BIN2
              AND a.InUso = 1 AND a.NelMaster = 1 AND f.InUso = 1 AND f.NelMaster = 1);
        -- Ogni lavorazione ha almeno una fase.
        INSERT INTO @P SELECT N'lavorazione senza fase', l.Codice, 1 FROM codifica.Lavorazioni l
        WHERE l.NelMaster = 1 AND NOT EXISTS (SELECT 1 FROM codifica.LavorazioniFasi lf WHERE lf.Codice = l.Codice AND lf.NelMaster = 1);
        -- La sostituta e' in uso e non e' a sua volta sostituita.
        INSERT INTO @P SELECT N'sostituita da una lavorazione spenta o sostituita', l.Codice + N' -> ' + l.SostituitaDa, 1
        FROM codifica.Lavorazioni l JOIN codifica.Lavorazioni s ON s.Codice = l.SostituitaDa
        WHERE l.NelMaster = 1 AND (s.InUso = 0 OR s.NelMaster = 0 OR s.SostituitaDa IS NOT NULL);
        -- Le lavorazioni in uso hanno un'unita' dell'elenco in uso.
        INSERT INTO @P SELECT N'unita'' fuori elenco', l.Codice + N' ' + l.UM, 1 FROM codifica.Lavorazioni l
        WHERE l.InUso = 1 AND l.NelMaster = 1 AND NOT EXISTS (SELECT 1 FROM codifica.UnitaMisura u WHERE u.UM = l.UM COLLATE Latin1_General_100_BIN2 AND u.InUso = 1);

        IF EXISTS (SELECT 1 FROM @P WHERE Blocca = 1) OR @Prova = 1
        BEGIN
            ROLLBACK TRANSACTION;
            SELECT Regola, Voce, CASE WHEN Blocca = 1 THEN N'blocca' ELSE N'avviso' END AS Effetto FROM @P ORDER BY Blocca DESC, Regola, Voce;
            IF EXISTS (SELECT 1 FROM @P WHERE Blocca = 1)
            BEGIN
                DECLARE @Primo nvarchar(400) = (SELECT TOP 1 Regola + N': ' + Voce FROM @P WHERE Blocca = 1 ORDER BY Regola, Voce);
                DECLARE @Msg nvarchar(2048) = N'Pubblicazione rifiutata: ' + CAST((SELECT COUNT(*) FROM @P WHERE Blocca = 1) AS nvarchar(10))
                                            + N' problemi che bloccano. Il primo: ' + @Primo;
                THROW 51102, @Msg, 1;
            END;
            SELECT N'prova riuscita, niente scritto' AS Esito, @V AS VersioneID, @VF AS VersioneFasi, @VL AS VersioneLavorazioni,
                   (SELECT COUNT(*) FROM codifica.Modifiche WHERE VersioneID = @V) AS Modifiche,
                   (SELECT COUNT(*) FROM @P) AS Avvisi;
            RETURN;
        END;
        UPDATE codifica.Testi SET VersioneMaster = @VF WHERE Chiave IN ('descrizioneFasi', 'mappaElencoPrecedente', 'fileFasi') AND @CambiaFasi = 1;
        UPDATE codifica.Versioni SET Stato = 'pubblicata', VersioneFasi = @VF, VersioneLavorazioni = @VL,
               ChiusaIl = SYSUTCDATETIME(), ChiusaDa = ORIGINAL_LOGIN(), ChiChiude = @Chi
        WHERE ID = @V;
    COMMIT TRANSACTION;
    SELECT Regola, Voce, N'avviso' AS Effetto FROM @P ORDER BY Regola, Voce;
    SELECT N'pubblicata' AS Esito, @V AS VersioneID, @VF AS VersioneFasi, @VL AS VersioneLavorazioni,
           (SELECT COUNT(*) FROM codifica.Modifiche WHERE VersioneID = @V) AS Modifiche, (SELECT COUNT(*) FROM @P) AS Avvisi;
END;
GO
CREATE OR ALTER PROCEDURE codifica.ProvaVersione
    @AttivitaSenzaLavorazioni varchar(10) = 'blocca', @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    EXEC codifica.ChiudiVersione 1, @AttivitaSenzaLavorazioni, @Chi;
END;
GO
-- Ruolo codifica_pubblica. Si lancia dopo il si' di Francesco in chat.
CREATE OR ALTER PROCEDURE codifica.PubblicaVersione
    @AttivitaSenzaLavorazioni varchar(10) = 'blocca', @Prova bit = 0, @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    EXEC codifica.ChiudiVersione @Prova, @AttivitaSenzaLavorazioni, @Chi;
END;
GO
CREATE OR ALTER PROCEDURE codifica.AnnullaVersione
    @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @V int = (SELECT ID FROM codifica.Versioni WHERE Stato = 'bozza');
    IF @V IS NULL THROW 51093, N'Nessuna versione in bozza: prima ApriVersione.', 1;
    UPDATE codifica.Versioni SET Stato = 'annullata', ChiusaIl = SYSUTCDATETIME(), ChiusaDa = ORIGINAL_LOGIN(), ChiChiude = @Chi WHERE ID = @V;
    SELECT N'annullata' AS Esito, @V AS VersioneID, (SELECT COUNT(*) FROM codifica.Modifiche WHERE VersioneID = @V) AS Modifiche;
END;
GO
-- Dopo l'esportazione: impronte dichiarate e SHA-256 dei byte dei due file, sull'ultima versione pubblicata.
-- Una volta sola per versione; ripetuta con gli stessi valori risponde "gia' registrata".
CREATE OR ALTER PROCEDURE codifica.RegistraEsportazione
    @ImprontaFasi char(64), @ImprontaLavorazioni char(64), @Sha256Fasi char(64), @Sha256Lavorazioni char(64), @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF @ImprontaFasi IS NULL OR @ImprontaFasi LIKE '%[^0-9a-f]%' OR @ImprontaLavorazioni IS NULL OR @ImprontaLavorazioni LIKE '%[^0-9a-f]%'
       OR @Sha256Fasi IS NULL OR @Sha256Fasi LIKE '%[^0-9a-f]%' OR @Sha256Lavorazioni IS NULL OR @Sha256Lavorazioni LIKE '%[^0-9a-f]%'
        THROW 51110, N'RegistraEsportazione: servono quattro impronte di 64 cifre esadecimali minuscole.', 1;
    DECLARE @V int = (SELECT MAX(ID) FROM codifica.Versioni WHERE Stato = 'pubblicata');
    IF @V IS NULL THROW 51111, N'RegistraEsportazione: nessuna versione pubblicata.', 1;
    IF EXISTS (SELECT 1 FROM codifica.Versioni WHERE ID = @V AND Sha256Fasi IS NOT NULL)
    BEGIN
        IF EXISTS (SELECT 1 FROM codifica.Versioni WHERE ID = @V AND Sha256Fasi = @Sha256Fasi AND Sha256Lavorazioni = @Sha256Lavorazioni
                     AND ImprontaFasi = @ImprontaFasi AND ImprontaLavorazioni = @ImprontaLavorazioni)
        BEGIN SELECT N'gia'' registrata' AS Esito, @V AS VersioneID; RETURN; END;
        THROW 51112, N'RegistraEsportazione: questa versione e'' gia'' stata esportata con altri byte. Due esportazioni della stessa versione devono essere identiche.', 1;
    END;
    IF EXISTS (SELECT 1 FROM codifica.Versioni WHERE ID = @V AND ((ImprontaFasi IS NOT NULL AND ImprontaFasi <> @ImprontaFasi)
                 OR (ImprontaLavorazioni IS NOT NULL AND ImprontaLavorazioni <> @ImprontaLavorazioni)))
        THROW 51113, N'RegistraEsportazione: le impronte non sono quelle della versione (per la versione d''origine, quelle dei file caricati).', 1;
    UPDATE codifica.Versioni SET ImprontaFasi = @ImprontaFasi, ImprontaLavorazioni = @ImprontaLavorazioni,
           Sha256Fasi = @Sha256Fasi, Sha256Lavorazioni = @Sha256Lavorazioni, EsportataIl = SYSUTCDATETIME()
    WHERE ID = @V;
    SELECT N'registrata' AS Esito, @V AS VersioneID;
END;
GO
-- Elenco delle unita': aggiunge un'unita' o la accende/spegne. Spegnere un'unita' usata da lavorazioni in uso
-- e' rifiutato. Subito, non in bozza (non cambia i file finche' una lavorazione non la usa).
CREATE OR ALTER PROCEDURE codifica.ImpostaUnitaMisura
    @UM nvarchar(10), @InUso bit = 1, @Prova bit = 0, @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF @UM IS NULL OR LEN(@UM) = 0 OR DATALENGTH(@UM) <> DATALENGTH(LTRIM(RTRIM(@UM))) THROW 51040, N'ImpostaUnitaMisura: unita'' mancante, vuota o con spazi ai lati.', 1;
    IF @InUso = 0 AND EXISTS (SELECT 1 FROM codifica.Lavorazioni WHERE InUso = 1 AND NelMaster = 1 AND UM COLLATE Latin1_General_100_BIN2 = @UM COLLATE Latin1_General_100_BIN2)
        THROW 51041, N'ImpostaUnitaMisura: l''unita'' e'' usata da lavorazioni in uso; prima si correggono quelle.', 1;
    IF @Prova = 1 BEGIN SELECT N'prova riuscita, niente scritto' AS Esito, @UM AS UM, @InUso AS InUso; RETURN; END;
    UPDATE codifica.UnitaMisura SET InUso = @InUso, Modified = SYSUTCDATETIME(), ModifiedBy = ISNULL(@Chi + N' via ', N'') + ORIGINAL_LOGIN()
    WHERE UM = @UM COLLATE Latin1_General_100_BIN2;
    IF @@ROWCOUNT = 0
        INSERT INTO codifica.UnitaMisura (UM, InUso, ModifiedBy) VALUES (@UM, @InUso, ISNULL(@Chi + N' via ', N'') + ORIGINAL_LOGIN());
    SELECT N'fatto' AS Esito, @UM AS UM, @InUso AS InUso;
END;
GO

-- 7. Passaggio. Solo amministratore: nessun permesso a nessun ruolo. Errori 51200-51299.
--    PreparaPassaggio riceve i due master gia' caricati per ultimi (stesse impronte), cosi' i testi
--    dell'esportazione sono quelli dei file. Non cambia l'originale. Dice quante lavorazioni hanno un'unita'
--    fuori elenco.
CREATE OR ALTER PROCEDURE codifica.PreparaPassaggio
    @JsonFasi nvarchar(max), @JsonLavorazioni nvarchar(max), @Decisione nvarchar(400), @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM codifica.Stato WHERE Originale = 'file') THROW 51200, N'PreparaPassaggio: l''originale e'' gia'' il database.', 1;
    IF EXISTS (SELECT 1 FROM codifica.Versioni) THROW 51201, N'PreparaPassaggio: gia'' fatto (c''e'' gia'' una versione).', 1;
    IF ISJSON(@JsonFasi) <> 1 OR ISJSON(@JsonLavorazioni) <> 1 THROW 51202, N'PreparaPassaggio: un testo non e'' JSON valido.', 1;
    IF LEN(ISNULL(@Decisione, N'')) = 0 THROW 51204, N'PreparaPassaggio: serve la decisione (chi e quando).', 1;
    DECLARE @IF char(64) = JSON_VALUE(@JsonFasi, '$.impronta'), @IL char(64) = JSON_VALUE(@JsonLavorazioni, '$.impronta');
    IF ISNULL(@IF, '') <> ISNULL((SELECT TOP 1 Impronta FROM codifica.Caricamenti WHERE Master = N'FasiAttivita.json' ORDER BY ID DESC), '#')
       OR ISNULL(@IL, '') <> ISNULL((SELECT TOP 1 Impronta FROM codifica.Caricamenti WHERE Master = N'Lavorazioni.json' ORDER BY ID DESC), '#')
        THROW 51203, N'PreparaPassaggio: i master passati non sono gli ultimi caricati. Prima l''ultimo carico dai file.', 1;
    DECLARE @VF nvarchar(20) = JSON_VALUE(@JsonFasi, '$.versione'), @VL nvarchar(20) = JSON_VALUE(@JsonLavorazioni, '$.versione');
    DECLARE @Max int = (SELECT ISNULL(MAX(CAST(SUBSTRING(Codice, 4, 5) AS int)), 0) FROM codifica.Lavorazioni);
    BEGIN TRANSACTION;
        INSERT INTO codifica.Testi (Chiave, Testo, VersioneMaster) VALUES
            ('descrizioneFasi', (SELECT t FROM OPENJSON(@JsonFasi) WITH (t nvarchar(max) '$.descrizione')), @VF),
            ('mappaElencoPrecedente', JSON_QUERY(@JsonFasi, '$.mappaElencoPrecedente'), @VF),
            ('descrizioneLavorazioni', (SELECT t FROM OPENJSON(@JsonLavorazioni) WITH (t nvarchar(max) '$.descrizione')), @VL),
            ('fileFasi', JSON_VALUE(@JsonLavorazioni, '$.basatoSu.file'), @VL);
        INSERT INTO codifica.Versioni (Origine, Stato, VersioneFasi, VersioneLavorazioni, Motivo, Decisione, ChiApre,
                                       ChiusaIl, ChiusaDa, ChiChiude, ImprontaFasi, ImprontaLavorazioni)
        VALUES ('file', 'pubblicata', @VF, @VL, N'Versione d''origine: ultimo carico dai file prima del passaggio.', @Decisione, @Chi,
                SYSUTCDATETIME(), ORIGINAL_LOGIN(), @Chi, @IF, @IL);
        DECLARE @Sql nvarchar(200) = N'ALTER SEQUENCE codifica.ProssimaLavorazione RESTART WITH ' + CAST(@Max + 1 AS nvarchar(10)) + N';';
        EXEC (@Sql);
    COMMIT TRANSACTION;
    -- Il controllo chiesto dalle Fatture: quante lavorazioni hanno un'unita' fuori elenco (non blocca il passaggio;
    -- blocca la prima pubblicazione finche' quelle in uso non sono corrette).
    SELECT l.UM AS UnitaFuoriElenco, COUNT(*) AS Lavorazioni, SUM(CAST(l.InUso AS int)) AS InUso
    FROM codifica.Lavorazioni l
    WHERE l.NelMaster = 1 AND NOT EXISTS (SELECT 1 FROM codifica.UnitaMisura u WHERE u.UM = l.UM COLLATE Latin1_General_100_BIN2 AND u.InUso = 1)
    GROUP BY l.UM ORDER BY l.UM;
    SELECT N'preparato' AS Esito, @VF AS VersioneFasi, @VL AS VersioneLavorazioni, (SELECT COUNT(*) FROM codifica.Testi) AS Testi,
           (SELECT COUNT(*) FROM codifica.UnitaMisura) AS Unita,
           (SELECT COUNT(*) FROM codifica.Lavorazioni l WHERE l.NelMaster = 1 AND NOT EXISTS (SELECT 1 FROM codifica.UnitaMisura u WHERE u.UM = l.UM COLLATE Latin1_General_100_BIN2 AND u.InUso = 1)) AS LavorazioniFuoriElenco,
           @Max + 1 AS ProssimoCodice;
END;
GO
-- Il segno. A 'database' solo se la versione d'origine e' stata esportata identica ai file caricati per
-- ultimi (SHA-256 dei byte = ImprontaFile dei carichi). A 'file' solo se dal database non e' ancora stata
-- pubblicata nessuna versione e non c'e' una bozza aperta: cosi' si torna ai file senza perdere niente.
CREATE OR ALTER PROCEDURE codifica.CambiaOriginale
    @Originale varchar(8), @Chi nvarchar(255) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF @Originale NOT IN ('file', 'database') THROW 51210, N'CambiaOriginale: file o database.', 1;
    IF EXISTS (SELECT 1 FROM codifica.Stato WHERE Originale = @Originale) BEGIN SELECT N'gia'' cosi''' AS Esito, @Originale AS Originale; RETURN; END;
    IF @Originale = 'database' AND NOT EXISTS (
        SELECT 1 FROM codifica.Versioni v
        WHERE v.Origine = 'file' AND v.Stato = 'pubblicata'
          AND v.Sha256Fasi = (SELECT TOP 1 ImprontaFile FROM codifica.Caricamenti WHERE Master = N'FasiAttivita.json' ORDER BY ID DESC)
          AND v.Sha256Lavorazioni = (SELECT TOP 1 ImprontaFile FROM codifica.Caricamenti WHERE Master = N'Lavorazioni.json' ORDER BY ID DESC)
          AND v.ImprontaFasi = (SELECT TOP 1 Impronta FROM codifica.Caricamenti WHERE Master = N'FasiAttivita.json' ORDER BY ID DESC)
          AND v.ImprontaLavorazioni = (SELECT TOP 1 Impronta FROM codifica.Caricamenti WHERE Master = N'Lavorazioni.json' ORDER BY ID DESC))
        THROW 51211, N'CambiaOriginale: manca l''esportazione identica ai file caricati per ultimi (PreparaPassaggio, esportazione, RegistraEsportazione).', 1;
    IF @Originale = 'file' AND EXISTS (SELECT 1 FROM codifica.Versioni WHERE Origine = 'database' AND Stato IN ('bozza', 'pubblicata'))
        THROW 51212, N'CambiaOriginale: dal database c''e'' gia'' una versione pubblicata o una bozza aperta; tornare ai file perderebbe quelle modifiche.', 1;
    UPDATE codifica.Stato SET Originale = @Originale, CambiatoIl = SYSUTCDATETIME(), CambiatoDa = ISNULL(@Chi + N' via ', N'') + ORIGINAL_LOGIN() WHERE ID = 1;
    SELECT N'cambiato' AS Esito, @Originale AS Originale;
END;
GO

-- 8. Ruoli. codifica_bozza prepara; codifica_pubblica pubblica, annulla, registra l'esportazione e tiene
--    l'elenco delle unita'; codifica_lettura legge, storia compresa (la storia la legge solo lui).
--    Le procedure interne e quelle del passaggio non hanno permessi: le chiamano le procedure (stesso
--    proprietario) o l'amministratore. Nessun DELETE, INSERT o UPDATE diretto.
IF DATABASE_PRINCIPAL_ID('codifica_bozza')    IS NULL CREATE ROLE codifica_bozza;
IF DATABASE_PRINCIPAL_ID('codifica_pubblica') IS NULL CREATE ROLE codifica_pubblica;
GO
GRANT SELECT ON codifica.Versioni               TO codifica_lettura;
GRANT SELECT ON codifica.Testi                  TO codifica_lettura;
GRANT SELECT ON codifica.UnitaMisura            TO codifica_lettura;
GRANT SELECT ON codifica.VistaTestiEsportazione TO codifica_lettura;
GRANT SELECT ON codifica.FasiStoria             TO codifica_lettura;
GRANT SELECT ON codifica.AttivitaStoria         TO codifica_lettura;
GRANT SELECT ON codifica.LavorazioniStoria      TO codifica_lettura;
GRANT SELECT ON codifica.LavorazioniFasiStoria  TO codifica_lettura;
GRANT SELECT ON codifica.Modifiche              TO codifica_bozza;
GRANT SELECT ON codifica.Versioni               TO codifica_bozza;
GRANT EXECUTE ON codifica.ApriVersione             TO codifica_bozza;
GRANT EXECUTE ON codifica.AggiungiFase             TO codifica_bozza;
GRANT EXECUTE ON codifica.AggiungiAttivita         TO codifica_bozza;
GRANT EXECUTE ON codifica.AggiungiLavorazione      TO codifica_bozza;
GRANT EXECUTE ON codifica.AggiungiFaseALavorazione TO codifica_bozza;
GRANT EXECUTE ON codifica.TogliFaseDaLavorazione   TO codifica_bozza;
GRANT EXECUTE ON codifica.SostituisciLavorazione   TO codifica_bozza;
GRANT EXECUTE ON codifica.ImpostaInUso             TO codifica_bozza;
GRANT EXECUTE ON codifica.CorreggiLavorazione      TO codifica_bozza;
GRANT EXECUTE ON codifica.CorreggiLavorazioni      TO codifica_bozza;
GRANT EXECUTE ON codifica.CorreggiTesti            TO codifica_bozza;
GRANT EXECUTE ON codifica.ProvaVersione            TO codifica_bozza;
GRANT SELECT ON codifica.Modifiche              TO codifica_pubblica;
GRANT SELECT ON codifica.Versioni               TO codifica_pubblica;
GRANT EXECUTE ON codifica.PubblicaVersione      TO codifica_pubblica;
GRANT EXECUTE ON codifica.AnnullaVersione       TO codifica_pubblica;
GRANT EXECUTE ON codifica.RegistraEsportazione  TO codifica_pubblica;
GRANT EXECUTE ON codifica.ImpostaUnitaMisura    TO codifica_pubblica;
GO

-- 9. Riscontro (sola lettura), una tabella finale. Atteso dopo il primo lancio su R1 e R2 caricati:
--    tabelle 14, temporali 4, viste 2, sequenze 1, procedure 24, permessi 39 (uno per riga: lettura 15,
--    carico 4, bozza 14, pubblica 6), nessun DELETE; righe come prima della conversione, storia 0,
--    Versioni 0, Testi 0, UnitaMisura 10 (l'elenco chiuso), Modifiche 0, DEFAULT con SUSER_SNAME 0,
--    originale 'file'.
SELECT N'tabelle' COLLATE DATABASE_DEFAULT AS cosa, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT AS valore
FROM sys.tables WHERE SCHEMA_NAME(schema_id) = 'codifica'
UNION ALL
SELECT N'temporali' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM sys.tables WHERE SCHEMA_NAME(schema_id) = 'codifica' AND temporal_type = 2
UNION ALL
SELECT N'viste' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM sys.views WHERE SCHEMA_NAME(schema_id) = 'codifica'
UNION ALL
SELECT N'sequenze' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM sys.sequences WHERE SCHEMA_NAME(schema_id) = 'codifica'
UNION ALL
SELECT N'procedure' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM sys.procedures WHERE SCHEMA_NAME(schema_id) = 'codifica'
UNION ALL
SELECT N'permessi' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id
WHERE pr.name IN ('codifica_lettura', 'codifica_carico', 'codifica_bozza', 'codifica_pubblica')
UNION ALL
SELECT N'permesso' COLLATE DATABASE_DEFAULT,
       (pr.name COLLATE DATABASE_DEFAULT + N' ' + p.permission_name COLLATE DATABASE_DEFAULT + N' '
        + OBJECT_SCHEMA_NAME(p.major_id) COLLATE DATABASE_DEFAULT + N'.' + OBJECT_NAME(p.major_id) COLLATE DATABASE_DEFAULT) COLLATE DATABASE_DEFAULT
FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id
WHERE pr.name IN ('codifica_bozza', 'codifica_pubblica')
UNION ALL
SELECT N'permessi DELETE, INSERT, UPDATE' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM sys.database_permissions p WHERE p.permission_name IN ('DELETE', 'INSERT', 'UPDATE') AND OBJECT_SCHEMA_NAME(p.major_id) = 'codifica'
UNION ALL
SELECT N'righe Fasi' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.Fasi
UNION ALL
SELECT N'righe Attivita' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.Attivita
UNION ALL
SELECT N'righe Lavorazioni' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.Lavorazioni
UNION ALL
SELECT N'righe LavorazioniFasi' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.LavorazioniFasi
UNION ALL
SELECT N'righe storia' COLLATE DATABASE_DEFAULT, CAST((SELECT COUNT(*) FROM codifica.FasiStoria) + (SELECT COUNT(*) FROM codifica.AttivitaStoria)
       + (SELECT COUNT(*) FROM codifica.LavorazioniStoria) + (SELECT COUNT(*) FROM codifica.LavorazioniFasiStoria) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
UNION ALL
SELECT N'righe Versioni' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.Versioni
UNION ALL
SELECT N'righe Modifiche' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.Modifiche
UNION ALL
SELECT N'righe Testi' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.Testi
UNION ALL
SELECT N'righe UnitaMisura' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.UnitaMisura
UNION ALL
SELECT N'DEFAULT con SUSER_SNAME (Versioni, Modifiche, UnitaMisura)' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM sys.default_constraints WHERE parent_object_id IN (OBJECT_ID('codifica.Versioni'), OBJECT_ID('codifica.Modifiche'), OBJECT_ID('codifica.UnitaMisura'))
  AND definition LIKE '%suser[_]sname%'
UNION ALL
SELECT N'originale' COLLATE DATABASE_DEFAULT, CAST(Originale AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.Stato;
