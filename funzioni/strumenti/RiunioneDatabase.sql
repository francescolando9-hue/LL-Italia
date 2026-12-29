-- RiunioneDatabase.sql - le foto segnate "Per la riunione": tabelle, procedure, ruolo minimo.
-- Versione 202612291000. Solo ASCII. Si lancia come amministratore del database, con lo script dei
-- comandi SQL col token (diviso sulle righe GO, un pezzo alla volta, si ferma al primo errore).
-- Rieseguibile: crea solo cio' che manca; procedure e trigger con CREATE OR ALTER; i GRANT ripetuti
-- non cambiano niente; nessuna riga viene toccata.
-- I MEMBRI del ruolo non stanno qui (il repository e' pubblico): li aggiunge un file a parte.
--
-- Qui c'e' il SEGNO, non la foto: la foto e' una sola e sta dove sta oggi. La chiave e' l'identificativo
-- dell'invio (l'IdClient della raccolta FotoCantiere). Il segno passa dalle funzioni e la foto dal flusso:
-- puo' arrivare prima il segno, quindi qui non si controlla che la foto ci sia. Lo dice chi legge
-- (funzioni/src/riunione.js), guardando la raccolta.
--
-- Date e ore: istanti in UTC. SegnataIl e' l'ora del tocco sul telefono, VistaIl e ToltaIl quelle del server.
-- Si scrive SOLO con le procedure. Nessun DELETE a nessun ruolo. Errori 61xxx.
-- Collaudo: funzioni/strumenti/CollaudoRiunioneDatabase.mjs, su un'istanza LocalDB.

-- 0. Serve l'elenco delle commesse del gruppo.
IF OBJECT_ID('gruppo.Commesse') IS NULL THROW 61000, 'Manca gruppo.Commesse: non e'' il database giusto, o va lanciato prima il file delle commesse.', 1;
GO

-- 1. Schema e tabelle
IF SCHEMA_ID('riunione') IS NULL EXEC('CREATE SCHEMA riunione');
GO
-- Una riga per foto. Da vedere = ne' vista ne' tolta. Una vista non si toglie e una tolta non si vede.
IF OBJECT_ID('riunione.Foto') IS NULL
CREATE TABLE riunione.Foto (
    ID         int IDENTITY(1,1) NOT NULL CONSTRAINT PK_RiunioneFoto PRIMARY KEY,
    IdFoto     nvarchar(64)  NOT NULL CONSTRAINT UQ_RiunioneFoto_IdFoto UNIQUE,
    Commessa   nvarchar(20)  NOT NULL CONSTRAINT FK_RiunioneFoto_Commessa REFERENCES gruppo.Commesse (Codice),
    Riga       nvarchar(200) NULL,
    SegnataDa  nvarchar(255) NOT NULL,
    SegnataIl  datetime2(0)  NOT NULL,
    VistaDa    nvarchar(255) NULL,
    VistaIl    datetime2(0)  NULL,
    ToltaDa    nvarchar(255) NULL,
    ToltaIl    datetime2(0)  NULL,
    Created    datetime2(3)  NOT NULL CONSTRAINT DF_RiunioneFoto_Created DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT CK_RiunioneFoto_Vista CHECK ((VistaDa IS NULL AND VistaIl IS NULL) OR (VistaDa IS NOT NULL AND VistaIl IS NOT NULL)),
    CONSTRAINT CK_RiunioneFoto_Tolta CHECK ((ToltaDa IS NULL AND ToltaIl IS NULL) OR (ToltaDa IS NOT NULL AND ToltaIl IS NOT NULL)),
    CONSTRAINT CK_RiunioneFoto_Una CHECK (VistaIl IS NULL OR ToltaIl IS NULL)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_RiunioneFoto_VistaIl' AND object_id = OBJECT_ID('riunione.Foto'))
    CREATE INDEX IX_RiunioneFoto_VistaIl ON riunione.Foto (VistaIl, SegnataIl) INCLUDE (Commessa, ToltaIl);
GO
-- La storia: una riga per ogni segno, tolta, vista e rimessa. IdRichiesta e' il codice del tocco: lo stesso codice
-- sulla stessa foto e' un invio ritentato, e non fa niente. La stessa richiesta puo' segnare piu' foto.
IF OBJECT_ID('riunione.Cambi') IS NULL
CREATE TABLE riunione.Cambi (
    ID          int IDENTITY(1,1) NOT NULL CONSTRAINT PK_RiunioneCambi PRIMARY KEY,
    RigaFoto    int           NOT NULL CONSTRAINT FK_RiunioneCambi_Foto REFERENCES riunione.Foto (ID),
    IdRichiesta nvarchar(64)  NOT NULL,
    Cambio      nvarchar(20)  NOT NULL CONSTRAINT CK_RiunioneCambi_Cambio CHECK (Cambio IN (N'segnata', N'tolta', N'vista', N'rimessa')),
    Chi         nvarchar(255) NOT NULL,
    Quando      datetime2(0)  NOT NULL,
    Riga        nvarchar(200) NULL,
    Created     datetime2(3)  NOT NULL CONSTRAINT DF_RiunioneCambi_Created DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT UQ_RiunioneCambi_Richiesta UNIQUE (RigaFoto, IdRichiesta)
);
GO
CREATE OR ALTER TRIGGER riunione.CambiNonSiModifica ON riunione.Cambi INSTEAD OF UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    THROW 61030, 'La storia delle foto per la riunione non si modifica e non si cancella.', 1;
END;
GO

-- 2. Le scritture. Ognuna risponde con una riga: l'esito e com'e' la foto dopo. I testi entrano come
-- nvarchar(max): un parametro piu' corto della colonna TRONCHEREBBE senza dirlo.
-- Segna. Esito: ok, gia_presente (lo stesso invio, ritentato), gia_segnata, gia_vista, cantiere_sconosciuto,
-- cantiere_diverso. Il primo che segna resta scritto; una riga nuova sostituisce quella di prima, che resta
-- nella storia. Una foto tolta si puo' segnare di nuovo: vale chi la rimette.
CREATE OR ALTER PROCEDURE riunione.Segna
    @IdFoto nvarchar(64), @Commessa nvarchar(max), @Riga nvarchar(max) = NULL, @Chi nvarchar(max), @Quando datetime2(0), @IdRichiesta nvarchar(64)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @ID int, @Vista datetime2(0), @Tolta datetime2(0), @DiPrima nvarchar(20), @Codice nvarchar(20), @Esito nvarchar(40) = N'ok',
            @Blocco nvarchar(255) = N'riunione:' + @IdFoto, @Preso int;
    SET @Riga = NULLIF(LTRIM(RTRIM(@Riga)), N'');
    BEGIN TRY
        BEGIN TRANSACTION;
        -- Una scrittura alla volta per foto: le altre aspettano, fino a 10 secondi.
        EXEC @Preso = sp_getapplock @Resource = @Blocco, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
        IF @Preso < 0 THROW 61003, 'Foto occupata da un altro invio: si riprova.', 1;

        SELECT @ID = ID, @DiPrima = Commessa, @Vista = VistaIl, @Tolta = ToltaIl FROM riunione.Foto WITH (UPDLOCK) WHERE IdFoto = @IdFoto;
        SELECT @Codice = Codice FROM gruppo.Commesse WHERE Codice = @Commessa AND AltroNomeDi IS NULL;

        IF EXISTS (SELECT 1 FROM riunione.Cambi WHERE RigaFoto = @ID AND IdRichiesta = @IdRichiesta) SET @Esito = N'gia_presente';
        ELSE IF @Codice IS NULL SET @Esito = N'cantiere_sconosciuto';
        ELSE IF @DiPrima <> @Codice SET @Esito = N'cantiere_diverso';
        ELSE IF @Vista IS NOT NULL SET @Esito = N'gia_vista';
        ELSE IF @ID IS NOT NULL AND @Tolta IS NULL SET @Esito = N'gia_segnata';

        IF @Esito IN (N'ok', N'gia_segnata')
        BEGIN
            IF @ID IS NULL
            BEGIN
                INSERT INTO riunione.Foto (IdFoto, Commessa, Riga, SegnataDa, SegnataIl) VALUES (@IdFoto, @Codice, @Riga, @Chi, @Quando);
                SET @ID = SCOPE_IDENTITY();
            END
            ELSE IF @Tolta IS NOT NULL
                UPDATE riunione.Foto SET Riga = @Riga, SegnataDa = @Chi, SegnataIl = @Quando, ToltaDa = NULL, ToltaIl = NULL WHERE ID = @ID;
            ELSE IF @Riga IS NOT NULL
                UPDATE riunione.Foto SET Riga = @Riga WHERE ID = @ID;
            INSERT INTO riunione.Cambi (RigaFoto, IdRichiesta, Cambio, Chi, Quando, Riga) VALUES (@ID, @IdRichiesta, N'segnata', @Chi, @Quando, @Riga);
        END;
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
    SELECT e.Esito, f.VistaIl, f.VistaDa FROM (SELECT @Esito AS Esito) e LEFT JOIN riunione.Foto f ON f.ID = @ID;
END;
GO
-- Toglie un segno messo per errore, o quello di una foto che non arrivera'. La riga resta, col nome di chi
-- l'ha tolta. Esito: ok, gia_presente, gia_tolta, gia_vista, foto_non_segnata.
CREATE OR ALTER PROCEDURE riunione.Togli @IdFoto nvarchar(64), @Chi nvarchar(max), @IdRichiesta nvarchar(64)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @ID int, @Vista datetime2(0), @Tolta datetime2(0), @Ora datetime2(0) = SYSUTCDATETIME(), @Esito nvarchar(40) = N'ok',
            @Blocco nvarchar(255) = N'riunione:' + @IdFoto, @Preso int;
    BEGIN TRY
        BEGIN TRANSACTION;
        EXEC @Preso = sp_getapplock @Resource = @Blocco, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
        IF @Preso < 0 THROW 61003, 'Foto occupata da un altro invio: si riprova.', 1;

        SELECT @ID = ID, @Vista = VistaIl, @Tolta = ToltaIl FROM riunione.Foto WITH (UPDLOCK) WHERE IdFoto = @IdFoto;
        IF EXISTS (SELECT 1 FROM riunione.Cambi WHERE RigaFoto = @ID AND IdRichiesta = @IdRichiesta) SET @Esito = N'gia_presente';
        ELSE IF @ID IS NULL SET @Esito = N'foto_non_segnata';
        ELSE IF @Vista IS NOT NULL SET @Esito = N'gia_vista';
        ELSE IF @Tolta IS NOT NULL SET @Esito = N'gia_tolta';

        IF @Esito = N'ok'
        BEGIN
            UPDATE riunione.Foto SET ToltaDa = @Chi, ToltaIl = @Ora WHERE ID = @ID;
            INSERT INTO riunione.Cambi (RigaFoto, IdRichiesta, Cambio, Chi, Quando) VALUES (@ID, @IdRichiesta, N'tolta', @Chi, @Ora);
        END;
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
    SELECT e.Esito, f.VistaIl, f.VistaDa FROM (SELECT @Esito AS Esito) e LEFT JOIN riunione.Foto f ON f.ID = @ID;
END;
GO
-- "Vista": esce dall'elenco e resta nello storico. L'ora e' quella del server. Ripetuta non cambia ne' il
-- giorno ne' chi. Esito: ok, gia_vista, foto_non_segnata (anche se il segno e' stato tolto).
CREATE OR ALTER PROCEDURE riunione.Vista @IdFoto nvarchar(64), @Chi nvarchar(max)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @ID int, @Vista datetime2(0), @Tolta datetime2(0), @Ora datetime2(0) = SYSUTCDATETIME(), @Esito nvarchar(40) = N'ok',
            @Blocco nvarchar(255) = N'riunione:' + @IdFoto, @Preso int;
    BEGIN TRY
        BEGIN TRANSACTION;
        EXEC @Preso = sp_getapplock @Resource = @Blocco, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
        IF @Preso < 0 THROW 61003, 'Foto occupata da un altro invio: si riprova.', 1;

        SELECT @ID = ID, @Vista = VistaIl, @Tolta = ToltaIl FROM riunione.Foto WITH (UPDLOCK) WHERE IdFoto = @IdFoto;
        IF @ID IS NULL OR @Tolta IS NOT NULL SET @Esito = N'foto_non_segnata';
        ELSE IF @Vista IS NOT NULL SET @Esito = N'gia_vista';

        IF @Esito = N'ok'
        BEGIN
            UPDATE riunione.Foto SET VistaDa = @Chi, VistaIl = @Ora WHERE ID = @ID;
            INSERT INTO riunione.Cambi (RigaFoto, IdRichiesta, Cambio, Chi, Quando) VALUES (@ID, CONVERT(nvarchar(64), NEWID()), N'vista', @Chi, @Ora);
        END;
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
    SELECT e.Esito, f.VistaIl, f.VistaDa FROM (SELECT @Esito AS Esito) e LEFT JOIN riunione.Foto f ON f.ID = @ID;
END;
GO

-- Rimette fra le foto da vedere una "Vista" toccata per errore. Il giorno e il nome di quella vista restano
-- nella storia. Esito: ok, gia_presente, gia_da_vedere, foto_non_segnata (anche se il segno e' stato tolto).
CREATE OR ALTER PROCEDURE riunione.Rimetti @IdFoto nvarchar(64), @Chi nvarchar(max), @IdRichiesta nvarchar(64)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @ID int, @Vista datetime2(0), @Tolta datetime2(0), @Ora datetime2(0) = SYSUTCDATETIME(), @Esito nvarchar(40) = N'ok',
            @Blocco nvarchar(255) = N'riunione:' + @IdFoto, @Preso int;
    BEGIN TRY
        BEGIN TRANSACTION;
        EXEC @Preso = sp_getapplock @Resource = @Blocco, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
        IF @Preso < 0 THROW 61003, 'Foto occupata da un altro invio: si riprova.', 1;

        SELECT @ID = ID, @Vista = VistaIl, @Tolta = ToltaIl FROM riunione.Foto WITH (UPDLOCK) WHERE IdFoto = @IdFoto;
        IF EXISTS (SELECT 1 FROM riunione.Cambi WHERE RigaFoto = @ID AND IdRichiesta = @IdRichiesta) SET @Esito = N'gia_presente';
        ELSE IF @ID IS NULL OR @Tolta IS NOT NULL SET @Esito = N'foto_non_segnata';
        ELSE IF @Vista IS NULL SET @Esito = N'gia_da_vedere';

        IF @Esito = N'ok'
        BEGIN
            UPDATE riunione.Foto SET VistaDa = NULL, VistaIl = NULL WHERE ID = @ID;
            INSERT INTO riunione.Cambi (RigaFoto, IdRichiesta, Cambio, Chi, Quando) VALUES (@ID, @IdRichiesta, N'rimessa', @Chi, @Ora);
        END;
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
    SELECT e.Esito, f.VistaIl, f.VistaDa FROM (SELECT @Esito AS Esito) e LEFT JOIN riunione.Foto f ON f.ID = @ID;
END;
GO

-- 3. Le letture
-- Da vedere, le nuove per prime; di un cantiere solo se @Commessa c'e'. Chi chiede @Quante righe ne chiede
-- una piu' di quelle che mostra, cosi' sa se ce ne sono altre.
CREATE OR ALTER PROCEDURE riunione.DaVedere @Commessa nvarchar(max) = NULL, @Quante int
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP (@Quante) IdFoto, Commessa, Riga, SegnataDa, SegnataIl, VistaDa, VistaIl
    FROM riunione.Foto WHERE VistaIl IS NULL AND ToltaIl IS NULL AND (@Commessa IS NULL OR Commessa = @Commessa)
    ORDER BY SegnataIl DESC, ID DESC;
END;
GO
-- Le viste da @Dal compreso a @Al escluso, istanti in UTC: il giorno italiano lo calcola chi chiede.
CREATE OR ALTER PROCEDURE riunione.Storico @Dal datetime2(0), @Al datetime2(0), @Commessa nvarchar(max) = NULL, @Quante int
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP (@Quante) IdFoto, Commessa, Riga, SegnataDa, SegnataIl, VistaDa, VistaIl
    FROM riunione.Foto WHERE VistaIl >= @Dal AND VistaIl < @Al AND (@Commessa IS NULL OR Commessa = @Commessa)
    ORDER BY VistaIl DESC, SegnataIl DESC, ID DESC;
END;
GO
-- Una foto segnata, vista o da vedere: chi la chiede puo' leggerla. Una tolta non c'e'.
CREATE OR ALTER PROCEDURE riunione.Cerca @IdFoto nvarchar(64)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT IdFoto, Commessa, Riga, SegnataDa, SegnataIl, VistaDa, VistaIl FROM riunione.Foto WHERE IdFoto = @IdFoto AND ToltaIl IS NULL;
END;
GO

-- 4. Un ruolo, al minimo: solo le procedure. Nessun permesso sulle tabelle, nessun DELETE.
IF DATABASE_PRINCIPAL_ID('riunione_app') IS NULL CREATE ROLE riunione_app;
GO
GRANT EXECUTE ON riunione.Segna TO riunione_app;
GRANT EXECUTE ON riunione.Togli TO riunione_app;
GRANT EXECUTE ON riunione.Vista TO riunione_app;
GRANT EXECUTE ON riunione.Rimetti TO riunione_app;
GRANT EXECUTE ON riunione.DaVedere TO riunione_app;
GRANT EXECUTE ON riunione.Storico TO riunione_app;
GRANT EXECUTE ON riunione.Cerca TO riunione_app;
GO

-- 5. Riscontro (sola lettura). Atteso: tabelle 2, procedure 7, trigger 1, permessi 7, permessi oltre EXECUTE 0;
--    righe 0 0 al primo lancio.
SELECT N'tabelle' COLLATE DATABASE_DEFAULT AS cosa, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT AS valore
FROM sys.tables WHERE schema_id = SCHEMA_ID('riunione')
UNION ALL SELECT N'procedure', CAST(COUNT(*) AS nvarchar(20)) FROM sys.procedures WHERE schema_id = SCHEMA_ID('riunione')
UNION ALL SELECT N'trigger', CAST(COUNT(*) AS nvarchar(20)) FROM sys.triggers WHERE parent_id = OBJECT_ID('riunione.Cambi')
UNION ALL SELECT N'permessi', CAST(COUNT(*) AS nvarchar(20)) FROM sys.database_permissions p JOIN sys.database_principals r ON r.principal_id = p.grantee_principal_id
    WHERE r.name = 'riunione_app'
UNION ALL SELECT N'permessi oltre EXECUTE', CAST(COUNT(*) AS nvarchar(20)) FROM sys.database_permissions p JOIN sys.database_principals r ON r.principal_id = p.grantee_principal_id
    WHERE r.name = 'riunione_app' AND p.permission_name <> 'EXECUTE'
UNION ALL SELECT N'righe Foto', CAST(COUNT(*) AS nvarchar(20)) FROM riunione.Foto
UNION ALL SELECT N'righe Cambi', CAST(COUNT(*) AS nvarchar(20)) FROM riunione.Cambi;
