-- SegnalazioniDatabase.sql - le segnalazioni sul database: tabelle, procedure, ruoli minimi.
-- Versione 202612290410. Solo ASCII. Si lancia come amministratore del database, con lo script dei
-- comandi SQL col token (diviso sulle righe GO, un pezzo alla volta, si ferma al primo errore).
-- Rieseguibile: crea solo cio' che manca; viste, procedure e trigger con CREATE OR ALTER; i GRANT
-- ripetuti non cambiano niente; nessuna riga viene toccata.
-- I MEMBRI dei ruoli non stanno qui (il repository e' pubblico): li aggiunge un file a parte.
--
-- Le colonne hanno gli STESSI NOMI delle liste "Segnalazioni" e "SegnalazioniInterventi". Differenze:
--   date e ore   istanti in UTC (datetime2); nella lista erano testi di 14 cifre con l'ora italiana.
--                La conversione la fanno le funzioni (funzioni/src/segnalazioni-database.js) e la
--                copia iniziale: qui dentro non si converte niente;
--   DataPrevista un giorno (date);
--   ID           il numero della lista per le righe copiate, da 10001 per quelle nate qui: il numero
--                sta nel nome dei file delle foto e nelle risposte ai telefoni;
--   DaLista      1 se la riga viene dalla copia iniziale, 0 se e' nata qui (serve al ritorno indietro);
--   Impronta     SHA-256 in esadecimale maiuscolo, calcolata qui dal contenuto.
-- In piu' la tabella CopiaIniziale: il segno del passaggio. Senza "confermata" all'app non si risponde.
-- Dopo un ritorno alla lista queste tabelle si mettono da parte con SegnalazioniMettiDaParte.sql, e questo
-- file si rilancia: ne crea di nuove. Niente si cancella.
-- Si scrive SOLO con le procedure. Nessun DELETE a nessun ruolo. Errori 58xxx.
-- Collaudo: funzioni/strumenti/CollaudoSegnalazioniDatabase.mjs, su un'istanza LocalDB.

-- 0. Serve l'elenco delle commesse del gruppo: la procedura ci guarda, senza rifiutare niente.
IF OBJECT_ID('gruppo.Commesse') IS NULL THROW 58000, 'Manca gruppo.Commesse: non e'' il database giusto, o va lanciato prima il file delle commesse.', 1;
GO

-- 1. Schema e tabelle
IF SCHEMA_ID('segnalazioni') IS NULL EXEC('CREATE SCHEMA segnalazioni');
GO
IF OBJECT_ID('segnalazioni.Segnalazioni') IS NULL
CREATE TABLE segnalazioni.Segnalazioni (
    ID                  int IDENTITY(10001,1) NOT NULL CONSTRAINT PK_Segnalazioni PRIMARY KEY,
    IdSegnalazione      nvarchar(64)   NOT NULL CONSTRAINT UQ_Segnalazioni_IdSegnalazione UNIQUE,
    IdClient            nvarchar(64)   NULL,       -- il codice dell'ultimo passo registrato
    Title               nvarchar(255)  NULL,
    Titolo              nvarchar(255)  NULL,
    Commessa            nvarchar(255)  NOT NULL,   -- largo come nella lista: una segnalazione non si perde per un codice
    CommessaDaSistemare bit            NOT NULL CONSTRAINT DF_Segnalazioni_DaSistemare DEFAULT (0), -- 1 = codice fuori da gruppo.Commesse
    Ambito              nvarchar(255)  NULL,
    Piano               nvarchar(255)  NULL,
    Unita               nvarchar(255)  NULL,
    ParteComune         nvarchar(255)  NULL,
    Testo               nvarchar(max)  NULL,
    ApertaDa            nvarchar(255)  NULL,
    ApertaIl            datetime2(0)   NOT NULL,
    Stato               nvarchar(20)   NOT NULL CONSTRAINT CK_Segnalazioni_Stato CHECK (Stato IN (N'Aperta', N'Chiusa')),
    ToccaA              nvarchar(255)  NULL,
    UltimoIntervento    datetime2(0)   NULL,
    UltimoOperatore     nvarchar(255)  NULL,
    UltimaNota          nvarchar(max)  NULL,
    ChiusaDa            nvarchar(255)  NULL,
    ChiusaIl            datetime2(0)   NULL,
    NumeroFoto          int            NOT NULL CONSTRAINT DF_Segnalazioni_NumeroFoto DEFAULT (0) CONSTRAINT CK_Segnalazioni_NumeroFoto CHECK (NumeroFoto >= 0),
    DataPrevista        date           NULL,
    StatoCodifica       nvarchar(50)   NULL,
    Fase                nvarchar(60)   NULL,       -- vuote finche' nessuno le codifica; se scritte devono
    Attivita            nvarchar(120)  NULL,       -- esistere nello schema codifica (lo controlla la
    Lavorazione         nvarchar(8)    NULL        -- procedura che le scrivera', oggi nessuna)
                        CONSTRAINT CK_Segnalazioni_Lavorazione CHECK (Lavorazione LIKE 'LAV[0-9][0-9][0-9][0-9][0-9]'),
    ACaricoDi           nvarchar(50)   NULL,
    NotaRevisione       nvarchar(max)  NULL,
    DoppioneDi          int            NULL,
    FotoArchiviate      int            NOT NULL CONSTRAINT DF_Segnalazioni_FotoArchiviate DEFAULT (0),
    CartellaFoto        nvarchar(400)  NULL,
    DaLista             bit            NOT NULL CONSTRAINT DF_Segnalazioni_DaLista DEFAULT (0),
    Created             datetime2(3)   NOT NULL CONSTRAINT DF_Segnalazioni_Created DEFAULT (SYSUTCDATETIME()),
    Modified            datetime2(3)   NOT NULL CONSTRAINT DF_Segnalazioni_Modified DEFAULT (SYSUTCDATETIME())
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Segnalazioni_Stato_Modified' AND object_id = OBJECT_ID('segnalazioni.Segnalazioni'))
    CREATE INDEX IX_Segnalazioni_Stato_Modified ON segnalazioni.Segnalazioni (Stato, Modified);
GO
-- La storia: una riga per passo o per foto. Non si modifica: nessun permesso, e un trigger che
-- ferma anche chi amministra. RigaSegnalazione e' vuota solo per una riga copiata la cui
-- segnalazione non c'e' piu' nella lista (il suo codice d'invio si conserva lo stesso).
IF OBJECT_ID('segnalazioni.Interventi') IS NULL
CREATE TABLE segnalazioni.Interventi (
    ID               int IDENTITY(10001,1) NOT NULL CONSTRAINT PK_Interventi PRIMARY KEY,
    IdSegnalazione   nvarchar(64)  NOT NULL,
    RigaSegnalazione int           NULL CONSTRAINT FK_Interventi_Segnalazione REFERENCES segnalazioni.Segnalazioni (ID),
    IdClient         nvarchar(64)  NOT NULL CONSTRAINT UQ_Interventi_IdClient UNIQUE,  -- la guardia sull'invio doppio
    Azione           nvarchar(20)  NOT NULL CONSTRAINT CK_Interventi_Azione
                                   CHECK (Azione IN (N'apertura', N'passaggio', N'chiusura', N'riapertura', N'foto')),
    Title            nvarchar(255) NULL,
    Operatore        nvarchar(255) NULL,
    PassaA           nvarchar(255) NULL,
    Testo            nvarchar(max) NULL,       -- in una riga "foto" e' il codice del passo a cui appartiene
    DataIntervento   datetime2(0)  NOT NULL,
    NumeroFoto       int           NOT NULL CONSTRAINT DF_Interventi_NumeroFoto DEFAULT (0),
    IdDispositivo    nvarchar(255) NULL,
    VersioneApp      nvarchar(255) NULL,
    DaLista          bit           NOT NULL CONSTRAINT DF_Interventi_DaLista DEFAULT (0),
    Created          datetime2(3)  NOT NULL CONSTRAINT DF_Interventi_Created DEFAULT (SYSUTCDATETIME())  -- l'ora di arrivo
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Interventi_IdSegnalazione' AND object_id = OBJECT_ID('segnalazioni.Interventi'))
    CREATE INDEX IX_Interventi_IdSegnalazione ON segnalazioni.Interventi (IdSegnalazione, ID);
GO
CREATE OR ALTER TRIGGER segnalazioni.InterventiNonSiModifica ON segnalazioni.Interventi INSTEAD OF UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    THROW 58030, 'La storia delle segnalazioni non si modifica e non si cancella.', 1;
END;
GO
-- Le foto: copia di lavoro. L'originale sta sul server del gruppo, dove lo porta il giro delle foto.
IF OBJECT_ID('segnalazioni.Foto') IS NULL
CREATE TABLE segnalazioni.Foto (
    ID               int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Foto PRIMARY KEY,
    RigaSegnalazione int            NOT NULL CONSTRAINT FK_Foto_Segnalazione REFERENCES segnalazioni.Segnalazioni (ID),
    NomeFile         nvarchar(255)  NOT NULL,
    IdPasso          nvarchar(64)   NULL,       -- il passo a cui appartiene; vuoto se messa a mano dalla lista
    Contenuto        varbinary(max) NOT NULL,
    Impronta         char(64)       NOT NULL,
    PercorsoCopia    nvarchar(400)  NULL,
    ImprontaCopia    char(64)       NULL,
    CopiataIl        datetime2(3)   NULL,
    DaLista          bit            NOT NULL CONSTRAINT DF_Foto_DaLista DEFAULT (0),
    Created          datetime2(3)   NOT NULL CONSTRAINT DF_Foto_Created DEFAULT (SYSUTCDATETIME()),
    -- Un nome dell'app: otto lettere o cifre, un trattino, da 1 a 55 lettere, cifre o trattini, ".jpg"
    -- (ALLEGATO_DELL_APP in funzioni/src/regole.js). Solo queste contano in NumeroFoto.
    DellApp AS CAST(CASE WHEN LEN(NomeFile) BETWEEN 14 AND 68
        AND NomeFile COLLATE Latin1_General_100_BIN2 LIKE N'[A-Za-z0-9][A-Za-z0-9][A-Za-z0-9][A-Za-z0-9][A-Za-z0-9][A-Za-z0-9][A-Za-z0-9][A-Za-z0-9]-%.jpg'
        AND SUBSTRING(NomeFile, 10, CASE WHEN LEN(NomeFile) > 13 THEN LEN(NomeFile) - 13 ELSE 0 END) COLLATE Latin1_General_100_BIN2 NOT LIKE N'%[^A-Za-z0-9-]%'
        THEN 1 ELSE 0 END AS bit),
    CONSTRAINT UQ_Foto_Nome UNIQUE (RigaSegnalazione, NomeFile),
    CONSTRAINT CK_Foto_Copia CHECK ((PercorsoCopia IS NULL AND ImprontaCopia IS NULL AND CopiataIl IS NULL)
        OR (PercorsoCopia IS NOT NULL AND ImprontaCopia = Impronta AND CopiataIl IS NOT NULL))
);
GO
-- Fase, attivita' e lavorazione PROPOSTE, e come e' andata la revisione. Nasce vuota.
IF OBJECT_ID('segnalazioni.Codifica') IS NULL
CREATE TABLE segnalazioni.Codifica (
    ID                  int IDENTITY(1,1) NOT NULL CONSTRAINT PK_SegnalazioniCodifica PRIMARY KEY,
    RigaSegnalazione    int           NOT NULL CONSTRAINT FK_SegnalazioniCodifica_Segnalazione REFERENCES segnalazioni.Segnalazioni (ID),
    FaseProposta        nvarchar(60)  NULL,
    AttivitaProposta    nvarchar(120) NULL,
    LavorazioneProposta nvarchar(8)   NULL CONSTRAINT CK_SegnalazioniCodifica_Lavorazione CHECK (LavorazioneProposta LIKE 'LAV[0-9][0-9][0-9][0-9][0-9]'),
    ACaricoProposto     nvarchar(50)  NULL,
    MotivazioneProposta nvarchar(max) NULL,
    EsitoRevisione      nvarchar(50)  NULL,
    Created             datetime2(3)  NOT NULL CONSTRAINT DF_SegnalazioniCodifica_Created DEFAULT (SYSUTCDATETIME())
);
GO

-- Il segno: una riga per ogni fatto del passaggio, e vale l'ultima. All'app si risponde solo se e'
-- "confermata". Le righe le scrive SegnalazioniPassaggio.ps1:
--   copiata      una copia che ha scritto, a lavoro finito: Created e' l'istante, con l'ora del database;
--   confermata   ConfermaCopia: una lista esportata DOPO l'ultima "copiata" e' uguale al database;
--   ritirata     RitiraConferma;
--   riportata    ConfermaRitorno: tutto cio' che e' nato qui sta nella lista. Senza, SegnalazioniMettiDaParte.sql
--                non sposta le righe nate qui.
IF OBJECT_ID('segnalazioni.CopiaIniziale') IS NULL
CREATE TABLE segnalazioni.CopiaIniziale (
    ID               int IDENTITY(1,1) NOT NULL CONSTRAINT PK_CopiaIniziale PRIMARY KEY,
    Fatto            nvarchar(20)  NOT NULL CONSTRAINT CK_CopiaIniziale_Fatto CHECK (Fatto IN (N'copiata', N'confermata', N'ritirata', N'riportata')),
    Segnalazioni     int           NULL,
    Interventi       int           NULL,
    Foto             int           NULL,
    UltimaRigaStoria nvarchar(100) NULL,
    Esportazione     nvarchar(64)  NULL,       -- il codice dell'esportazione della lista usata
    Motivo           nvarchar(400) NULL,
    Created          datetime2(3)  NOT NULL CONSTRAINT DF_CopiaIniziale_Created DEFAULT (SYSUTCDATETIME()),
    CreatedDa        nvarchar(255) NULL CONSTRAINT DF_CopiaIniziale_Da DEFAULT (SUSER_SNAME())
);
GO
-- Se una copia di prima e' stata messa da parte, i numeri ripartono dopo i suoi: un numero gia' dato a
-- una segnalazione sta nelle risposte ai telefoni e nei nomi dei file delle foto, e non si riusa.
DECLARE @Ultimo int = (SELECT MAX(CAST(IDENT_CURRENT(QUOTENAME(name) + N'.Segnalazioni') AS int)) FROM sys.schemas WHERE name LIKE N'segnalazioni[_]2%');
IF @Ultimo >= 10001 AND IDENT_CURRENT('segnalazioni.Segnalazioni') <= @Ultimo AND NOT EXISTS (SELECT 1 FROM segnalazioni.Segnalazioni)
BEGIN
    SET @Ultimo = @Ultimo + 1;
    DBCC CHECKIDENT ('segnalazioni.Segnalazioni', RESEED, @Ultimo) WITH NO_INFOMSGS;
END;
SET @Ultimo = (SELECT MAX(CAST(IDENT_CURRENT(QUOTENAME(name) + N'.Interventi') AS int)) FROM sys.schemas WHERE name LIKE N'segnalazioni[_]2%');
IF @Ultimo >= 10001 AND IDENT_CURRENT('segnalazioni.Interventi') <= @Ultimo AND NOT EXISTS (SELECT 1 FROM segnalazioni.Interventi)
BEGIN
    SET @Ultimo = @Ultimo + 1;
    DBCC CHECKIDENT ('segnalazioni.Interventi', RESEED, @Ultimo) WITH NO_INFOMSGS;
END;
GO

-- 2. Le procedure dell'app.
-- Senza il segno di copia confermata (tabelle vuote, copia non riscontrata, conferma ritirata) nessuna
-- risponde. Rispondere "segnalazione sconosciuta" farebbe buttare ai telefoni i passi in coda, e una storia
-- vuota coprirebbe quella giusta: si lancia un errore, e i telefoni ritentano.
CREATE OR ALTER PROCEDURE segnalazioni.CercaIntervento @IdClient nvarchar(64)
AS
BEGIN
    SET NOCOUNT ON;
    IF ISNULL((SELECT TOP (1) Fatto FROM segnalazioni.CopiaIniziale ORDER BY ID DESC), N'') <> N'confermata'
        THROW 58001, 'La copia iniziale delle segnalazioni non e'' confermata: il database non risponde.', 1;
    SELECT ID FROM segnalazioni.Interventi WHERE IdClient = @IdClient;
END;
GO
CREATE OR ALTER PROCEDURE segnalazioni.CercaSegnalazione @IdSegnalazione nvarchar(64)
AS
BEGIN
    SET NOCOUNT ON;
    IF ISNULL((SELECT TOP (1) Fatto FROM segnalazioni.CopiaIniziale ORDER BY ID DESC), N'') <> N'confermata'
        THROW 58001, 'La copia iniziale delle segnalazioni non e'' confermata: il database non risponde.', 1;
    SELECT ID, IdSegnalazione, IdClient, Titolo, Commessa, Ambito, Piano, Unita, ParteComune, Testo, ApertaDa, ApertaIl, Stato, ToccaA,
           UltimoIntervento, UltimoOperatore, UltimaNota, ChiusaDa, ChiusaIl, NumeroFoto, DataPrevista, Modified
    FROM segnalazioni.Segnalazioni WHERE IdSegnalazione = @IdSegnalazione;
END;
GO
CREATE OR ALTER PROCEDURE segnalazioni.Elenco @Dal datetime2(3)
AS
BEGIN
    SET NOCOUNT ON;
    IF ISNULL((SELECT TOP (1) Fatto FROM segnalazioni.CopiaIniziale ORDER BY ID DESC), N'') <> N'confermata'
        THROW 58001, 'La copia iniziale delle segnalazioni non e'' confermata: il database non risponde.', 1;
    SELECT ID, IdSegnalazione, IdClient, Titolo, Commessa, Ambito, Piano, Unita, ParteComune, Testo, ApertaDa, ApertaIl, Stato, ToccaA,
           UltimoIntervento, UltimoOperatore, UltimaNota, ChiusaDa, ChiusaIl, NumeroFoto, DataPrevista, Modified
    FROM segnalazioni.Segnalazioni WHERE Stato = N'Aperta' OR Modified >= @Dal ORDER BY ID DESC;
END;
GO
CREATE OR ALTER PROCEDURE segnalazioni.Storia @IdSegnalazione nvarchar(64)
AS
BEGIN
    SET NOCOUNT ON;
    IF ISNULL((SELECT TOP (1) Fatto FROM segnalazioni.CopiaIniziale ORDER BY ID DESC), N'') <> N'confermata'
        THROW 58001, 'La copia iniziale delle segnalazioni non e'' confermata: il database non risponde.', 1;
    SELECT ID, IdSegnalazione, IdClient, Azione, Operatore, PassaA, Testo, DataIntervento, NumeroFoto
    FROM segnalazioni.Interventi WHERE IdSegnalazione = @IdSegnalazione ORDER BY ID;
END;
GO
CREATE OR ALTER PROCEDURE segnalazioni.NomiFoto @ID int
AS
BEGIN
    SET NOCOUNT ON;
    IF ISNULL((SELECT TOP (1) Fatto FROM segnalazioni.CopiaIniziale ORDER BY ID DESC), N'') <> N'confermata'
        THROW 58001, 'La copia iniziale delle segnalazioni non e'' confermata: il database non risponde.', 1;
    SELECT NomeFile FROM segnalazioni.Foto WHERE RigaSegnalazione = @ID ORDER BY ID;
END;
GO
CREATE OR ALTER PROCEDURE segnalazioni.LeggiFoto @ID int, @NomeFile nvarchar(255)
AS
BEGIN
    SET NOCOUNT ON;
    IF ISNULL((SELECT TOP (1) Fatto FROM segnalazioni.CopiaIniziale ORDER BY ID DESC), N'') <> N'confermata'
        THROW 58001, 'La copia iniziale delle segnalazioni non e'' confermata: il database non risponde.', 1;
    SELECT Contenuto FROM segnalazioni.Foto WHERE RigaSegnalazione = @ID AND NomeFile = @NomeFile;
END;
GO
-- Un passo intero, insieme o per niente: segnalazione, foto portate dentro da un'app vecchia (fino a
-- 3) e riga di storia. Esito: ok, gia_presente, segnalazione_sconosciuta, gia_chiusa, gia_aperta.
-- Chi puo' fare cosa lo decidono le regole delle funzioni, prima; lo stato si ricontrolla qui, dentro
-- il blocco, perche' due telefoni possono arrivare insieme.
-- I testi entrano come nvarchar(max): un parametro piu' corto della colonna TRONCHEREBBE senza dirlo.
CREATE OR ALTER PROCEDURE segnalazioni.RegistraPasso
    @IdClient nvarchar(64), @IdSegnalazione nvarchar(64), @Azione nvarchar(20), @Operatore nvarchar(max), @PassaA nvarchar(max) = NULL,
    @Testo nvarchar(max) = NULL, @DataIntervento datetime2(0), @DataPrevista date = NULL,
    @IdDispositivo nvarchar(max) = NULL, @VersioneApp nvarchar(max) = NULL,
    @Title nvarchar(max) = NULL, @Titolo nvarchar(max) = NULL, @Commessa nvarchar(max) = NULL, @Ambito nvarchar(max) = NULL,
    @Piano nvarchar(max) = NULL, @Unita nvarchar(max) = NULL, @ParteComune nvarchar(max) = NULL,
    @Foto1Nome nvarchar(255) = NULL, @Foto1 varbinary(max) = NULL,
    @Foto2Nome nvarchar(255) = NULL, @Foto2 varbinary(max) = NULL,
    @Foto3Nome nvarchar(255) = NULL, @Foto3 varbinary(max) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @ID int, @Stato nvarchar(20), @UltimoIdClient nvarchar(64), @Prima int, @Esito nvarchar(40) = N'ok',
            @Portate int, @Ripresa bit = 0, @Nuova bit = 0, @Blocco nvarchar(255) = N'segnalazioni:' + @IdSegnalazione, @Preso int;
    SET @Portate = CASE WHEN @Foto1Nome IS NULL THEN 0 ELSE 1 END + CASE WHEN @Foto2Nome IS NULL THEN 0 ELSE 1 END + CASE WHEN @Foto3Nome IS NULL THEN 0 ELSE 1 END;
    IF @Azione NOT IN (N'apertura', N'passaggio', N'chiusura', N'riapertura') THROW 58002, 'Azione non ammessa.', 1;
    BEGIN TRY
        BEGIN TRANSACTION;
        -- Un passo alla volta per segnalazione: gli altri aspettano, fino a 10 secondi.
        EXEC @Preso = sp_getapplock @Resource = @Blocco, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
        IF @Preso < 0 THROW 58003, 'Segnalazione occupata da un altro invio: si riprova.', 1;
        IF ISNULL((SELECT TOP (1) Fatto FROM segnalazioni.CopiaIniziale ORDER BY ID DESC), N'') <> N'confermata'
            THROW 58001, 'La copia iniziale delle segnalazioni non e'' confermata: il database non risponde.', 1;

        SELECT @ID = ID, @Stato = Stato, @UltimoIdClient = IdClient, @Prima = NumeroFoto
        FROM segnalazioni.Segnalazioni WITH (UPDLOCK) WHERE IdSegnalazione = @IdSegnalazione;
        -- Un passo rimasto a meta' nella lista prima della copia: la segnalazione porta gia' il suo
        -- codice, la storia no. Si completa, senza conflitti e senza contare le foto due volte.
        IF @ID IS NOT NULL AND @UltimoIdClient = @IdClient SET @Ripresa = 1;

        IF EXISTS (SELECT 1 FROM segnalazioni.Interventi WHERE IdClient = @IdClient) SET @Esito = N'gia_presente';
        ELSE IF @ID IS NULL AND @Azione <> N'apertura' SET @Esito = N'segnalazione_sconosciuta';
        ELSE IF @Ripresa = 0 AND @Stato = N'Chiusa' AND @Azione IN (N'passaggio', N'chiusura') SET @Esito = N'gia_chiusa';
        ELSE IF @Ripresa = 0 AND @Stato = N'Aperta' AND @Azione = N'riapertura' SET @Esito = N'gia_aperta';

        IF @Esito = N'ok'
        BEGIN
            IF @ID IS NULL
            BEGIN
                SET @Nuova = 1;
                SET @Prima = 0;
                INSERT INTO segnalazioni.Segnalazioni (IdSegnalazione, IdClient, Title, Titolo, Commessa, CommessaDaSistemare, Ambito, Piano, Unita, ParteComune,
                    Testo, ApertaDa, ApertaIl, Stato, ToccaA, UltimoIntervento, UltimoOperatore, UltimaNota, NumeroFoto, DataPrevista, StatoCodifica)
                VALUES (@IdSegnalazione, @IdClient, @Title, @Titolo, @Commessa,
                    CASE WHEN EXISTS (SELECT 1 FROM gruppo.Commesse c WHERE c.Codice = @Commessa AND c.AltroNomeDi IS NULL) THEN 0 ELSE 1 END,
                    @Ambito, @Piano, @Unita, @ParteComune, @Testo, @Operatore, @DataIntervento, N'Aperta',
                    COALESCE(NULLIF(@PassaA, N''), @Operatore), @DataIntervento, @Operatore, @Testo, 0, @DataPrevista, N'Nuova');
                SET @ID = SCOPE_IDENTITY();
            END
            ELSE IF @Azione <> N'apertura'
                UPDATE segnalazioni.Segnalazioni SET
                    Stato = CASE @Azione WHEN N'chiusura' THEN N'Chiusa' WHEN N'riapertura' THEN N'Aperta' ELSE Stato END,
                    ToccaA = CASE @Azione WHEN N'chiusura' THEN NULL WHEN N'riapertura' THEN COALESCE(NULLIF(@PassaA, N''), @Operatore) ELSE @PassaA END,
                    ChiusaDa = CASE @Azione WHEN N'chiusura' THEN @Operatore WHEN N'riapertura' THEN NULL ELSE ChiusaDa END,
                    ChiusaIl = CASE @Azione WHEN N'chiusura' THEN @DataIntervento WHEN N'riapertura' THEN NULL ELSE ChiusaIl END,
                    DataPrevista = CASE WHEN @Azione = N'chiusura' THEN NULL ELSE @DataPrevista END,
                    IdClient = @IdClient, UltimoIntervento = @DataIntervento, UltimoOperatore = @Operatore, UltimaNota = @Testo,
                    Modified = SYSUTCDATETIME()
                WHERE ID = @ID;

            INSERT INTO segnalazioni.Foto (RigaSegnalazione, NomeFile, IdPasso, Contenuto, Impronta)
            SELECT @ID, v.Nome, @IdClient, v.Contenuto, CONVERT(char(64), HASHBYTES('SHA2_256', v.Contenuto), 2)
            FROM (VALUES (1, @Foto1Nome, @Foto1), (2, @Foto2Nome, @Foto2), (3, @Foto3Nome, @Foto3)) v (N, Nome, Contenuto)
            WHERE v.Nome IS NOT NULL AND NOT EXISTS (SELECT 1 FROM segnalazioni.Foto f WHERE f.RigaSegnalazione = @ID AND f.NomeFile = v.Nome)
            ORDER BY v.N;

            -- Quante foto: quelle di prima piu' quelle portate da questo passo (gia' contate se e' una
            -- ripresa), e mai meno di quelle dell'app che ci sono davvero.
            UPDATE s SET NumeroFoto = q.Numero, Modified = SYSUTCDATETIME()
            FROM segnalazioni.Segnalazioni s
            CROSS APPLY (SELECT COUNT(*) AS Quante FROM segnalazioni.Foto f WHERE f.RigaSegnalazione = s.ID AND f.DellApp = 1) c
            CROSS APPLY (SELECT MAX(x.N) AS Numero FROM (VALUES (c.Quante),
                (@Prima + CASE WHEN @Nuova = 1 OR (@Ripresa = 0 AND @Azione <> N'apertura') THEN @Portate ELSE 0 END)) x (N)) q
            WHERE s.ID = @ID AND s.NumeroFoto <> q.Numero;

            INSERT INTO segnalazioni.Interventi (IdSegnalazione, RigaSegnalazione, IdClient, Azione, Title, Operatore, PassaA, Testo, DataIntervento, NumeroFoto, IdDispositivo, VersioneApp)
            VALUES (@IdSegnalazione, @ID, @IdClient, @Azione, @Azione, @Operatore, @PassaA, @Testo, @DataIntervento, @Portate, @IdDispositivo, @VersioneApp);
        END;
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
    SELECT @Esito AS Esito, @ID AS ID, (SELECT NumeroFoto FROM segnalazioni.Segnalazioni WHERE ID = @ID) AS NumeroFoto;
END;
GO
-- Una foto sola, che arriva dopo il suo passo: foto, conteggio e riga di storia insieme o per niente.
-- Non cambia stato, a chi tocca, ultimo intervento ne' IdClient della segnalazione; vale anche su una chiusa.
CREATE OR ALTER PROCEDURE segnalazioni.RegistraFoto
    @IdClient nvarchar(64), @IdSegnalazione nvarchar(64), @IdPasso nvarchar(64), @Operatore nvarchar(max), @DataIntervento datetime2(0),
    @IdDispositivo nvarchar(max) = NULL, @VersioneApp nvarchar(max) = NULL, @NomeFile nvarchar(255), @Contenuto varbinary(max)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @ID int, @Numero int, @Esito nvarchar(40) = N'ok', @Blocco nvarchar(255) = N'segnalazioni:' + @IdSegnalazione, @Preso int;
    BEGIN TRY
        BEGIN TRANSACTION;
        EXEC @Preso = sp_getapplock @Resource = @Blocco, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
        IF @Preso < 0 THROW 58003, 'Segnalazione occupata da un altro invio: si riprova.', 1;
        IF ISNULL((SELECT TOP (1) Fatto FROM segnalazioni.CopiaIniziale ORDER BY ID DESC), N'') <> N'confermata'
            THROW 58001, 'La copia iniziale delle segnalazioni non e'' confermata: il database non risponde.', 1;

        SELECT @ID = ID FROM segnalazioni.Segnalazioni WITH (UPDLOCK) WHERE IdSegnalazione = @IdSegnalazione;
        IF EXISTS (SELECT 1 FROM segnalazioni.Interventi WHERE IdClient = @IdClient) SET @Esito = N'gia_presente';
        ELSE IF @ID IS NULL SET @Esito = N'segnalazione_sconosciuta';

        IF @Esito = N'ok'
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM segnalazioni.Foto WHERE RigaSegnalazione = @ID AND NomeFile = @NomeFile)
                INSERT INTO segnalazioni.Foto (RigaSegnalazione, NomeFile, IdPasso, Contenuto, Impronta)
                VALUES (@ID, @NomeFile, @IdPasso, @Contenuto, CONVERT(char(64), HASHBYTES('SHA2_256', @Contenuto), 2));
            ELSE
                -- Copiata dalla lista senza la sua riga di storia (invio rimasto a meta'): adesso il passo si sa.
                UPDATE segnalazioni.Foto SET IdPasso = @IdPasso WHERE RigaSegnalazione = @ID AND NomeFile = @NomeFile AND IdPasso IS NULL;

            SELECT @Numero = COUNT(*) FROM segnalazioni.Foto WHERE RigaSegnalazione = @ID AND DellApp = 1;
            UPDATE segnalazioni.Segnalazioni SET NumeroFoto = @Numero, Modified = SYSUTCDATETIME() WHERE ID = @ID AND NumeroFoto < @Numero;

            INSERT INTO segnalazioni.Interventi (IdSegnalazione, RigaSegnalazione, IdClient, Azione, Title, Operatore, PassaA, Testo, DataIntervento, NumeroFoto, IdDispositivo, VersioneApp)
            VALUES (@IdSegnalazione, @ID, @IdClient, N'foto', N'foto', @Operatore, N'', @IdPasso, @DataIntervento, 1, @IdDispositivo, @VersioneApp);
        END;
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
    SELECT @Esito AS Esito, @ID AS ID, (SELECT NumeroFoto FROM segnalazioni.Segnalazioni WHERE ID = @ID) AS NumeroFoto;
END;
GO

-- 3. Le procedure del giro delle foto: legge le foto, segna la copia fatta, niente altro.
-- FotoArchiviate qui e' il numero di foto con la copia SEGNATA, non la colonna: cosi' al primo giro
-- dopo la copia iniziale ogni foto gia' sul server si riconfronta con la sua impronta e si segna,
-- senza ricopiarla. Dal giro dopo non c'e' piu' niente da fare.
CREATE OR ALTER PROCEDURE segnalazioni.GiroFotoElenco
AS
BEGIN
    SET NOCOUNT ON;
    SELECT s.ID, s.IdSegnalazione, s.Commessa, s.Ambito, s.Piano, s.Unita, s.ParteComune, s.NumeroFoto,
           (SELECT COUNT(*) FROM segnalazioni.Foto f WHERE f.RigaSegnalazione = s.ID AND f.PercorsoCopia IS NOT NULL) AS FotoArchiviate, s.CartellaFoto
    FROM segnalazioni.Segnalazioni s WHERE s.NumeroFoto > 0 ORDER BY s.ID;
END;
GO
CREATE OR ALTER PROCEDURE segnalazioni.GiroFotoPassi @IdSegnalazione nvarchar(64)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT ID, IdClient, Azione, Operatore, DataIntervento FROM segnalazioni.Interventi WHERE IdSegnalazione = @IdSegnalazione ORDER BY ID;
END;
GO
CREATE OR ALTER PROCEDURE segnalazioni.GiroFotoNomi @ID int
AS
BEGIN
    SET NOCOUNT ON;
    SELECT ID, NomeFile, Impronta, PercorsoCopia FROM segnalazioni.Foto WHERE RigaSegnalazione = @ID ORDER BY ID;
END;
GO
CREATE OR ALTER PROCEDURE segnalazioni.GiroFotoContenuto @IDFoto int
AS
BEGIN
    SET NOCOUNT ON;
    SELECT Contenuto, Impronta FROM segnalazioni.Foto WHERE ID = @IDFoto;
END;
GO
-- L'impronta e' quella del file RILETTO dal server: se non e' quella della foto, la copia non si segna.
CREATE OR ALTER PROCEDURE segnalazioni.SegnaCopiaFoto @IDFoto int, @Percorso nvarchar(max), @Impronta char(64)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Vera char(64) = (SELECT Impronta FROM segnalazioni.Foto WHERE ID = @IDFoto);
    IF @Vera IS NULL THROW 58020, 'Foto sconosciuta: copia non segnata.', 1;
    IF LEN(ISNULL(@Percorso, N'')) = 0 THROW 58022, 'Percorso della copia vuoto: copia non segnata.', 1;
    IF @Impronta IS NULL OR @Vera <> UPPER(@Impronta) THROW 58021, 'L''impronta della copia non e'' quella della foto: copia non segnata.', 1;
    UPDATE segnalazioni.Foto SET PercorsoCopia = @Percorso, ImprontaCopia = @Vera, CopiataIl = SYSUTCDATETIME()
    WHERE ID = @IDFoto AND (PercorsoCopia IS NULL OR PercorsoCopia <> @Percorso);
    SELECT ID, PercorsoCopia, CopiataIl FROM segnalazioni.Foto WHERE ID = @IDFoto;
END;
GO
-- Quante foto di una segnalazione sono sul server, e dove. Non sposta Modified: una chiusa vecchia
-- non deve ricomparire nell'elenco dell'app per una foto archiviata.
CREATE OR ALTER PROCEDURE segnalazioni.SegnaFotoArchiviate @ID int, @FotoArchiviate int, @CartellaFoto nvarchar(max)
AS
BEGIN
    SET NOCOUNT ON;
    IF @FotoArchiviate IS NULL OR @FotoArchiviate < 0 OR @FotoArchiviate > (SELECT COUNT(*) FROM segnalazioni.Foto WHERE RigaSegnalazione = @ID)
        THROW 58023, 'Foto archiviate piu'' delle foto della segnalazione: non segnate.', 1;
    UPDATE segnalazioni.Segnalazioni SET FotoArchiviate = @FotoArchiviate, CartellaFoto = @CartellaFoto WHERE ID = @ID;
    SELECT ID, FotoArchiviate, CartellaFoto FROM segnalazioni.Segnalazioni WHERE ID = @ID;
END;
GO

-- 4. Per il giro dei task: lo stato e niente altro (nessun testo, nessun nome di persona).
CREATE OR ALTER VIEW segnalazioni.StatoPerTask
AS
    SELECT ID, IdSegnalazione, Stato, ChiusaIl, Modified FROM segnalazioni.Segnalazioni;
GO

-- 5. Tre ruoli, al minimo. Nessun permesso sulle tabelle, nessun DELETE, niente sullo schema intero.
IF DATABASE_PRINCIPAL_ID('segnalazioni_app')  IS NULL CREATE ROLE segnalazioni_app;
IF DATABASE_PRINCIPAL_ID('segnalazioni_foto') IS NULL CREATE ROLE segnalazioni_foto;
IF DATABASE_PRINCIPAL_ID('segnalazioni_task') IS NULL CREATE ROLE segnalazioni_task;
GO
GRANT EXECUTE ON segnalazioni.CercaIntervento TO segnalazioni_app;
GRANT EXECUTE ON segnalazioni.CercaSegnalazione TO segnalazioni_app;
GRANT EXECUTE ON segnalazioni.Elenco TO segnalazioni_app;
GRANT EXECUTE ON segnalazioni.Storia TO segnalazioni_app;
GRANT EXECUTE ON segnalazioni.NomiFoto TO segnalazioni_app;
GRANT EXECUTE ON segnalazioni.LeggiFoto TO segnalazioni_app;
GRANT EXECUTE ON segnalazioni.RegistraPasso TO segnalazioni_app;
GRANT EXECUTE ON segnalazioni.RegistraFoto TO segnalazioni_app;
GRANT EXECUTE ON segnalazioni.GiroFotoElenco TO segnalazioni_foto;
GRANT EXECUTE ON segnalazioni.GiroFotoPassi TO segnalazioni_foto;
GRANT EXECUTE ON segnalazioni.GiroFotoNomi TO segnalazioni_foto;
GRANT EXECUTE ON segnalazioni.GiroFotoContenuto TO segnalazioni_foto;
GRANT EXECUTE ON segnalazioni.SegnaCopiaFoto TO segnalazioni_foto;
GRANT EXECUTE ON segnalazioni.SegnaFotoArchiviate TO segnalazioni_foto;
GRANT SELECT ON segnalazioni.StatoPerTask TO segnalazioni_task;
GO

-- 6. Riscontro (sola lettura). Atteso: tabelle 5, procedure 14, viste 1, trigger 1, permessi 15
--    (14 EXECUTE e 1 SELECT), permessi DELETE 0; righe 0 0 0 0 al primo lancio, copia "non confermata".
SELECT N'tabelle' COLLATE DATABASE_DEFAULT AS cosa, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT AS valore
FROM sys.tables WHERE schema_id = SCHEMA_ID('segnalazioni')
UNION ALL SELECT N'procedure', CAST(COUNT(*) AS nvarchar(20)) FROM sys.procedures WHERE schema_id = SCHEMA_ID('segnalazioni')
UNION ALL SELECT N'viste', CAST(COUNT(*) AS nvarchar(20)) FROM sys.views WHERE schema_id = SCHEMA_ID('segnalazioni')
UNION ALL SELECT N'trigger', CAST(COUNT(*) AS nvarchar(20)) FROM sys.triggers WHERE parent_id = OBJECT_ID('segnalazioni.Interventi')
UNION ALL SELECT N'permessi', CAST(COUNT(*) AS nvarchar(20)) FROM sys.database_permissions p JOIN sys.database_principals r ON r.principal_id = p.grantee_principal_id
    WHERE r.name IN ('segnalazioni_app', 'segnalazioni_foto', 'segnalazioni_task')
UNION ALL SELECT N'permessi DELETE', CAST(COUNT(*) AS nvarchar(20)) FROM sys.database_permissions p JOIN sys.database_principals r ON r.principal_id = p.grantee_principal_id
    WHERE r.name IN ('segnalazioni_app', 'segnalazioni_foto', 'segnalazioni_task') AND p.permission_name IN ('DELETE', 'CONTROL', 'ALTER')
UNION ALL SELECT N'righe Segnalazioni', CAST(COUNT(*) AS nvarchar(20)) FROM segnalazioni.Segnalazioni
UNION ALL SELECT N'righe Interventi', CAST(COUNT(*) AS nvarchar(20)) FROM segnalazioni.Interventi
UNION ALL SELECT N'righe Foto', CAST(COUNT(*) AS nvarchar(20)) FROM segnalazioni.Foto
UNION ALL SELECT N'righe Codifica', CAST(COUNT(*) AS nvarchar(20)) FROM segnalazioni.Codifica
UNION ALL SELECT N'copia', ISNULL((SELECT TOP (1) Fatto FROM segnalazioni.CopiaIniziale ORDER BY ID DESC), N'non confermata');
