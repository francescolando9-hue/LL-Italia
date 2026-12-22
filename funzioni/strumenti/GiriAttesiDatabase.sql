-- Giri attesi: l'elenco dei giri automatici, le partenze previste e il battito del controllo dell'app.
-- Serve alla notifica dei giri fermi (Francesco, 22/12/2026) e al riquadro Giri della Home.
-- Solo ASCII. Si lancia come amministratore Entra del server, sul database dei dati, con lo script
-- dei comandi SQL col token (diviso sulle righe GO, un pezzo alla volta, si ferma al primo errore).
-- Rieseguibile: crea solo cio' che manca; i GRANT ripetuti non cambiano niente.
-- Vuole la tabella giri.Esiti, che c'e' gia'. Non la cambia.
-- I GIRI in elenco e i MEMBRI dei ruoli non stanno qui (il repository e' pubblico): li mette un file a
-- parte, accanto alla copia di questo, nella cartella degli script del database dell'area App.
--
-- Chi scrive cosa:
--   l'elenco e l'interruttore di ogni giro : l'amministratore (giri.AccendiGiro)
--   le partenze previste                    : il controllo dei giri sul PC (giri.ScriviAttesa)
--   il battito del controllo dell'app       : le funzioni dell'app (giri.ScriviControlloApp)
--   l'esito del controllo sul PC            : il controllo dei giri sul PC (giri.ScriviEsitoControllo)
-- Date e ore in UTC (SYSUTCDATETIME). Nessun DELETE. La regola che legge queste tabelle e' una sola:
-- funzioni/src/attese-giri.js.

-- 1. Tabelle
IF OBJECT_ID('giri.Attesi') IS NULL
CREATE TABLE giri.Attesi (
    Area             nvarchar(60)  NOT NULL CONSTRAINT CK_Attesi_Area CHECK (LEN(Area) > 0),
    Giro             nvarchar(120) NOT NULL CONSTRAINT CK_Attesi_Giro CHECK (LEN(Giro) > 0),
    Pc               nvarchar(60)  NULL,
    TolleranzaMinuti int           NOT NULL CONSTRAINT DF_Attesi_Tolleranza DEFAULT (30)
                                   CONSTRAINT CK_Attesi_Tolleranza CHECK (TolleranzaMinuti BETWEEN 1 AND 1440),
    -- Con la cadenza il giro si giudica da quella; vuota, dalle partenze di giri.CorseAttese.
    -- La tolleranza comprende la durata della corsa: l'esito si scrive alla fine.
    -- Un giro di una volta al giorno va a partenze, non a cadenza 24: la notte in cui torna l'ora
    -- solare fra due corse passano 25 ore. Un giro ogni ora o piu' spesso va a cadenza.
    CadenzaOre       decimal(9,4)  NULL CONSTRAINT CK_Attesi_Cadenza CHECK (CadenzaOre > 0),
    -- Un giro nasce spento: acceso senza che scriva i suoi esiti darebbe falsi allarmi.
    Acceso           bit           NOT NULL CONSTRAINT DF_Attesi_Acceso DEFAULT (0),
    AttivoDal        datetime2(0)  NULL,
    CONSTRAINT PK_Attesi PRIMARY KEY (Area, Giro),
    CONSTRAINT CK_Attesi_AttivoDal CHECK (Acceso = 0 OR AttivoDal IS NOT NULL)
);
GO
IF OBJECT_ID('giri.CorseAttese') IS NULL
CREATE TABLE giri.CorseAttese (
    Area        nvarchar(60)  NOT NULL,
    Giro        nvarchar(120) NOT NULL,
    Attesa      datetime2(0)  NOT NULL,
    ScrittaIl   datetime2(0)  NOT NULL CONSTRAINT DF_CorseAttese_ScrittaIl DEFAULT (SYSUTCDATETIME()),
    AnnullataIl datetime2(0)  NULL,
    CONSTRAINT PK_CorseAttese PRIMARY KEY (Area, Giro, Attesa),
    CONSTRAINT FK_CorseAttese_Attesi FOREIGN KEY (Area, Giro) REFERENCES giri.Attesi (Area, Giro)
);
GO

-- 2. La prossima partenza prevista di un giro, come la da' Windows (in UTC). NULL = nessuna.
--    Si chiama a ogni controllo: la stessa partenza rilanciata non fa una seconda riga.
--    Una partenza futura diversa da quella detta ora e' stata spostata: si annulla. Quelle passate, e
--    quelle dei prossimi 5 minuti (gli orologi del PC e del database non sono uguali), restano: sono
--    proprio quelle che servono per accorgersi di una corsa mancata.
CREATE OR ALTER PROCEDURE giri.ScriviAttesa
    @Area nvarchar(max), @Giro nvarchar(max), @Attesa datetime2(0) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @Adesso datetime2(0) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM giri.Attesi WHERE Area = @Area AND Giro = @Giro)
        THROW 51001, 'Il giro non e'' nell''elenco dei giri attesi: area e nome vanno scritti come in elenco.', 1;
    IF @Attesa < DATEADD(DAY, -1, @Adesso)
        THROW 51002, 'La partenza prevista e'' passata da piu'' di un giorno: non e'' una prossima partenza.', 1;
    BEGIN TRANSACTION;
    UPDATE giri.CorseAttese SET AnnullataIl = @Adesso
    WHERE Area = @Area AND Giro = @Giro AND AnnullataIl IS NULL
      AND Attesa > DATEADD(MINUTE, 5, @Adesso) AND (@Attesa IS NULL OR Attesa <> @Attesa);
    IF @Attesa IS NOT NULL
    BEGIN
        UPDATE giri.CorseAttese SET AnnullataIl = NULL WHERE Area = @Area AND Giro = @Giro AND Attesa = @Attesa;
        IF @@ROWCOUNT = 0
            INSERT INTO giri.CorseAttese (Area, Giro, Attesa)
            SELECT Area, Giro, @Attesa FROM giri.Attesi WHERE Area = @Area AND Giro = @Giro;
    END;
    COMMIT TRANSACTION;
END;
GO

-- 3. Accendere o spegnere un giro. Da spento non si notifica. Si accende solo un giro che si puo'
--    giudicare: con una cadenza, o con almeno una partenza futura gia' scritta dal controllo sul PC.
CREATE OR ALTER PROCEDURE giri.AccendiGiro
    @Area nvarchar(max), @Giro nvarchar(max), @Acceso bit
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Adesso datetime2(0) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM giri.Attesi WHERE Area = @Area AND Giro = @Giro)
        THROW 51001, 'Il giro non e'' nell''elenco dei giri attesi: area e nome vanno scritti come in elenco.', 1;
    IF @Acceso = 1
       AND EXISTS (SELECT 1 FROM giri.Attesi WHERE Area = @Area AND Giro = @Giro AND CadenzaOre IS NULL)
       AND NOT EXISTS (SELECT 1 FROM giri.CorseAttese WHERE Area = @Area AND Giro = @Giro AND AnnullataIl IS NULL AND Attesa > @Adesso)
        THROW 51003, 'Il giro non ha ne'' cadenza ne'' una partenza futura: acceso cosi'' non si potrebbe giudicare.', 1;
    -- Riaccendere un giro gia' acceso non sposta la data: un ritardo in corso non si azzera.
    UPDATE giri.Attesi SET Acceso = @Acceso, AttivoDal = CASE WHEN @Acceso = 1 THEN @Adesso ELSE AttivoDal END
    WHERE Area = @Area AND Giro = @Giro AND Acceso <> @Acceso;
    SELECT Area, Giro, Acceso, AttivoDal FROM giri.Attesi WHERE Area = @Area AND Giro = @Giro;
END;
GO

-- 4. Il battito del controllo dell'app: UNA riga di giri.Esiti, sempre la stessa, riscritta ogni 15
--    minuti. E' l'unico punto in cui le funzioni dell'app scrivono in giri.Esiti, e non possono toccare
--    le righe degli altri giri. Area, nome e cadenza sono quelli di BATTITO in src/archivio-attese.js.
CREATE OR ALTER PROCEDURE giri.ScriviControlloApp
    @Esito nvarchar(max), @Riepilogo nvarchar(max) = NULL, @DaFare nvarchar(max) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @Adesso datetime2(0) = SYSUTCDATETIME();
    DECLARE @Riga nvarchar(255) = N'App|Controllo dei giri dall''app|battito';
    BEGIN TRANSACTION;
    UPDATE giri.Esiti WITH (UPDLOCK, SERIALIZABLE)
    SET Inizio = @Adesso, Fine = @Adesso, Esito = @Esito, Riepilogo = @Riepilogo, DaFare = NULLIF(@DaFare, N''),
        UltimoAggiornamento = @Adesso, CadenzaOre = 0.25
    WHERE Title = @Riga;
    IF @@ROWCOUNT = 0
        INSERT INTO giri.Esiti (Title, Area, Giro, Inizio, Fine, Esito, Riepilogo, DaFare, UltimoAggiornamento, CadenzaOre)
        VALUES (@Riga, N'App', N'Controllo dei giri dall''app', @Adesso, @Adesso, @Esito, @Riepilogo, NULLIF(@DaFare, N''), @Adesso, 0.25);
    COMMIT TRANSACTION;
END;
GO

-- 5. Il controllo dei giri sul PC: scrive il proprio esito e, nella stessa chiamata, legge il battito
--    del controllo dell'app. Come il battito e' UNA riga, sempre la stessa, riscritta a ogni lettura.
--    Area, nome e cadenza sono fissi: chi esegue questa procedura non puo' toccare le righe degli altri.
--    @Esito NULL (o assente) = legge soltanto, non scrive: serve alla prova in simulazione.
--    Restituisce una riga (Inizio in UTC, MinutiFa, Esito, DaFare), o nessuna se il controllo dell'app non
--    e' mai stato acceso. MinutiFa lo calcola il database: non dipende dall'orologio ne' dal fuso del PC.
CREATE OR ALTER PROCEDURE giri.ScriviEsitoControllo
    @Esito nvarchar(max) = NULL, @Riepilogo nvarchar(max) = NULL, @DaFare nvarchar(max) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @Adesso datetime2(0) = SYSUTCDATETIME();
    DECLARE @Riga nvarchar(255) = N'Sistema|Controllo dei giri sul PC 24/7|battito';
    IF @Esito IS NOT NULL
    BEGIN
        BEGIN TRANSACTION;
        UPDATE giri.Esiti WITH (UPDLOCK, SERIALIZABLE)
        SET Inizio = @Adesso, Fine = @Adesso, Esito = @Esito, Riepilogo = LEFT(@Riepilogo, 1000), DaFare = NULLIF(LEFT(@DaFare, 1000), N''),
            UltimoAggiornamento = @Adesso, CadenzaOre = 0.5
        WHERE Title = @Riga;
        IF @@ROWCOUNT = 0
            INSERT INTO giri.Esiti (Title, Area, Giro, Inizio, Fine, Esito, Riepilogo, DaFare, UltimoAggiornamento, CadenzaOre)
            VALUES (@Riga, N'Sistema', N'Controllo dei giri sul PC 24/7', @Adesso, @Adesso, @Esito, LEFT(@Riepilogo, 1000), NULLIF(LEFT(@DaFare, 1000), N''), @Adesso, 0.5);
        COMMIT TRANSACTION;
    END;
    SELECT Inizio, DATEDIFF(SECOND, Inizio, @Adesso) / 60 AS MinutiFa, Esito, DaFare
    FROM giri.Esiti WHERE Title = N'App|Controllo dei giri dall''app|battito';
END;
GO

-- 6. Due ruoli, al minimo.
--    giri_app       : le funzioni dell'app. Leggono elenco e partenze; scrivono SOLO il loro battito.
--    giri_controllo : il controllo dei giri sul PC. Esegue SOLO due procedure: le partenze previste e il
--                     proprio esito. Non legge e non scrive nessuna tabella; giri_scrittura non gli serve.
IF DATABASE_PRINCIPAL_ID('giri_app')       IS NULL CREATE ROLE giri_app;
IF DATABASE_PRINCIPAL_ID('giri_controllo') IS NULL CREATE ROLE giri_controllo;
GO
GRANT SELECT  ON giri.Attesi             TO giri_app;
GRANT SELECT  ON giri.CorseAttese        TO giri_app;
GRANT EXECUTE ON giri.ScriviControlloApp TO giri_app;
GRANT EXECUTE ON giri.ScriviAttesa       TO giri_controllo;
GRANT EXECUTE ON giri.ScriviEsitoControllo TO giri_controllo;
-- Nessun DELETE, nessun INSERT o UPDATE diretto, nessun permesso sullo schema intero, nessun db_owner.
-- giri.AccendiGiro non la puo' lanciare nessuno dei due: un controllo non spegne cio' che controlla.
GO

-- 7. Riscontro (sola lettura): permessi e righe.
--    COLLATE DATABASE_DEFAULT su ogni testo delle UNION con viste di sistema (errore 451).
SELECT N'permesso' COLLATE DATABASE_DEFAULT AS cosa,
       (pr.name COLLATE DATABASE_DEFAULT + N' ' + p.permission_name COLLATE DATABASE_DEFAULT + N' '
        + OBJECT_SCHEMA_NAME(p.major_id) COLLATE DATABASE_DEFAULT + N'.' + OBJECT_NAME(p.major_id) COLLATE DATABASE_DEFAULT) COLLATE DATABASE_DEFAULT AS valore
FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id
WHERE pr.name IN ('giri_app', 'giri_controllo') AND p.class = 1
UNION ALL
SELECT N'giri in elenco' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM giri.Attesi
UNION ALL
SELECT N'giri accesi' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM giri.Attesi WHERE Acceso = 1
UNION ALL
SELECT N'partenze previste' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM giri.CorseAttese;
GO
