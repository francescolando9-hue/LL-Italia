-- Giro di codifica e autorizzazione delle fatture dall'app (app 0.71.0): schema "fatture", tabelle del giro,
-- vista "Da pagare" e ruoli minimi. Solo ASCII. BOZZA DELL'APP: il disegno delle tabelle e' dell'area Fatture
-- (passaggio Fatture\02Passaggi\FatturePassaggioGiroCodificheDallAppDaApp202612172209Claude.md); finche' non lo
-- approvano, questo file serve ai collaudi e alla prova su ProvaDati, non al database vero.
-- Si lancia come amministratore Entra del server, col file dei comandi SQL col token (diviso sulle righe GO, un
-- pezzo alla volta, si ferma al primo errore). Rieseguibile: crea solo cio' che manca; i GRANT ripetuti non
-- cambiano niente. I MEMBRI dei ruoli non stanno qui (repository pubblico).
--
-- Chi scrive cosa:
--   il giro delle Fatture (PC 24/7, ruolo fatture_giro): GiriCodifica, CodaGiro, RigheGiro; in DecisioniApp e
--     RichiesteGiro solo le colonne del recepimento e dello stato;
--   l'app (identita' delle funzioni, ruolo fatture_app): inserisce in DecisioniApp e RichiesteGiro, legge il resto.
-- Nessun DELETE a nessun ruolo. Date e ore in UTC. L'originale delle decisioni restano i CSV su L:
-- (Decisioni\Codifica2026.csv, ControlloFinale2026.csv): una riga di DecisioniApp e' una decisione presa nell'app
-- che il giro delle Fatture registra nei CSV (Recepimento = Registrata) o rifiuta col motivo.
-- Le colonne le confronta il collaudo funzioni/collaudi/giro-fatture-database.test.js con src/archivio-giro-fatture.js.

-- 1. Schema
IF SCHEMA_ID('fatture') IS NULL EXEC('CREATE SCHEMA fatture');
GO

-- 2. Il giro: uno per seduta (settimanale o straordinario). Aperto = ChiusoIl vuoto.
IF OBJECT_ID('fatture.GiriCodifica') IS NULL
CREATE TABLE fatture.GiriCodifica (
    IdGiro        int IDENTITY(1,1) NOT NULL CONSTRAINT PK_GiriCodifica PRIMARY KEY,
    Tipo          nvarchar(20)      NOT NULL CONSTRAINT CK_GiriCodifica_Tipo CHECK (Tipo IN (N'Settimanale', N'Straordinario')),
    ApertoIl      datetime2(3)      NOT NULL CONSTRAINT DF_GiriCodifica_ApertoIl DEFAULT (SYSUTCDATETIME()),
    AggiornatoIl  datetime2(3)      NOT NULL CONSTRAINT DF_GiriCodifica_AggiornatoIl DEFAULT (SYSUTCDATETIME()),
    ChiusoIl      datetime2(3)      NULL,
    EsitoChiusura nvarchar(400)     NULL
);
GO

-- 3. Le fatture del giro, una riga per fattura. ArrivoIl = data di creazione del file in Scaricati (UTC, al minuto);
--    a parita' si ordina per NomeFile. Blocco = l'ordine delle proposte del runbook delle Fatture.
IF OBJECT_ID('fatture.CodaGiro') IS NULL
CREATE TABLE fatture.CodaGiro (
    IdGiro           int             NOT NULL CONSTRAINT FK_CodaGiro_Giro REFERENCES fatture.GiriCodifica (IdGiro),
    Chiave           nvarchar(120)   NOT NULL,
    Societa          nvarchar(40)    NOT NULL,
    Fornitore        nvarchar(200)   NOT NULL,
    PartitaIva       nvarchar(30)    NOT NULL,
    Numero           nvarchar(40)    NOT NULL,
    DataFattura      date            NOT NULL,
    Imponibile       decimal(14,2)   NOT NULL,
    Totale           decimal(14,2)   NOT NULL,
    Scadenza         date            NULL,
    ArrivoIl         datetime2(0)    NOT NULL,
    FonteArrivo      nvarchar(20)    NOT NULL CONSTRAINT CK_CodaGiro_FonteArrivo CHECK (FonteArrivo IN (N'CreazioneFile', N'Osservata')),
    NomeFile         nvarchar(120)   NOT NULL,
    Famiglia         nvarchar(2)     NULL,
    Blocco           nvarchar(30)    NOT NULL CONSTRAINT CK_CodaGiro_Blocco CHECK (Blocco IN (N'AAutomatica', N'APreautorizzata',
                                     N'ProposteUnivoche', N'SenzaProposta', N'Eccezioni', N'SenzaFamiglia', N'PreautorizzateBCD')),
    MotivoBlocco     nvarchar(400)   NULL,
    Protocollo       nvarchar(40)    NULL,
    StatoPagamento   nvarchar(40)    NULL,
    RegistrataMatrix bit             NOT NULL CONSTRAINT DF_CodaGiro_RegistrataMatrix DEFAULT (0),
    MatrixLettoIl    datetime2(0)    NULL,
    CopiaLeggibile   nvarchar(400)   NULL,
    DaGuardare       nvarchar(400)   NULL,
    AggiornataIl     datetime2(3)    NOT NULL CONSTRAINT DF_CodaGiro_AggiornataIl DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_CodaGiro PRIMARY KEY (IdGiro, Chiave)
);
GO

-- 4. Le righe delle fatture del giro, con la proposta di codifica del giro e il colore dell'esito.
IF OBJECT_ID('fatture.RigheGiro') IS NULL
CREATE TABLE fatture.RigheGiro (
    IdGiro         int             NOT NULL,
    Chiave         nvarchar(120)   NOT NULL,
    NumeroLinea    int             NOT NULL CONSTRAINT CK_RigheGiro_NumeroLinea CHECK (NumeroLinea >= 1),
    Descrizione    nvarchar(1000)  NOT NULL,
    Quantita       decimal(14,4)   NULL,
    UM             nvarchar(10)    NULL,
    Importo        decimal(14,2)   NOT NULL,
    Commessa       nvarchar(20)    NULL,
    Fase           nvarchar(60)    NULL,
    Attivita       nvarchar(120)   NULL,
    Lavorazione    char(8)         NULL,
    FonteProposta  nvarchar(40)    NULL,
    Colore         nvarchar(10)    NULL CONSTRAINT CK_RigheGiro_Colore CHECK (Colore IN (N'verde', N'giallo', N'rosso')),
    Motivo         nvarchar(400)   NULL,
    CONSTRAINT PK_RigheGiro PRIMARY KEY (IdGiro, Chiave, NumeroLinea),
    CONSTRAINT FK_RigheGiro_Coda FOREIGN KEY (IdGiro, Chiave) REFERENCES fatture.CodaGiro (IdGiro, Chiave)
);
GO

-- 5. Le decisioni prese nell'app, un evento per riga, mai riscritto dall'app.
--    Tipo Codifica: NumeroLinea 0 = tutta la fattura; Fase, Attivita e Lavorazione obbligatorie, Decisione vuota.
--    Tipo Autorizzazione: NumeroLinea 0, Decisione obbligatoria; NonAutorizzata vuole il motivo, Rinviata la nota.
--    Origine (solo Codifica): Confermata (uguale alla proposta), Corretta (diversa), Scritta (senza proposta).
IF OBJECT_ID('fatture.DecisioniApp') IS NULL
CREATE TABLE fatture.DecisioniApp (
    IdEvento       uniqueidentifier NOT NULL CONSTRAINT PK_DecisioniApp PRIMARY KEY,
    IdGiro         int              NOT NULL CONSTRAINT FK_DecisioniApp_Giro REFERENCES fatture.GiriCodifica (IdGiro),
    Chiave         nvarchar(120)    NOT NULL,
    NumeroLinea    int              NOT NULL CONSTRAINT CK_DecisioniApp_NumeroLinea CHECK (NumeroLinea >= 0),
    Tipo           nvarchar(20)     NOT NULL CONSTRAINT CK_DecisioniApp_Tipo CHECK (Tipo IN (N'Codifica', N'Autorizzazione')),
    Commessa       nvarchar(20)     NULL,
    Fase           nvarchar(60)     NULL,
    Attivita       nvarchar(120)    NULL,
    Lavorazione    char(8)          NULL,
    Importo        decimal(14,2)    NULL,
    Origine        nvarchar(20)     NULL CONSTRAINT CK_DecisioniApp_Origine CHECK (Origine IN (N'Confermata', N'Corretta', N'Scritta')),
    Decisione      nvarchar(20)     NULL CONSTRAINT CK_DecisioniApp_Decisione CHECK (Decisione IN (N'Autorizzata', N'NonAutorizzata', N'Rinviata')),
    Motivo         nvarchar(200)    NULL,
    Nota           nvarchar(500)    NULL,
    Persona        nvarchar(120)    NOT NULL,
    IdPersona      nvarchar(60)     NOT NULL,
    Quando         datetime2(3)     NOT NULL CONSTRAINT DF_DecisioniApp_Quando DEFAULT (SYSUTCDATETIME()),
    Dispositivo    nvarchar(64)     NULL,
    Recepimento    nvarchar(12)     NOT NULL CONSTRAINT DF_DecisioniApp_Recepimento DEFAULT (N'Nuova')
                                    CONSTRAINT CK_DecisioniApp_Recepimento CHECK (Recepimento IN (N'Nuova', N'Registrata', N'Rifiutata')),
    RecepitaIl     datetime2(3)     NULL,
    MotivoRifiuto  nvarchar(400)    NULL,
    CONSTRAINT CK_DecisioniApp_Forma CHECK (
        (Tipo = N'Codifica' AND Decisione IS NULL AND Fase IS NOT NULL AND Attivita IS NOT NULL AND Lavorazione IS NOT NULL AND Commessa IS NOT NULL AND Origine IS NOT NULL)
        OR (Tipo = N'Autorizzazione' AND NumeroLinea = 0 AND Decisione IS NOT NULL AND Fase IS NULL AND Lavorazione IS NULL
            AND (Decisione <> N'NonAutorizzata' OR Motivo IS NOT NULL) AND (Decisione <> N'Rinviata' OR Nota IS NOT NULL)))
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DecisioniApp_Giro')
CREATE INDEX IX_DecisioniApp_Giro ON fatture.DecisioniApp (IdGiro, Chiave, Quando);
GO

-- 6. Le richieste dell'app al PC 24/7: giro straordinario, chiusura del giro (file di Roberta e mail).
IF OBJECT_ID('fatture.RichiesteGiro') IS NULL
CREATE TABLE fatture.RichiesteGiro (
    IdRichiesta    uniqueidentifier NOT NULL CONSTRAINT PK_RichiesteGiro PRIMARY KEY,
    Tipo           nvarchar(20)     NOT NULL CONSTRAINT CK_RichiesteGiro_Tipo CHECK (Tipo IN (N'GiroStraordinario', N'ChiudiGiro')),
    IdGiro         int              NULL CONSTRAINT FK_RichiesteGiro_Giro REFERENCES fatture.GiriCodifica (IdGiro),
    Persona        nvarchar(120)    NOT NULL,
    IdPersona      nvarchar(60)     NOT NULL,
    Quando         datetime2(3)     NOT NULL CONSTRAINT DF_RichiesteGiro_Quando DEFAULT (SYSUTCDATETIME()),
    Stato          nvarchar(12)     NOT NULL CONSTRAINT DF_RichiesteGiro_Stato DEFAULT (N'Nuova')
                                    CONSTRAINT CK_RichiesteGiro_Stato CHECK (Stato IN (N'Nuova', N'Presa', N'Fatta', N'Rifiutata', N'Errore')),
    Esito          nvarchar(400)    NULL,
    AggiornataIl   datetime2(3)     NULL,
    CONSTRAINT CK_RichiesteGiro_Chiudi CHECK (Tipo <> N'ChiudiGiro' OR IdGiro IS NOT NULL)
);
GO

-- 7. Da pagare: per ogni fattura, l'ultima riga di coda e l'ultima autorizzazione valida. Valgono prima le
--    autorizzazioni dell'app REGISTRATE dal giro (non le nuove, non le rifiutate), la piu' recente; senza, quella
--    automatica del giro (Blocco AAutomatica: la famiglia A col certificato, che non passa dall'app). Restano le
--    Autorizzate non pagate. Le commesse dalle codifiche registrate; senza, dalle proposte del giro.
CREATE OR ALTER VIEW fatture.VistaDaPagare AS
WITH UltimaCoda AS (
    SELECT c.*, ROW_NUMBER() OVER (PARTITION BY c.Chiave ORDER BY c.IdGiro DESC) AS N
    FROM fatture.CodaGiro c
), Autorizzazioni AS (
    SELECT d.Chiave, d.Decisione, d.Quando, d.IdGiro, 0 AS Priorita
    FROM fatture.DecisioniApp d
    WHERE d.Tipo = N'Autorizzazione' AND d.Recepimento = N'Registrata'
    UNION ALL
    SELECT c.Chiave, N'Autorizzata', c.AggiornataIl, c.IdGiro, 1
    FROM fatture.CodaGiro c
    WHERE c.Blocco = N'AAutomatica'
), UltimaAutorizzazione AS (
    SELECT a.*, ROW_NUMBER() OVER (PARTITION BY a.Chiave ORDER BY a.Priorita, a.Quando DESC) AS N
    FROM Autorizzazioni a
), Commesse AS (
    SELECT x.Chiave, STRING_AGG(x.Commessa, N', ') WITHIN GROUP (ORDER BY x.Commessa) AS Commesse
    FROM (SELECT DISTINCT d.Chiave, d.Commessa FROM fatture.DecisioniApp d
          WHERE d.Tipo = N'Codifica' AND d.Recepimento = N'Registrata') x
    GROUP BY x.Chiave
), Proposte AS (
    SELECT x.IdGiro, x.Chiave, STRING_AGG(x.Commessa, N', ') WITHIN GROUP (ORDER BY x.Commessa) AS Commesse
    FROM (SELECT DISTINCT r.IdGiro, r.Chiave, r.Commessa FROM fatture.RigheGiro r WHERE r.Commessa IS NOT NULL) x
    GROUP BY x.IdGiro, x.Chiave
)
SELECT c.Chiave, c.Societa, c.Fornitore, c.Numero, c.DataFattura, c.Scadenza, c.Totale, c.Protocollo,
       c.RegistrataMatrix, c.CopiaLeggibile, a.Quando AS AutorizzataIl, a.IdGiro, COALESCE(m.Commesse, p.Commesse) AS Commesse
FROM UltimaCoda c
JOIN UltimaAutorizzazione a ON a.Chiave = c.Chiave AND a.N = 1
LEFT JOIN Commesse m ON m.Chiave = c.Chiave
LEFT JOIN Proposte p ON p.IdGiro = c.IdGiro AND p.Chiave = c.Chiave
WHERE c.N = 1 AND a.Decisione = N'Autorizzata' AND (c.StatoPagamento IS NULL OR c.StatoPagamento <> N'Pagata');
GO

-- 8. Ruoli minimi.
IF DATABASE_PRINCIPAL_ID('fatture_app')  IS NULL CREATE ROLE fatture_app;
IF DATABASE_PRINCIPAL_ID('fatture_giro') IS NULL CREATE ROLE fatture_giro;
GO
GRANT SELECT ON fatture.GiriCodifica  TO fatture_app;
GRANT SELECT ON fatture.CodaGiro      TO fatture_app;
GRANT SELECT ON fatture.RigheGiro     TO fatture_app;
GRANT SELECT ON fatture.DecisioniApp  TO fatture_app;
GRANT SELECT ON fatture.RichiesteGiro TO fatture_app;
GRANT SELECT ON fatture.VistaDaPagare TO fatture_app;
GRANT INSERT (IdEvento, IdGiro, Chiave, NumeroLinea, Tipo, Commessa, Fase, Attivita, Lavorazione, Importo, Origine, Decisione, Motivo, Nota, Persona, IdPersona, Dispositivo) ON fatture.DecisioniApp TO fatture_app;
GRANT INSERT (IdRichiesta, Tipo, IdGiro, Persona, IdPersona) ON fatture.RichiesteGiro TO fatture_app;
GO
GRANT SELECT, INSERT, UPDATE ON fatture.GiriCodifica TO fatture_giro;
GRANT SELECT, INSERT, UPDATE ON fatture.CodaGiro     TO fatture_giro;
GRANT SELECT, INSERT, UPDATE ON fatture.RigheGiro    TO fatture_giro;
GRANT SELECT ON fatture.DecisioniApp  TO fatture_giro;
GRANT SELECT ON fatture.RichiesteGiro TO fatture_giro;
GRANT SELECT ON fatture.VistaDaPagare TO fatture_giro;
GRANT UPDATE (Recepimento, RecepitaIl, MotivoRifiuto) ON fatture.DecisioniApp TO fatture_giro;
GRANT UPDATE (Stato, Esito, AggiornataIl) ON fatture.RichiesteGiro TO fatture_giro;
GO
