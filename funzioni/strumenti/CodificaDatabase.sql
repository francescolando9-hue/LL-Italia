-- Fasi, attivita e lavorazioni sul database (schema "codifica"): tabelle, procedure di carico, ruoli minimi.
-- Passo R1 di "fasi e attivita sul database". Si lancia solo dopo il si' di Francesco.
-- Solo ASCII. Si lancia come amministratore Entra del server, sul database dei dati, con lo script
-- dei comandi SQL col token (diviso sulle righe GO, un pezzo alla volta, si ferma al primo errore).
-- Rieseguibile: crea solo cio' che manca; viste e procedure con CREATE OR ALTER; i GRANT ripetuti non
-- cambiano niente. I MEMBRI dei ruoli non stanno qui (il repository e' pubblico): li aggiunge un file a
-- parte, accanto alla copia di questo, nella cartella degli script del database dell'area App.
--
-- Chi e' l'originale: il master del gruppo (FasiAttivita.json e Lavorazioni.json), tenuto dal
-- Responsabile delle Fatture. Queste tabelle sono una COPIA CARICATA dal master, mai scritta a mano:
-- l'unico modo di scriverle sono le due procedure qui sotto, che ricevono il testo intero del master
-- e la SHA-256 degli stessi byte (CodificaCarica.ps1 legge il file una volta sola).
-- I nomi sono la chiave, con la grafia del master (accenti, maiuscole, apici di m2 e m3).
-- Le DIFFERENZE si cercano in binario (COLLATE Latin1_General_100_BIN2): un cambio di sole maiuscole e'
-- un cambio. Un nome che cambia solo nelle maiuscole non si carica: la procedura si ferma e lo dice
-- (il master dice che un nome non cambia mai; con una collazione che ignora le maiuscole sarebbe la
-- stessa chiave).
-- Una voce che esce dal master non si cancella: resta con NelMaster = 0 (i dati gia' codificati la
-- ritrovano). Nessun DELETE a nessun ruolo.
-- Date e ore in UTC (SYSUTCDATETIME).
-- Collaudo: strumenti/CollaudoCodifica.ps1 controlla questo file (solo ASCII, colonne, ruoli, nessun
-- DELETE) e i due script; il lancio vero si riscontra con la tabella in fondo.

-- 1. Schema e tabelle
IF SCHEMA_ID('codifica') IS NULL EXEC('CREATE SCHEMA codifica');
GO
IF OBJECT_ID('codifica.Caricamenti') IS NULL
CREATE TABLE codifica.Caricamenti (
    ID               int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Caricamenti PRIMARY KEY,
    Master           nvarchar(40)  NOT NULL CONSTRAINT CK_Caricamenti_Master
                                   CHECK (Master IN (N'FasiAttivita.json', N'Lavorazioni.json')),
    Versione         nvarchar(20)  NOT NULL,
    Impronta         char(64)      NOT NULL,   -- l'impronta dichiarata nel master
    ImprontaFile     char(64)      NOT NULL,   -- SHA-256 dei byte letti, calcolata da chi carica
    BasatoSuImpronta char(64)      NULL,       -- solo Lavorazioni.json: basatoSu.impronta
    Righe            int           NOT NULL,
    Nuove            int           NOT NULL,
    Cambiate         int           NOT NULL,
    Uscite           int           NOT NULL,   -- voci passate a NelMaster = 0
    CaricatoIl       datetime2(3)  NOT NULL CONSTRAINT DF_Caricamenti_Il DEFAULT (SYSUTCDATETIME()),
    CaricatoDa       nvarchar(255) NOT NULL CONSTRAINT DF_Caricamenti_Da DEFAULT (SUSER_SNAME())
);
GO
IF OBJECT_ID('codifica.Fasi') IS NULL
CREATE TABLE codifica.Fasi (
    Nome           nvarchar(60)  NOT NULL CONSTRAINT PK_Fasi PRIMARY KEY,
    Ambito         nvarchar(20)  NOT NULL CONSTRAINT CK_Fasi_Ambito
                                 CHECK (Ambito IN (N'cantiere', N'urbanizzazione', N'generale')),
    InUso          bit           NOT NULL,
    NelMaster      bit           NOT NULL CONSTRAINT DF_Fasi_NelMaster DEFAULT (1),
    Ordine         smallint      NOT NULL,     -- posizione nel master, da 1
    VersioneMaster nvarchar(20)  NOT NULL,     -- ultima versione che ha scritto la riga
    Modified       datetime2(3)  NOT NULL CONSTRAINT DF_Fasi_Modified DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT CK_Fasi_Nome CHECK (LEN(Nome) > 0 AND Nome = LTRIM(RTRIM(Nome)))
);
GO
IF OBJECT_ID('codifica.Attivita') IS NULL
CREATE TABLE codifica.Attivita (
    Fase           nvarchar(60)  NOT NULL CONSTRAINT FK_Attivita_Fase REFERENCES codifica.Fasi (Nome),
    Nome           nvarchar(120) NOT NULL,
    InUso          bit           NOT NULL,
    NelMaster      bit           NOT NULL CONSTRAINT DF_Attivita_NelMaster DEFAULT (1),
    Origine        nvarchar(40)  NULL,
    Ordine         smallint      NOT NULL,     -- posizione nella fase, nel master, da 1
    VersioneMaster nvarchar(20)  NOT NULL,
    Modified       datetime2(3)  NOT NULL CONSTRAINT DF_Attivita_Modified DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Attivita PRIMARY KEY (Fase, Nome),
    CONSTRAINT CK_Attivita_Nome CHECK (LEN(Nome) > 0 AND Nome = LTRIM(RTRIM(Nome)))
);
GO
IF OBJECT_ID('codifica.Lavorazioni') IS NULL
CREATE TABLE codifica.Lavorazioni (
    Codice         char(8)       NOT NULL CONSTRAINT PK_Lavorazioni PRIMARY KEY
                                 CONSTRAINT CK_Lavorazioni_Codice CHECK (Codice LIKE 'LAV[0-9][0-9][0-9][0-9][0-9]'),
    Attivita       nvarchar(120) NOT NULL,     -- il nome dell'attivita, uguale in tutte le sue fasi
    Nome           nvarchar(200) NOT NULL,
    UM             nvarchar(10)  NOT NULL,     -- come nel master, anche vuota
    Tipo           nvarchar(20)  NOT NULL CONSTRAINT CK_Lavorazioni_Tipo
                                 CHECK (Tipo IN (N'Lavorazione', N'Fornitura', N'Posa', N'Consumo')),
    Origine        nvarchar(40)  NULL,
    InUso          bit           NOT NULL,
    NelMaster      bit           NOT NULL CONSTRAINT DF_Lavorazioni_NelMaster DEFAULT (1),
    SostituitaDa   char(8)       NULL CONSTRAINT FK_Lavorazioni_SostituitaDa REFERENCES codifica.Lavorazioni (Codice),
    VersioneMaster nvarchar(20)  NOT NULL,
    Modified       datetime2(3)  NOT NULL CONSTRAINT DF_Lavorazioni_Modified DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT CK_Lavorazioni_Nome CHECK (LEN(Nome) > 0)
);
GO
-- Una lavorazione puo' stare in piu' fasi (per esempio i lotti delle urbanizzazioni).
IF OBJECT_ID('codifica.LavorazioniFasi') IS NULL
CREATE TABLE codifica.LavorazioniFasi (
    Codice         char(8)       NOT NULL CONSTRAINT FK_LavorazioniFasi_Codice REFERENCES codifica.Lavorazioni (Codice),
    Fase           nvarchar(60)  NOT NULL CONSTRAINT FK_LavorazioniFasi_Fase REFERENCES codifica.Fasi (Nome),
    NelMaster      bit           NOT NULL CONSTRAINT DF_LavorazioniFasi_NelMaster DEFAULT (1),
    VersioneMaster nvarchar(20)  NOT NULL,
    Modified       datetime2(3)  NOT NULL CONSTRAINT DF_LavorazioniFasi_Modified DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_LavorazioniFasi PRIMARY KEY (Codice, Fase)
);
GO

-- Chi e' l'originale: 'file' (il master, caricato con le procedure qui sotto) o 'database' (le tabelle,
-- scritte dalle procedure di CodificaOriginale.sql). Una riga sola. Con 'database' i carichi sono rifiutati.
IF OBJECT_ID('codifica.Stato') IS NULL
CREATE TABLE codifica.Stato (
    ID             tinyint       NOT NULL CONSTRAINT PK_Stato PRIMARY KEY CONSTRAINT CK_Stato_ID CHECK (ID = 1),
    Originale      varchar(8)    NOT NULL CONSTRAINT CK_Stato_Originale CHECK (Originale IN ('file', 'database')),
    CambiatoIl     datetime2(3)  NOT NULL CONSTRAINT DF_Stato_Il DEFAULT (SYSUTCDATETIME()),
    CambiatoDa     nvarchar(255) NOT NULL CONSTRAINT DF_Stato_Da DEFAULT (SUSER_SNAME())
);
GO
IF NOT EXISTS (SELECT 1 FROM codifica.Stato) INSERT INTO codifica.Stato (ID, Originale) VALUES (1, 'file');
GO

-- 2. La vista che si legge: una riga per lavorazione e fase, con l'attivita.
CREATE OR ALTER VIEW codifica.VistaLavorazioni AS
SELECT lf.Fase, l.Attivita, l.Codice, l.Nome, l.UM, l.Tipo, l.InUso, l.SostituitaDa,
       CAST(CASE WHEN l.NelMaster = 1 AND lf.NelMaster = 1 THEN 1 ELSE 0 END AS bit) AS NelMaster
FROM codifica.LavorazioniFasi lf
JOIN codifica.Lavorazioni l ON l.Codice = lf.Codice;
GO

-- 3. Le due procedure di carico: l'UNICO modo di scrivere nello schema.
--    Ricevono il testo del master e la SHA-256 degli stessi byte, calcolata da chi carica.
--    Se l'ultimo carico di quel master ha la stessa ImprontaFile non scrivono niente ("invariato").
--    Una versione gia' caricata con un'altra impronta dichiarata e' rifiutata (il master non si riscrive
--    a parita' di versione). Ogni controllo che fallisce ferma tutto prima di scrivere (THROW 5xxxx).
--    Le tabelle temporanee hanno la collazione del database (errore 468 con tempdb); le differenze si
--    cercano in binario.
CREATE OR ALTER PROCEDURE codifica.CaricaFasiAttivita
    @Json nvarchar(max), @ImprontaFile char(64)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF EXISTS (SELECT 1 FROM codifica.Stato WHERE Originale = 'database')
        THROW 50020, N'L''originale e'' il database: i master non si caricano piu'' dai file.', 1;
    IF ISJSON(@Json) <> 1 THROW 50001, N'FasiAttivita.json: il testo non e'' JSON valido.', 1;
    IF @ImprontaFile IS NULL OR @ImprontaFile LIKE '%[^0-9a-f]%' THROW 50000, N'ImprontaFile: servono 64 cifre esadecimali minuscole.', 1;
    DECLARE @Versione nvarchar(20) = JSON_VALUE(@Json, '$.versione'),
            @Impronta char(64) = JSON_VALUE(@Json, '$.impronta');
    IF @Versione IS NULL OR @Impronta IS NULL THROW 50002, N'FasiAttivita.json: mancano versione o impronta.', 1;
    IF EXISTS (SELECT 1 FROM codifica.Caricamenti WHERE Master = N'FasiAttivita.json' AND Versione = @Versione AND Impronta <> @Impronta)
        THROW 50003, N'FasiAttivita.json: questa versione e'' gia'' stata caricata con un''altra impronta.', 1;
    IF @ImprontaFile = (SELECT TOP 1 ImprontaFile FROM codifica.Caricamenti WHERE Master = N'FasiAttivita.json' ORDER BY ID DESC)
    BEGIN SELECT N'invariato' AS Esito, @Versione AS Versione; RETURN; END;

    CREATE TABLE #F (Nome nvarchar(4000) COLLATE DATABASE_DEFAULT, Ambito nvarchar(4000) COLLATE DATABASE_DEFAULT,
                     InUso bit, Ordine int);
    INSERT INTO #F (Nome, Ambito, InUso, Ordine)
    SELECT j.Nome, j.Ambito, j.InUso, CAST(f.[key] AS int) + 1
    FROM OPENJSON(@Json, '$.fasi') f
    CROSS APPLY OPENJSON(f.value) WITH (Nome nvarchar(4000) '$.nome', Ambito nvarchar(4000) '$.ambito', InUso bit '$.inUso') j;
    CREATE TABLE #A (Fase nvarchar(4000) COLLATE DATABASE_DEFAULT, Nome nvarchar(4000) COLLATE DATABASE_DEFAULT,
                     InUso bit, Origine nvarchar(4000) COLLATE DATABASE_DEFAULT, Ordine int);
    INSERT INTO #A (Fase, Nome, InUso, Origine, Ordine)
    SELECT JSON_VALUE(f.value, '$.nome'), j.Nome, j.InUso, j.Origine, CAST(a.[key] AS int) + 1
    FROM OPENJSON(@Json, '$.fasi') f
    CROSS APPLY OPENJSON(f.value, '$.attivita') a
    CROSS APPLY OPENJSON(a.value) WITH (Nome nvarchar(4000) '$.nome', InUso bit '$.inUso', Origine nvarchar(4000) '$.origine') j;

    IF NOT EXISTS (SELECT 1 FROM #F) THROW 50004, N'FasiAttivita.json: nessuna fase.', 1;
    IF EXISTS (SELECT 1 FROM #F WHERE Nome IS NULL OR Ambito IS NULL OR InUso IS NULL OR LEN(Nome) > 60)
        THROW 50005, N'FasiAttivita.json: una fase senza nome, ambito o inUso, o col nome oltre 60 caratteri.', 1;
    IF EXISTS (SELECT Nome FROM #F GROUP BY Nome HAVING COUNT(*) > 1)
        THROW 50006, N'FasiAttivita.json: due fasi con lo stesso nome.', 1;
    IF EXISTS (SELECT 1 FROM #A WHERE Nome IS NULL OR InUso IS NULL OR LEN(Nome) > 120 OR LEN(Origine) > 40)
        THROW 50007, N'FasiAttivita.json: un''attivita senza nome o inUso, o con un testo troppo lungo.', 1;
    IF EXISTS (SELECT Fase, Nome FROM #A GROUP BY Fase, Nome HAVING COUNT(*) > 1)
        THROW 50008, N'FasiAttivita.json: due attivita con lo stesso nome nella stessa fase.', 1;
    IF EXISTS (SELECT 1 FROM #F s JOIN codifica.Fasi t ON t.Nome = s.Nome
               WHERE t.Nome COLLATE Latin1_General_100_BIN2 <> s.Nome COLLATE Latin1_General_100_BIN2)
        THROW 50009, N'FasiAttivita.json: una fase gia'' caricata ha cambiato solo le maiuscole. Il nome non cambia mai: va chiesto a chi tiene il master.', 1;
    IF EXISTS (SELECT 1 FROM #A s JOIN codifica.Attivita t ON t.Fase = s.Fase AND t.Nome = s.Nome
               WHERE t.Fase COLLATE Latin1_General_100_BIN2 <> s.Fase COLLATE Latin1_General_100_BIN2
                  OR t.Nome COLLATE Latin1_General_100_BIN2 <> s.Nome COLLATE Latin1_General_100_BIN2)
        THROW 50010, N'FasiAttivita.json: un''attivita gia'' caricata ha cambiato solo le maiuscole. Il nome non cambia mai: va chiesto a chi tiene il master.', 1;

    DECLARE @Nuove int = 0, @Cambiate int = 0, @Uscite int = 0, @n int;
    BEGIN TRANSACTION;
        -- Fasi
        SELECT @n = COUNT(*) FROM #F s WHERE NOT EXISTS (SELECT 1 FROM codifica.Fasi t WHERE t.Nome = s.Nome); SET @Nuove += @n;
        SELECT @n = COUNT(*) FROM #F s JOIN codifica.Fasi t ON t.Nome = s.Nome
            WHERE t.Ambito COLLATE Latin1_General_100_BIN2 <> s.Ambito COLLATE Latin1_General_100_BIN2
               OR t.InUso <> s.InUso OR t.Ordine <> s.Ordine OR t.NelMaster = 0; SET @Cambiate += @n;
        SELECT @n = COUNT(*) FROM codifica.Fasi t WHERE t.NelMaster = 1 AND NOT EXISTS (SELECT 1 FROM #F s WHERE s.Nome = t.Nome); SET @Uscite += @n;
        UPDATE t SET Ambito = s.Ambito, InUso = s.InUso, Ordine = s.Ordine, NelMaster = 1, VersioneMaster = @Versione, Modified = SYSUTCDATETIME()
            FROM codifica.Fasi t JOIN #F s ON s.Nome = t.Nome
            WHERE t.Ambito COLLATE Latin1_General_100_BIN2 <> s.Ambito COLLATE Latin1_General_100_BIN2
               OR t.InUso <> s.InUso OR t.Ordine <> s.Ordine OR t.NelMaster = 0;
        INSERT INTO codifica.Fasi (Nome, Ambito, InUso, NelMaster, Ordine, VersioneMaster)
            SELECT s.Nome, s.Ambito, s.InUso, 1, s.Ordine, @Versione FROM #F s
            WHERE NOT EXISTS (SELECT 1 FROM codifica.Fasi t WHERE t.Nome = s.Nome);
        UPDATE t SET NelMaster = 0, VersioneMaster = @Versione, Modified = SYSUTCDATETIME()
            FROM codifica.Fasi t WHERE t.NelMaster = 1 AND NOT EXISTS (SELECT 1 FROM #F s WHERE s.Nome = t.Nome);
        -- Attivita
        SELECT @n = COUNT(*) FROM #A s WHERE NOT EXISTS (SELECT 1 FROM codifica.Attivita t WHERE t.Fase = s.Fase AND t.Nome = s.Nome); SET @Nuove += @n;
        SELECT @n = COUNT(*) FROM #A s JOIN codifica.Attivita t ON t.Fase = s.Fase AND t.Nome = s.Nome
            WHERE t.InUso <> s.InUso OR t.Ordine <> s.Ordine OR t.NelMaster = 0
               OR ISNULL(t.Origine, N'') COLLATE Latin1_General_100_BIN2 <> ISNULL(s.Origine, N'') COLLATE Latin1_General_100_BIN2; SET @Cambiate += @n;
        SELECT @n = COUNT(*) FROM codifica.Attivita t WHERE t.NelMaster = 1 AND NOT EXISTS (SELECT 1 FROM #A s WHERE s.Fase = t.Fase AND s.Nome = t.Nome); SET @Uscite += @n;
        UPDATE t SET InUso = s.InUso, Origine = s.Origine, Ordine = s.Ordine, NelMaster = 1, VersioneMaster = @Versione, Modified = SYSUTCDATETIME()
            FROM codifica.Attivita t JOIN #A s ON s.Fase = t.Fase AND s.Nome = t.Nome
            WHERE t.InUso <> s.InUso OR t.Ordine <> s.Ordine OR t.NelMaster = 0
               OR ISNULL(t.Origine, N'') COLLATE Latin1_General_100_BIN2 <> ISNULL(s.Origine, N'') COLLATE Latin1_General_100_BIN2;
        INSERT INTO codifica.Attivita (Fase, Nome, InUso, NelMaster, Origine, Ordine, VersioneMaster)
            SELECT s.Fase, s.Nome, s.InUso, 1, s.Origine, s.Ordine, @Versione FROM #A s
            WHERE NOT EXISTS (SELECT 1 FROM codifica.Attivita t WHERE t.Fase = s.Fase AND t.Nome = s.Nome);
        UPDATE t SET NelMaster = 0, VersioneMaster = @Versione, Modified = SYSUTCDATETIME()
            FROM codifica.Attivita t WHERE t.NelMaster = 1 AND NOT EXISTS (SELECT 1 FROM #A s WHERE s.Fase = t.Fase AND s.Nome = t.Nome);

        INSERT INTO codifica.Caricamenti (Master, Versione, Impronta, ImprontaFile, BasatoSuImpronta, Righe, Nuove, Cambiate, Uscite)
        VALUES (N'FasiAttivita.json', @Versione, @Impronta, @ImprontaFile, NULL,
                (SELECT COUNT(*) FROM #F) + (SELECT COUNT(*) FROM #A), @Nuove, @Cambiate, @Uscite);
    COMMIT TRANSACTION;
    SELECT N'caricato' AS Esito, @Versione AS Versione, (SELECT COUNT(*) FROM #F) AS Fasi, (SELECT COUNT(*) FROM #A) AS Attivita,
           @Nuove AS Nuove, @Cambiate AS Cambiate, @Uscite AS Uscite;
END;
GO

CREATE OR ALTER PROCEDURE codifica.CaricaLavorazioni
    @Json nvarchar(max), @ImprontaFile char(64)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF EXISTS (SELECT 1 FROM codifica.Stato WHERE Originale = 'database')
        THROW 50120, N'L''originale e'' il database: i master non si caricano piu'' dai file.', 1;
    IF ISJSON(@Json) <> 1 THROW 50101, N'Lavorazioni.json: il testo non e'' JSON valido.', 1;
    IF @ImprontaFile IS NULL OR @ImprontaFile LIKE '%[^0-9a-f]%' THROW 50100, N'ImprontaFile: servono 64 cifre esadecimali minuscole.', 1;
    DECLARE @Versione nvarchar(20) = JSON_VALUE(@Json, '$.versione'),
            @Impronta char(64) = JSON_VALUE(@Json, '$.impronta'),
            @BasatoSu char(64) = JSON_VALUE(@Json, '$.basatoSu.impronta');
    IF @Versione IS NULL OR @Impronta IS NULL OR @BasatoSu IS NULL
        THROW 50102, N'Lavorazioni.json: mancano versione, impronta o basatoSu.impronta.', 1;
    -- Le lavorazioni valgono solo sul master delle fasi con cui sono state scritte: deve essere l'ultimo caricato.
    IF ISNULL((SELECT TOP 1 Impronta FROM codifica.Caricamenti WHERE Master = N'FasiAttivita.json' ORDER BY ID DESC), '') <> @BasatoSu
        THROW 50103, N'Lavorazioni.json: e'' scritto su un''altra versione di FasiAttivita.json di quella caricata. Carica prima il master delle fasi.', 1;
    IF EXISTS (SELECT 1 FROM codifica.Caricamenti WHERE Master = N'Lavorazioni.json' AND Versione = @Versione AND Impronta <> @Impronta)
        THROW 50104, N'Lavorazioni.json: questa versione e'' gia'' stata caricata con un''altra impronta.', 1;
    IF @ImprontaFile = (SELECT TOP 1 ImprontaFile FROM codifica.Caricamenti WHERE Master = N'Lavorazioni.json' ORDER BY ID DESC)
    BEGIN SELECT N'invariato' AS Esito, @Versione AS Versione; RETURN; END;

    CREATE TABLE #L (Codice nvarchar(4000) COLLATE DATABASE_DEFAULT, Attivita nvarchar(4000) COLLATE DATABASE_DEFAULT,
                     Nome nvarchar(4000) COLLATE DATABASE_DEFAULT, UM nvarchar(4000) COLLATE DATABASE_DEFAULT,
                     Tipo nvarchar(4000) COLLATE DATABASE_DEFAULT, Origine nvarchar(4000) COLLATE DATABASE_DEFAULT,
                     InUso bit, SostituitaDa nvarchar(4000) COLLATE DATABASE_DEFAULT, Fasi nvarchar(max) COLLATE DATABASE_DEFAULT);
    INSERT INTO #L
    SELECT Codice, Attivita, Nome, UM, Tipo, Origine, InUso, SostituitaDa, Fasi
    FROM OPENJSON(@Json, '$.lavorazioni') WITH (
        Codice nvarchar(4000) '$.codice', Attivita nvarchar(4000) '$.attivita', Nome nvarchar(4000) '$.nome',
        UM nvarchar(4000) '$.um', Tipo nvarchar(4000) '$.tipo', Origine nvarchar(4000) '$.origine',
        InUso bit '$.inUso', SostituitaDa nvarchar(4000) '$.sostituitaDa', Fasi nvarchar(max) '$.fasi' AS JSON);
    CREATE TABLE #LF (Codice nvarchar(4000) COLLATE DATABASE_DEFAULT, Fase nvarchar(4000) COLLATE DATABASE_DEFAULT,
                      Attivita nvarchar(4000) COLLATE DATABASE_DEFAULT);
    INSERT INTO #LF SELECT l.Codice, f.value, l.Attivita FROM #L l CROSS APPLY OPENJSON(l.Fasi) f;

    IF NOT EXISTS (SELECT 1 FROM #L) THROW 50105, N'Lavorazioni.json: nessuna lavorazione.', 1;
    IF EXISTS (SELECT 1 FROM #L WHERE Codice IS NULL OR Codice NOT LIKE 'LAV[0-9][0-9][0-9][0-9][0-9]' OR LEN(Codice) <> 8
                                   OR Attivita IS NULL OR Nome IS NULL OR UM IS NULL OR Tipo IS NULL OR InUso IS NULL
                                   OR LEN(Nome) > 200 OR LEN(Attivita) > 120 OR LEN(UM) > 10 OR LEN(Origine) > 40)
        THROW 50106, N'Lavorazioni.json: una lavorazione con un campo mancante, un codice fuori forma o un testo troppo lungo.', 1;
    IF EXISTS (SELECT Codice FROM #L GROUP BY Codice HAVING COUNT(*) > 1)
        THROW 50107, N'Lavorazioni.json: due lavorazioni con lo stesso codice.', 1;
    IF EXISTS (SELECT 1 FROM #L l WHERE NOT EXISTS (SELECT 1 FROM #LF x WHERE x.Codice = l.Codice))
        THROW 50108, N'Lavorazioni.json: una lavorazione senza fase.', 1;
    IF EXISTS (SELECT Codice, Fase FROM #LF GROUP BY Codice, Fase HAVING COUNT(*) > 1)
        THROW 50112, N'Lavorazioni.json: una lavorazione con la stessa fase due volte.', 1;
    IF EXISTS (SELECT 1 FROM #LF x WHERE NOT EXISTS (
                   SELECT 1 FROM codifica.Attivita a WHERE a.NelMaster = 1
                     AND a.Fase COLLATE Latin1_General_100_BIN2 = x.Fase COLLATE Latin1_General_100_BIN2
                     AND a.Nome COLLATE Latin1_General_100_BIN2 = x.Attivita COLLATE Latin1_General_100_BIN2))
        THROW 50109, N'Lavorazioni.json: una coppia fase e attivita che non c''e'' nel master delle fasi caricato.', 1;
    IF EXISTS (SELECT 1 FROM #L l WHERE l.SostituitaDa IS NOT NULL AND NOT EXISTS (SELECT 1 FROM #L s WHERE s.Codice = l.SostituitaDa))
        THROW 50110, N'Lavorazioni.json: sostituitaDa punta a un codice che non c''e''.', 1;
    -- Un codice gia' dato non cambia attivita ne' nome (regola del master): se succede ci si ferma.
    IF EXISTS (SELECT 1 FROM #L s JOIN codifica.Lavorazioni t ON t.Codice = s.Codice
               WHERE t.Nome COLLATE Latin1_General_100_BIN2 <> s.Nome COLLATE Latin1_General_100_BIN2
                  OR t.Attivita COLLATE Latin1_General_100_BIN2 <> s.Attivita COLLATE Latin1_General_100_BIN2)
        THROW 50111, N'Lavorazioni.json: un codice gia'' caricato ha cambiato nome o attivita. Il master dice che non succede: va chiesto a chi lo tiene.', 1;

    DECLARE @Nuove int = 0, @Cambiate int = 0, @Uscite int = 0, @n int;
    BEGIN TRANSACTION;
        SELECT @n = COUNT(*) FROM #L s WHERE NOT EXISTS (SELECT 1 FROM codifica.Lavorazioni t WHERE t.Codice = s.Codice); SET @Nuove += @n;
        SELECT @n = COUNT(*) FROM #L s JOIN codifica.Lavorazioni t ON t.Codice = s.Codice
            WHERE t.UM COLLATE Latin1_General_100_BIN2 <> s.UM COLLATE Latin1_General_100_BIN2
               OR t.Tipo COLLATE Latin1_General_100_BIN2 <> s.Tipo COLLATE Latin1_General_100_BIN2
               OR ISNULL(t.Origine, N'') COLLATE Latin1_General_100_BIN2 <> ISNULL(s.Origine, N'') COLLATE Latin1_General_100_BIN2
               OR t.InUso <> s.InUso OR ISNULL(t.SostituitaDa, '') <> ISNULL(s.SostituitaDa, '') OR t.NelMaster = 0; SET @Cambiate += @n;
        SELECT @n = COUNT(*) FROM codifica.Lavorazioni t WHERE t.NelMaster = 1 AND NOT EXISTS (SELECT 1 FROM #L s WHERE s.Codice = t.Codice); SET @Uscite += @n;
        -- Prima senza SostituitaDa (la riga a cui punta potrebbe non esserci ancora), poi SostituitaDa.
        UPDATE t SET UM = s.UM, Tipo = s.Tipo, Origine = s.Origine, InUso = s.InUso, NelMaster = 1, VersioneMaster = @Versione, Modified = SYSUTCDATETIME()
            FROM codifica.Lavorazioni t JOIN #L s ON s.Codice = t.Codice
            WHERE t.UM COLLATE Latin1_General_100_BIN2 <> s.UM COLLATE Latin1_General_100_BIN2
               OR t.Tipo COLLATE Latin1_General_100_BIN2 <> s.Tipo COLLATE Latin1_General_100_BIN2
               OR ISNULL(t.Origine, N'') COLLATE Latin1_General_100_BIN2 <> ISNULL(s.Origine, N'') COLLATE Latin1_General_100_BIN2
               OR t.InUso <> s.InUso OR t.NelMaster = 0;
        INSERT INTO codifica.Lavorazioni (Codice, Attivita, Nome, UM, Tipo, Origine, InUso, NelMaster, SostituitaDa, VersioneMaster)
            SELECT s.Codice, s.Attivita, s.Nome, s.UM, s.Tipo, s.Origine, s.InUso, 1, NULL, @Versione FROM #L s
            WHERE NOT EXISTS (SELECT 1 FROM codifica.Lavorazioni t WHERE t.Codice = s.Codice);
        UPDATE t SET SostituitaDa = s.SostituitaDa, VersioneMaster = @Versione, Modified = SYSUTCDATETIME()
            FROM codifica.Lavorazioni t JOIN #L s ON s.Codice = t.Codice
            WHERE ISNULL(t.SostituitaDa, '') <> ISNULL(s.SostituitaDa, '');
        UPDATE t SET NelMaster = 0, VersioneMaster = @Versione, Modified = SYSUTCDATETIME()
            FROM codifica.Lavorazioni t WHERE t.NelMaster = 1 AND NOT EXISTS (SELECT 1 FROM #L s WHERE s.Codice = t.Codice);
        -- Legame lavorazione-fase
        UPDATE t SET NelMaster = 1, VersioneMaster = @Versione, Modified = SYSUTCDATETIME()
            FROM codifica.LavorazioniFasi t JOIN #LF s ON s.Codice = t.Codice AND s.Fase = t.Fase WHERE t.NelMaster = 0;
        INSERT INTO codifica.LavorazioniFasi (Codice, Fase, NelMaster, VersioneMaster)
            SELECT s.Codice, s.Fase, 1, @Versione FROM #LF s
            WHERE NOT EXISTS (SELECT 1 FROM codifica.LavorazioniFasi t WHERE t.Codice = s.Codice AND t.Fase = s.Fase);
        UPDATE t SET NelMaster = 0, VersioneMaster = @Versione, Modified = SYSUTCDATETIME()
            FROM codifica.LavorazioniFasi t WHERE t.NelMaster = 1 AND NOT EXISTS (SELECT 1 FROM #LF s WHERE s.Codice = t.Codice AND s.Fase = t.Fase);

        INSERT INTO codifica.Caricamenti (Master, Versione, Impronta, ImprontaFile, BasatoSuImpronta, Righe, Nuove, Cambiate, Uscite)
        VALUES (N'Lavorazioni.json', @Versione, @Impronta, @ImprontaFile, @BasatoSu, (SELECT COUNT(*) FROM #L), @Nuove, @Cambiate, @Uscite);
    COMMIT TRANSACTION;
    SELECT N'caricato' AS Esito, @Versione AS Versione, (SELECT COUNT(*) FROM #L) AS Lavorazioni, (SELECT COUNT(*) FROM #LF) AS LavorazioniFasi,
           @Nuove AS Nuove, @Cambiate AS Cambiate, @Uscite AS Uscite;
END;
GO

-- 4. Due ruoli, al minimo.
--    codifica_lettura : chi legge (giri, gateway di Power BI, funzioni dell'app quando una lettura passa qui).
--    codifica_carico  : chi carica il master. Solo le due procedure; legge i caricamenti per il riscontro.
IF DATABASE_PRINCIPAL_ID('codifica_lettura') IS NULL CREATE ROLE codifica_lettura;
IF DATABASE_PRINCIPAL_ID('codifica_carico')  IS NULL CREATE ROLE codifica_carico;
GO
GRANT SELECT ON codifica.Fasi             TO codifica_lettura;
GRANT SELECT ON codifica.Attivita         TO codifica_lettura;
GRANT SELECT ON codifica.Lavorazioni      TO codifica_lettura;
GRANT SELECT ON codifica.LavorazioniFasi  TO codifica_lettura;
GRANT SELECT ON codifica.VistaLavorazioni TO codifica_lettura;
GRANT SELECT ON codifica.Caricamenti      TO codifica_lettura;
GRANT SELECT ON codifica.Caricamenti      TO codifica_carico;
GRANT SELECT ON codifica.Stato            TO codifica_lettura;
GRANT SELECT ON codifica.Stato            TO codifica_carico;
GRANT EXECUTE ON codifica.CaricaFasiAttivita TO codifica_carico;
GRANT EXECUTE ON codifica.CaricaLavorazioni  TO codifica_carico;
-- Nessun DELETE, nessun INSERT o UPDATE diretto, nessun permesso sullo schema intero, nessun db_owner.
GO

-- 5. Riscontro (sola lettura), una tabella finale. Atteso dopo il primo lancio: tabelle 6, viste 1,
--    procedure 2, permessi 11 (uno per riga), nessun DELETE, righe 0 nelle cinque tabelle dei dati,
--    Stato 'file'. Dopo CodificaOriginale.sql i numeri sono quelli del riscontro di quel file.
--    COLLATE DATABASE_DEFAULT su ogni testo delle UNION con viste di sistema (errore 451).
SELECT N'tabelle' COLLATE DATABASE_DEFAULT AS cosa, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT AS valore
FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'codifica' AND TABLE_TYPE = 'BASE TABLE'
UNION ALL
SELECT N'viste' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'codifica' AND TABLE_TYPE = 'VIEW'
UNION ALL
SELECT N'procedure' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM sys.procedures WHERE SCHEMA_NAME(schema_id) = 'codifica'
UNION ALL
SELECT N'permesso' COLLATE DATABASE_DEFAULT,
       (pr.name COLLATE DATABASE_DEFAULT + N' ' + p.permission_name COLLATE DATABASE_DEFAULT + N' '
        + OBJECT_SCHEMA_NAME(p.major_id) COLLATE DATABASE_DEFAULT + N'.' + OBJECT_NAME(p.major_id) COLLATE DATABASE_DEFAULT) COLLATE DATABASE_DEFAULT
FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id
WHERE pr.name IN ('codifica_lettura', 'codifica_carico')
UNION ALL
SELECT N'permessi DELETE' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM sys.database_permissions p WHERE p.permission_name = 'DELETE' AND OBJECT_SCHEMA_NAME(p.major_id) = 'codifica'
UNION ALL
SELECT N'righe Fasi' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.Fasi
UNION ALL
SELECT N'righe Attivita' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.Attivita
UNION ALL
SELECT N'righe Lavorazioni' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.Lavorazioni
UNION ALL
SELECT N'righe LavorazioniFasi' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.LavorazioniFasi
UNION ALL
SELECT N'righe Caricamenti' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.Caricamenti
UNION ALL
SELECT N'originale' COLLATE DATABASE_DEFAULT, CAST(Originale AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM codifica.Stato;
