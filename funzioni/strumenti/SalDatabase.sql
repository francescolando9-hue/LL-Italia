-- Correzioni del SAL sul database (modulo SAL rifatto, dopo la 0.68.0): tabella, procedura e ruoli minimi.
-- Decisione di Francesco del 17/12/2026: le righe del SAL si correggono nell'app; le correzioni sono una
-- novita' e nascono nel database, non su liste nuove di SharePoint. In esercizio solo dopo la misura
-- della rete privata e la sua decisione: fino ad allora l'impostazione SAL_CORREZIONI resta spenta.
-- Solo ASCII. Si lancia come amministratore Entra del server, sul database dei dati, con lo script
-- dei comandi SQL col token (diviso sulle righe GO, un pezzo alla volta, si ferma al primo errore).
-- Rieseguibile: crea solo cio' che manca; i GRANT ripetuti non cambiano niente.
-- I MEMBRI dei ruoli non stanno qui (il repository e' pubblico): li aggiunge un file a parte,
-- accanto alla copia di questo, nella cartella degli script del database dell'area App.
--
-- Una correzione e' un EVENTO: non si cambia e non si cancella. La riga corretta si ricava
-- applicando gli eventi in ordine (funzioni/src/correzioni-sal.js, applicaCorrezioni); il giro dei
-- SAL legge gli stessi eventi per scrivere il SAL (accordo da prendere con l'area SAL).
-- Le colonne le confronta il collaudo funzioni/collaudi/correzioni-sal.test.js con COLONNE_CORREZIONI:
-- una differenza lo fa fallire. Date e ore in UTC (SYSUTCDATETIME). Nessun DELETE, nessun UPDATE.

-- 1. Schema e tabella
IF SCHEMA_ID('sal') IS NULL EXEC('CREATE SCHEMA sal');
GO
IF OBJECT_ID('sal.Correzioni') IS NULL
CREATE TABLE sal.Correzioni (
    ID              int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Correzioni PRIMARY KEY,
    IdEvento        nvarchar(36)      NOT NULL CONSTRAINT UQ_Correzioni_IdEvento UNIQUE,
    ChiaveConteggio nvarchar(255)     NOT NULL CONSTRAINT CK_Correzioni_Conteggio CHECK (LEN(ChiaveConteggio) > 0),
    ChiaveRiga      nvarchar(255)     NOT NULL CONSTRAINT CK_Correzioni_Riga CHECK (LEN(ChiaveRiga) > 0),
    Tipo            nvarchar(20)      NOT NULL
                                      CONSTRAINT CK_Correzioni_Tipo CHECK (Tipo IN (N'quantita', N'prezzo', N'posizione', N'codifica', N'aggiungi', N'dividi', N'togli', N'ripristina', N'bozza')),
    Valori         nvarchar(4000)    NOT NULL CONSTRAINT CK_Correzioni_Valori CHECK (ISJSON(Valori) = 1),
    Nota            nvarchar(500)     NULL,
    IdPersona       nvarchar(80)      NOT NULL,
    Persona         nvarchar(120)     NOT NULL,
    Dispositivo     nvarchar(200)     NULL,
    Quando          datetime2(3)      NOT NULL CONSTRAINT DF_Correzioni_Quando DEFAULT (SYSUTCDATETIME())
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Correzioni_Conteggio_ID')
    CREATE INDEX IX_Correzioni_Conteggio_ID ON sal.Correzioni (ChiaveConteggio, ID);
GO

-- 1 bis. Tipo `bozza` (19/12/2026, decisione di Francesco "Tutto dal generatore"): e' il SEGNALE con cui
--    l'app dice al generatore del SAL di preparare la bozza di un conteggio senza correzioni
--    (ChiaveRiga = ChiaveConteggio, Valori = '{}'). Non e' una correzione: non si applica alle righe.
--    Su una tabella gia' creata il vincolo si toglie e si rimette con la lista allargata, solo se
--    non contiene ancora `bozza`; riesecuzione: non fa niente.
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Correzioni_Tipo' AND parent_object_id = OBJECT_ID('sal.Correzioni') AND definition NOT LIKE '%bozza%')
BEGIN
    ALTER TABLE sal.Correzioni DROP CONSTRAINT CK_Correzioni_Tipo;
    ALTER TABLE sal.Correzioni ADD CONSTRAINT CK_Correzioni_Tipo
        CHECK (Tipo IN (N'quantita', N'prezzo', N'posizione', N'codifica', N'aggiungi', N'dividi', N'togli', N'ripristina', N'bozza'));
END;
GO

-- 2. La procedura: l'UNICO modo in cui l'app scrive. Lo stesso IdEvento rilanciato non fa una
--    seconda riga e restituisce la prima (un doppio tocco non raddoppia).
--    I testi entrano come nvarchar(max): un parametro piu' corto della colonna TRONCHEREBBE senza
--    dirlo; cosi' un testo troppo lungo arriva alla colonna e l'INSERT si ferma con l'errore 2628.
CREATE OR ALTER PROCEDURE sal.ScriviCorrezione
    @IdEvento nvarchar(max), @ChiaveConteggio nvarchar(max), @ChiaveRiga nvarchar(max), @Tipo nvarchar(max),
    @Valori nvarchar(max), @Nota nvarchar(max) = NULL, @IdPersona nvarchar(max), @Persona nvarchar(max),
    @Dispositivo nvarchar(max) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM sal.Correzioni WHERE IdEvento = @IdEvento)
        INSERT INTO sal.Correzioni (IdEvento, ChiaveConteggio, ChiaveRiga, Tipo, Valori, Nota, IdPersona, Persona, Dispositivo)
        VALUES (@IdEvento, @ChiaveConteggio, @ChiaveRiga, @Tipo, @Valori, @Nota, @IdPersona, @Persona, @Dispositivo);
    SELECT IdEvento, ChiaveConteggio, ChiaveRiga, Tipo, Valori, Nota, IdPersona, Persona, Quando
    FROM sal.Correzioni WHERE IdEvento = @IdEvento;
END;
GO

-- 3. Due ruoli, al minimo.
--    sal_app  : le funzioni dell'app. Leggono; scrivono SOLO con la procedura.
--    sal_giro : il giro dei SAL (app Entra «ControlloSAL scrittura»). Legge e basta.
IF DATABASE_PRINCIPAL_ID('sal_app')  IS NULL CREATE ROLE sal_app;
IF DATABASE_PRINCIPAL_ID('sal_giro') IS NULL CREATE ROLE sal_giro;
GO
GRANT SELECT ON sal.Correzioni TO sal_app;
GRANT EXECUTE ON sal.ScriviCorrezione TO sal_app;
GRANT SELECT ON sal.Correzioni TO sal_giro;
-- Nessun DELETE, nessun UPDATE, nessun INSERT diretto, nessun permesso sullo schema intero, nessun db_owner.
GO

-- 4. Riscontro (sola lettura): colonne, permessi, righe.
--    COLLATE DATABASE_DEFAULT su ogni testo delle UNION con viste di sistema (errore 451).
SELECT N'colonne' COLLATE DATABASE_DEFAULT AS cosa, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT AS valore
FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'sal' AND TABLE_NAME = 'Correzioni'
UNION ALL
SELECT N'permesso' COLLATE DATABASE_DEFAULT,
       (pr.name COLLATE DATABASE_DEFAULT + N' ' + p.permission_name COLLATE DATABASE_DEFAULT + N' '
        + OBJECT_SCHEMA_NAME(p.major_id) COLLATE DATABASE_DEFAULT + N'.' + OBJECT_NAME(p.major_id) COLLATE DATABASE_DEFAULT) COLLATE DATABASE_DEFAULT
FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id
WHERE pr.name IN ('sal_app', 'sal_giro')
UNION ALL
SELECT N'vincolo tipo' COLLATE DATABASE_DEFAULT, CAST(definition AS nvarchar(max)) COLLATE DATABASE_DEFAULT
FROM sys.check_constraints WHERE name = 'CK_Correzioni_Tipo' AND parent_object_id = OBJECT_ID('sal.Correzioni')
UNION ALL
SELECT N'righe' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM sal.Correzioni;
