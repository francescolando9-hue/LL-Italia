-- Decisioni sul database (app 0.68.0, passo P2 del piano dei dati): tabella, procedure e ruoli minimi.
-- Solo ASCII. Si lancia come amministratore Entra del server, sul database dei dati, con lo script
-- dei comandi SQL col token (diviso sulle righe GO, un pezzo alla volta, si ferma al primo errore).
-- Rieseguibile: crea solo cio' che manca; i GRANT ripetuti non cambiano niente.
-- I MEMBRI dei ruoli non stanno qui (il repository e' pubblico): li aggiunge un file a parte,
-- accanto alla copia di questo, nella cartella degli script del database dell'area App.
--
-- Le colonne hanno gli STESSI NOMI della lista "Decisioni" (funzioni/src/liste-decisioni.js,
-- COLONNE, piu' ID, Created, Modified): il collaudo funzioni/collaudi/decisioni-database.test.js
-- le confronta con questo file, e una differenza lo fa fallire. In piu' due colonne tecniche:
--   Chiave   la scrive chi crea la decisione: la stessa chiave rilanciata non fa due righe;
--   IdLista  l'ID d'origine nella lista, per le righe copiate (vuoto per quelle nate qui).
-- Date e ore in UTC (SYSUTCDATETIME). Nessun DELETE a nessun ruolo.

-- 1. Schema e tabella
IF SCHEMA_ID('decisioni') IS NULL EXEC('CREATE SCHEMA decisioni');
GO
IF OBJECT_ID('decisioni.Decisioni') IS NULL
CREATE TABLE decisioni.Decisioni (
    ID            int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Decisioni PRIMARY KEY,
    Chiave        uniqueidentifier  NOT NULL CONSTRAINT UQ_Decisioni_Chiave UNIQUE,
    IdLista       int               NULL,
    Title         nvarchar(255)     NOT NULL CONSTRAINT CK_Decisioni_Title CHECK (LEN(Title) > 0),
    Argomento     nvarchar(255)     NULL,
    Contesto      nvarchar(4000)    NULL,
    Opzioni       nvarchar(4000)    NOT NULL,
    Consigliata   tinyint           NULL CONSTRAINT CK_Decisioni_Consigliata CHECK (Consigliata BETWEEN 1 AND 4),
    Perche        nvarchar(4000)    NULL,
    Area          nvarchar(255)     NOT NULL,
    ChiDecide     nvarchar(255)     NOT NULL,
    Scadenza      date              NULL,
    Sblocca       nvarchar(4000)    NULL,
    Riservata     bit               NOT NULL CONSTRAINT DF_Decisioni_Riservata DEFAULT (0),
    Stato         nvarchar(20)      NOT NULL CONSTRAINT DF_Decisioni_Stato DEFAULT (N'Aperta')
                                    CONSTRAINT CK_Decisioni_Stato CHECK (Stato IN (N'Aperta', N'Risposta', N'Ritirata')),
    Risposta      nvarchar(300)     NULL,   -- il testo dell'opzione scelta: fino a 300 caratteri (decisioni.js)
    Scelta        tinyint           NULL CONSTRAINT CK_Decisioni_Scelta CHECK (Scelta BETWEEN 0 AND 4),
    Nota          nvarchar(1000)    NULL,
    RispostoDa    nvarchar(255)     NULL,
    RispostoDaId  nvarchar(80)      NULL,
    RispostoIl    datetime2(3)      NULL,
    ScrittaDa     nvarchar(255)     NULL,
    IdEvento      nvarchar(36)      NULL,
    Created       datetime2(3)      NOT NULL CONSTRAINT DF_Decisioni_Created DEFAULT (SYSUTCDATETIME()),
    Modified      datetime2(3)      NOT NULL CONSTRAINT DF_Decisioni_Modified DEFAULT (SYSUTCDATETIME()),
    -- Coerenza della risposta: una riga a meta' non entra.
    CONSTRAINT CK_Decisioni_Risposta CHECK (
        (Stato = N'Aperta' AND Risposta IS NULL AND Scelta IS NULL AND Nota IS NULL AND RispostoDa IS NULL
            AND RispostoDaId IS NULL AND RispostoIl IS NULL AND IdEvento IS NULL)
        OR (Stato = N'Risposta' AND Risposta IS NOT NULL AND Scelta IS NOT NULL AND RispostoDaId IS NOT NULL
            AND RispostoIl IS NOT NULL AND IdEvento IS NOT NULL)
        OR (Stato = N'Ritirata')
    )
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Decisioni_Stato_ID')
    CREATE INDEX IX_Decisioni_Stato_ID ON decisioni.Decisioni (Stato, ID DESC);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Decisioni_Area_Stato')
    CREATE INDEX IX_Decisioni_Area_Stato ON decisioni.Decisioni (Area, Stato);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Decisioni_IdEvento')
    CREATE UNIQUE INDEX UX_Decisioni_IdEvento ON decisioni.Decisioni (IdEvento) WHERE IdEvento IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Decisioni_IdLista')
    CREATE UNIQUE INDEX UX_Decisioni_IdLista ON decisioni.Decisioni (IdLista) WHERE IdLista IS NOT NULL;
GO

-- 2. Le due procedure delle aree: sono l'UNICO modo in cui un'area scrive.
--    Scrive una decisione APERTA, con la risposta vuota; la stessa Chiave rilanciata non fa
--    una seconda riga e restituisce l'ID della prima. I controlli di forma (da 2 a 4 opzioni,
--    niente codici nella domanda) restano in strumenti/decisioni/Decisioni.psm1.
--    I testi entrano come nvarchar(max): un parametro piu' corto della colonna TRONCHEREBBE senza
--    dirlo; cosi' un testo troppo lungo arriva alla colonna e l'INSERT si ferma con l'errore 2628.
--    Le lunghezze delle colonne le controlla prima anche Decisioni.psm1 ($script:LunghezzeMassime).
CREATE OR ALTER PROCEDURE decisioni.ScriviDecisione
    @Chiave uniqueidentifier, @Title nvarchar(max), @Argomento nvarchar(max) = NULL, @Contesto nvarchar(max) = NULL,
    @Opzioni nvarchar(max), @Consigliata tinyint = NULL, @Perche nvarchar(max) = NULL, @Area nvarchar(max),
    @ChiDecide nvarchar(max), @Scadenza date = NULL, @Sblocca nvarchar(max) = NULL, @Riservata bit = 0,
    @ScrittaDa nvarchar(max) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM decisioni.Decisioni WHERE Chiave = @Chiave)
        INSERT INTO decisioni.Decisioni (Chiave, Title, Argomento, Contesto, Opzioni, Consigliata, Perche, Area, ChiDecide,
                                         Scadenza, Sblocca, Riservata, Stato, ScrittaDa)
        VALUES (@Chiave, @Title, @Argomento, @Contesto, @Opzioni, @Consigliata, @Perche, @Area, @ChiDecide,
                @Scadenza, @Sblocca, @Riservata, N'Aperta', @ScrittaDa);
    SELECT ID, Stato FROM decisioni.Decisioni WHERE Chiave = @Chiave;
END;
GO
--    Ritira una decisione ancora aperta dell'area indicata; non tocca una decisione gia' risposta.
--    L'area la dichiara chi chiama: le aree hanno UNA identita' sola, quindi il database non
--    distingue un'area dall'altra. Che ogni area ritiri solo le sue e' una regola delle aree.
CREATE OR ALTER PROCEDURE decisioni.RitiraDecisione
    @ID int, @Area nvarchar(max)
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE decisioni.Decisioni SET Stato = N'Ritirata', Modified = SYSUTCDATETIME()
    WHERE ID = @ID AND Area = @Area AND Stato = N'Aperta';
    SELECT @@ROWCOUNT AS Ritirate;
END;
GO

-- 3. Due ruoli, al minimo.
--    decisioni_app  : le funzioni dell'app. Leggono; scrivono SOLO le colonne della risposta.
--    decisioni_aree : chi scrive le decisioni. Legge le risposte; scrive solo con le due procedure.
IF DATABASE_PRINCIPAL_ID('decisioni_app')  IS NULL CREATE ROLE decisioni_app;
IF DATABASE_PRINCIPAL_ID('decisioni_aree') IS NULL CREATE ROLE decisioni_aree;
GO
GRANT SELECT ON decisioni.Decisioni TO decisioni_app;
GRANT UPDATE (Stato, Risposta, Scelta, Nota, RispostoDa, RispostoDaId, RispostoIl, IdEvento, Modified) ON decisioni.Decisioni TO decisioni_app;
GRANT SELECT ON decisioni.Decisioni TO decisioni_aree;
GRANT EXECUTE ON decisioni.ScriviDecisione TO decisioni_aree;
GRANT EXECUTE ON decisioni.RitiraDecisione TO decisioni_aree;
-- Nessun DELETE, nessun INSERT diretto, nessun permesso sullo schema intero, nessun db_owner.
GO

-- 4. Riscontro (sola lettura): colonne, ruoli, permessi, righe.
--    COLLATE DATABASE_DEFAULT su ogni testo delle UNION con viste di sistema (errore 451).
SELECT N'colonne' COLLATE DATABASE_DEFAULT AS cosa, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT AS valore
FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'decisioni' AND TABLE_NAME = 'Decisioni'
UNION ALL
SELECT N'permesso' COLLATE DATABASE_DEFAULT,
       (pr.name COLLATE DATABASE_DEFAULT + N' ' + p.permission_name COLLATE DATABASE_DEFAULT + N' '
        + OBJECT_SCHEMA_NAME(p.major_id) COLLATE DATABASE_DEFAULT + N'.' + OBJECT_NAME(p.major_id) COLLATE DATABASE_DEFAULT
        + ISNULL(N'(' + COL_NAME(p.major_id, p.minor_id) COLLATE DATABASE_DEFAULT + N')', N'')) COLLATE DATABASE_DEFAULT
FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id
WHERE pr.name IN ('decisioni_app', 'decisioni_aree')
UNION ALL
SELECT N'righe' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM decisioni.Decisioni;
