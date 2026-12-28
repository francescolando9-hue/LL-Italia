-- Schema "fatture" sul database dei dati, PRIMA PARTE: giri di codifica, eventi dell'app
-- (codifiche e autorizzazioni), richieste al giro, vista "Da pagare". Disegno dell'area Fatture,
-- 18/12/2026, sessione "Fatture - Schema fatture nel database - Sviluppo" (squadra Francesco).
-- Nota di disegno: FattureNotaDisegnoSchemaFatture*.md nella stessa cartella.
-- Sostituisce la bozza dell'app funzioni/strumenti/GiroFattureDatabase.sql (PR 126): stesse colonne
-- lette dall'app, ma lette dalle VISTE; le tabelle di testate e righe nascono gia' come tabelle delle
-- fatture (P3), non "del giro": il giro e' una colonna e una vista.
--
-- Solo ASCII. Si lancia come amministratore Entra del server, con AppEseguiSqlConToken.ps1 (diviso
-- sulle righe GO, un pezzo alla volta, si ferma al primo errore). Prima su ProvaDati; su LLItaliaDati
-- solo dopo il si' di Francesco. Rieseguibile: crea solo cio' che manca; viste e procedure con
-- CREATE OR ALTER; i GRANT ripetuti non cambiano niente. Vuole lo schema "codifica" gia' creato
-- (CodificaDatabase.sql): le procedure controllano fase, attivita e lavorazione li'.
-- I MEMBRI dei ruoli non stanno qui: FattureMembri.sql. Le commesse stanno nello schema comune gruppo
-- (GruppoDatabase.sql e GruppoCommesseCarico.sql), da lanciare PRIMA di questo file.
--
-- Regole del disegno (modello: sal.Correzioni, funzioni/strumenti/SalDatabase.sql):
--  * gli eventi (DecisioniApp, Recepimenti, RichiesteGiro, EsitiRichieste) non si
--    cambiano e non si cancellano: lo stato si ricava dalle viste;
--  * l'UNICO modo di scrivere sono le procedure; nessun ruolo ha INSERT, UPDATE o DELETE diretti;
--  * lo stesso identificativo rilanciato non fa una seconda riga (un doppio tocco non raddoppia);
--  * testi in ingresso come nvarchar(max): un testo troppo lungo arriva alla colonna e si ferma
--    con l'errore 2628 invece di essere troncato senza dirlo;
--  * date e ore in UTC (SYSUTCDATETIME); CodiceGiro resta l'ora locale AAAAMMGGHHMMSS, perche' e'
--    il valore che va in Codifica2026.csv, colonna DataOraGiro;
--  * chiavi: Chiave della fattura come oggi (IdFiscale|TipoDocumento|Anno|Numero); NumeroLinea;
--    commessa da gruppo.Commesse; fase, attivita e lavorazione dallo schema codifica (master);
--    fornitore e societa per partita IVA.
--  * errori delle procedure: THROW 52xxx con il motivo in italiano.

-- 1. Schema
IF SCHEMA_ID('fatture') IS NULL EXEC('CREATE SCHEMA fatture');
GO

-- 2. Le commesse NON stanno qui: stanno nello schema comune gruppo (GruppoDatabase.sql, decisione di Francesco
--    del 18/12/2026), che va creato prima. Qui ci si ferma se manca.
IF OBJECT_ID('gruppo.Commesse') IS NULL THROW 52000, N'Manca gruppo.Commesse: lancia prima GruppoDatabase.sql e GruppoCommesseCarico.sql.', 1;
GO

-- 3. I giri di codifica: uno per seduta (settimanale o straordinaria). Aperto = ChiusoIl vuoto.
IF OBJECT_ID('fatture.GiriCodifica') IS NULL
CREATE TABLE fatture.GiriCodifica (
    IdGiro        int IDENTITY(1,1) NOT NULL CONSTRAINT PK_GiriCodifica PRIMARY KEY,
    CodiceGiro    char(14)          NOT NULL CONSTRAINT UQ_GiriCodifica_Codice UNIQUE
                                    CONSTRAINT CK_GiriCodifica_Codice CHECK (CodiceGiro NOT LIKE '%[^0-9]%'),
    Tipo          nvarchar(20)      NOT NULL CONSTRAINT CK_GiriCodifica_Tipo CHECK (Tipo IN (N'Settimanale', N'Straordinario')),
    ApertoIl      datetime2(3)      NOT NULL CONSTRAINT DF_GiriCodifica_ApertoIl DEFAULT (SYSUTCDATETIME()),
    AggiornatoIl  datetime2(3)      NOT NULL CONSTRAINT DF_GiriCodifica_AggiornatoIl DEFAULT (SYSUTCDATETIME()),
    ChiusoIl      datetime2(3)      NULL,
    EsitoChiusura nvarchar(400)     NULL
);
GO

-- 4. Le fatture (testate): UNA riga per Chiave, aggiornata dal giro. PRIME COLONNE: quelle che servono
--    al giro di codifica. Il P3 (memoria del giro incrementale) aggiunge le altre con ALTER TABLE ADD,
--    e porta fatture.Fornitori con la partita IVA come chiave (allora PartitaIva diventa riferimento).
--    ArrivoIl = creazione del primo file in Scaricati, in UTC, al minuto (FonteArrivo CreazioneFile);
--    Osservata = vista dal giro quando la data del file manca.
IF OBJECT_ID('fatture.Fatture') IS NULL
CREATE TABLE fatture.Fatture (
    Chiave            nvarchar(120)  NOT NULL CONSTRAINT PK_Fatture PRIMARY KEY,
    PartitaIva        nvarchar(30)   NOT NULL,   -- IdFiscaleIVA del fornitore, col paese (IT...): la chiave del fornitore
    Fornitore         nvarchar(200)  NOT NULL,   -- denominazione scritta sulla fattura
    PartitaIvaSocieta char(11)       NOT NULL CONSTRAINT CK_Fatture_PartitaIvaSocieta CHECK (PartitaIvaSocieta NOT LIKE '%[^0-9]%' AND LEN(PartitaIvaSocieta) = 11),
    Societa           nvarchar(40)   NOT NULL,   -- sigla, solo per leggere
    TipoDocumento     nvarchar(4)    NOT NULL,   -- TD01, TD04...
    Numero            nvarchar(40)   NOT NULL,
    DataFattura       date           NOT NULL,
    Imponibile        decimal(14,2)  NOT NULL,
    Totale            decimal(14,2)  NOT NULL,
    Scadenza          date           NULL,
    ArrivoIl          datetime2(0)   NOT NULL,
    FonteArrivo       nvarchar(20)   NOT NULL CONSTRAINT CK_Fatture_FonteArrivo CHECK (FonteArrivo IN (N'CreazioneFile', N'Osservata')),
    NomeFile          nvarchar(260)  NOT NULL,
    Protocollo        nvarchar(40)   NULL,
    StatoPagamento    nvarchar(40)   NULL,
    RegistrataMatrix  bit            NOT NULL CONSTRAINT DF_Fatture_RegistrataMatrix DEFAULT (0),
    MatrixLettoIl     datetime2(0)   NULL,
    CopiaLeggibile    nvarchar(400)  NULL,       -- collegamento al documento su SharePoint: il documento resta li'
    UltimoGiro        int            NULL CONSTRAINT FK_Fatture_UltimoGiro REFERENCES fatture.GiriCodifica (IdGiro),
    AggiornataIl      datetime2(3)   NOT NULL CONSTRAINT DF_Fatture_AggiornataIl DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT CK_Fatture_Chiave CHECK (LEN(Chiave) > 0 AND LEN(PartitaIva) > 0)
);
GO

-- 4 bis. Pagamento letto da Matrix e fasi per tipo di commessa (Francesco, 19/12/2026), stesso testo di FatturePagamentoEFasiPerTipo.sql.
-- Colonne nuove delle testate (NULL ammesso).
IF COL_LENGTH('fatture.Fatture', 'DataPagamento') IS NULL ALTER TABLE fatture.Fatture ADD DataPagamento date NULL;
GO
IF COL_LENGTH('fatture.Fatture', 'StatoFattura') IS NULL ALTER TABLE fatture.Fatture ADD StatoFattura nvarchar(40) NULL;
GO
IF COL_LENGTH('fatture.Fatture', 'FatturaAperta') IS NULL ALTER TABLE fatture.Fatture ADD FatturaAperta bit NULL;
GO

-- Fasi ammesse per tipo di commessa. Una riga: un ambito del master (cantiere, urbanizzazione, generale) o una fase.
IF OBJECT_ID('fatture.FasiPerTipoCommessa') IS NULL
CREATE TABLE fatture.FasiPerTipoCommessa (
    ID            int IDENTITY(1,1) NOT NULL CONSTRAINT PK_FasiPerTipoCommessa PRIMARY KEY,
    TipoCommessa  nvarchar(20)  NOT NULL CONSTRAINT CK_FasiPerTipoCommessa_Tipo
                                CHECK (TipoCommessa IN (N'Cantiere', N'Urbanizzazione', N'ContoTerzi', N'Terreno', N'SpeseGenerali')),
    Ambito        nvarchar(20)  NULL CONSTRAINT CK_FasiPerTipoCommessa_Ambito CHECK (Ambito IN (N'cantiere', N'urbanizzazione', N'generale')),
    Fase          nvarchar(60)  NULL,
    Fonte         nvarchar(200) NOT NULL,
    ScrittaIl     datetime2(3)  NOT NULL CONSTRAINT DF_FasiPerTipoCommessa_ScrittaIl DEFAULT (SYSUTCDATETIME()),
    ScrittaDa     nvarchar(255) NOT NULL CONSTRAINT DF_FasiPerTipoCommessa_ScrittaDa DEFAULT (ORIGINAL_LOGIN()),
    CONSTRAINT CK_FasiPerTipoCommessa_UnoSolo CHECK ((Ambito IS NULL AND Fase IS NOT NULL) OR (Ambito IS NOT NULL AND Fase IS NULL)),
    CONSTRAINT UQ_FasiPerTipoCommessa UNIQUE (TipoCommessa, Ambito, Fase)
);
GO
-- Il contenuto: solo le righe che mancano (nessuna riga si cancella qui).
INSERT INTO fatture.FasiPerTipoCommessa (TipoCommessa, Ambito, Fase, Fonte)
SELECT v.TipoCommessa, v.Ambito, v.Fase, v.Fonte
FROM (VALUES
    (N'Cantiere',       N'cantiere', CAST(NULL AS nvarchar(60)), N'Francesco Lando, 19/12/2026: come oggi'),
    (N'ContoTerzi',     N'cantiere', NULL,                       N'Francesco Lando, 19/12/2026: come oggi'),
    (N'Urbanizzazione', N'cantiere', NULL,                       N'Francesco Lando, 19/12/2026: le fasi di tutti i cantieri, i soli lotti sono superati'),
    (N'Terreno',        NULL,        N'Acquisto terreno',        N'Francesco Lando, 19/12/2026: Acquisto terreno + Spese tecniche'),
    (N'Terreno',        NULL,        N'Spese tecniche',          N'Francesco Lando, 19/12/2026: Acquisto terreno + Spese tecniche'),
    (N'SpeseGenerali',  N'generale', NULL,                       N'Francesco Lando, 19/12/2026: come oggi (UFF, fasi generali del master)')
) v (TipoCommessa, Ambito, Fase, Fonte)
WHERE NOT EXISTS (SELECT 1 FROM fatture.FasiPerTipoCommessa x
                  WHERE x.TipoCommessa = v.TipoCommessa AND ISNULL(x.Ambito, N'') = ISNULL(v.Ambito, N'') AND ISNULL(x.Fase, N'') = ISNULL(v.Fase, N''));
GO

-- 5. Le righe delle fatture: UNA riga per Chiave + NumeroLinea, con l'ULTIMA proposta di codifica del
--    giro e il colore dell'esito. La proposta e' un calcolo del giro, non una decisione: la decisione
--    e' l'evento dell'app (DecisioniApp) registrato nei CSV delle decisioni.
IF OBJECT_ID('fatture.RigheFatture') IS NULL
CREATE TABLE fatture.RigheFatture (
    Chiave         nvarchar(120)   NOT NULL CONSTRAINT FK_RigheFatture_Fattura REFERENCES fatture.Fatture (Chiave),
    NumeroLinea    int             NOT NULL CONSTRAINT CK_RigheFatture_NumeroLinea CHECK (NumeroLinea >= 1),
    Descrizione    nvarchar(1000)  NOT NULL,
    Quantita       decimal(14,4)   NULL,
    UM             nvarchar(10)    NULL,
    Importo        decimal(14,2)   NOT NULL,
    Commessa       nvarchar(20)    NULL CONSTRAINT FK_RigheFatture_Commessa REFERENCES gruppo.Commesse (Codice),
    Fase           nvarchar(60)    NULL,
    Attivita       nvarchar(120)   NULL,
    Lavorazione    char(8)         NULL,
    FonteProposta  nvarchar(40)    NULL,   -- Nessuna, SerieSal, Indirizzo, UltimaCodifica, StoriaConsuntivo, Ordine, Bolla, Utenza, Sede, Contabilita
    Colore         nvarchar(10)    NULL CONSTRAINT CK_RigheFatture_Colore CHECK (Colore IN (N'verde', N'giallo', N'rosso')),
    Motivo         nvarchar(400)   NULL,
    UltimoGiro     int             NULL CONSTRAINT FK_RigheFatture_UltimoGiro REFERENCES fatture.GiriCodifica (IdGiro),
    AggiornataIl   datetime2(3)    NOT NULL CONSTRAINT DF_RigheFatture_AggiornataIl DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_RigheFatture PRIMARY KEY (Chiave, NumeroLinea)
);
GO

-- 6. La coda del giro: quali fatture sono in un giro e in che blocco. Non ripete la testata.
--    Blocco = l'ordine delle proposte del runbook delle Fatture. DaGuardare = i motivi delle guardie,
--    codici dell'elenco chiuso separati da virgola (controllati dalla procedura):
--    PagataSenzaAutorizzazione, SalNonRiscontrato, CorrezioneContabilita; NotaDaGuardare = il testo per chi legge.
IF OBJECT_ID('fatture.CodaGiro') IS NULL
CREATE TABLE fatture.CodaGiro (
    IdGiro          int            NOT NULL CONSTRAINT FK_CodaGiro_Giro REFERENCES fatture.GiriCodifica (IdGiro),
    Chiave          nvarchar(120)  NOT NULL CONSTRAINT FK_CodaGiro_Fattura REFERENCES fatture.Fatture (Chiave),
    Famiglia        nvarchar(2)    NULL,
    Blocco          nvarchar(30)   NOT NULL CONSTRAINT CK_CodaGiro_Blocco CHECK (Blocco IN (N'AAutomatica', N'APreautorizzata',
                                   N'ProposteUnivoche', N'SenzaProposta', N'Eccezioni', N'SenzaFamiglia', N'PreautorizzateBCD')),
    MotivoBlocco    nvarchar(400)  NULL,
    DaGuardare      nvarchar(200)  NULL,
    NotaDaGuardare  nvarchar(400)  NULL,
    AggiornataIl    datetime2(3)   NOT NULL CONSTRAINT DF_CodaGiro_AggiornataIl DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_CodaGiro PRIMARY KEY (IdGiro, Chiave)
);
GO

-- 7. Le decisioni prese nell'app: un EVENTO per riga, mai cambiato.
--    Codifica: NumeroLinea 0 = tutta la fattura; Commessa, Fase e Origine obbligatorie. Commesse di cantiere:
--    Attivita e Lavorazione obbligatorie, salvo le fasi Acquisto terreno, Extra e Marketing, che vanno con la sola fase
--    (Francesco, 18/12/2026 13:11). Spese generali UFF: una fase generale del master (gen, tec, cespiti), Attivita vuota,
--    Lavorazione facoltativa (Francesco, 18/12/2026: "Sempre sui cantieri, UFF esclusa"; skill, codifica-costi.md par. 2;
--    cespiti in UFF: Francesco, 23/11/2026). Le fasi generali sui cantieri sono rifiutate (52010).
--    Autorizzazione: NumeroLinea 0; NonAutorizzata vuole il motivo, Rinviata la nota.
--    Origine (solo Codifica): Confermata (uguale alla proposta), Corretta (diversa), Scritta (senza proposta).
IF OBJECT_ID('fatture.DecisioniApp') IS NULL
CREATE TABLE fatture.DecisioniApp (
    IdEvento       uniqueidentifier NOT NULL CONSTRAINT PK_DecisioniApp PRIMARY KEY,
    IdGiro         int              NOT NULL CONSTRAINT FK_DecisioniApp_Giro REFERENCES fatture.GiriCodifica (IdGiro),
    Chiave         nvarchar(120)    NOT NULL CONSTRAINT FK_DecisioniApp_Fattura REFERENCES fatture.Fatture (Chiave),
    NumeroLinea    int              NOT NULL CONSTRAINT CK_DecisioniApp_NumeroLinea CHECK (NumeroLinea >= 0),
    Tipo           nvarchar(20)     NOT NULL CONSTRAINT CK_DecisioniApp_Tipo CHECK (Tipo IN (N'Codifica', N'Autorizzazione')),
    Commessa       nvarchar(20)     NULL CONSTRAINT FK_DecisioniApp_Commessa REFERENCES gruppo.Commesse (Codice),
    Fase           nvarchar(60)     NULL,
    Attivita       nvarchar(120)    NULL,
    Lavorazione    char(8)          NULL,
    Importo        decimal(14,2)    NULL,
    Origine        nvarchar(20)     NULL CONSTRAINT CK_DecisioniApp_Origine CHECK (Origine IN (N'Confermata', N'Corretta', N'Scritta')),
    Decisione      nvarchar(20)     NULL CONSTRAINT CK_DecisioniApp_Decisione CHECK (Decisione IN (N'Autorizzata', N'NonAutorizzata', N'Rinviata')),
    Motivo         nvarchar(200)    NULL,
    Nota           nvarchar(500)    NULL,
    Persona        nvarchar(120)    NOT NULL,
    IdPersona      nvarchar(80)     NOT NULL,
    Dispositivo    nvarchar(200)    NULL,
    Quando         datetime2(3)     NOT NULL CONSTRAINT DF_DecisioniApp_Quando DEFAULT (SYSUTCDATETIME()),
    ScrittaDa      nvarchar(255)    NOT NULL CONSTRAINT DF_DecisioniApp_ScrittaDa DEFAULT (ORIGINAL_LOGIN()),
    CONSTRAINT CK_DecisioniApp_Forma CHECK (
        (Tipo = N'Codifica' AND Decisione IS NULL AND Commessa IS NOT NULL AND Fase IS NOT NULL AND Origine IS NOT NULL
             AND ((Commessa = N'UFF' AND Attivita IS NULL)
                  OR (Commessa <> N'UFF' AND Fase IN (N'Acquisto terreno', N'Extra', N'Marketing') AND Attivita IS NULL AND Lavorazione IS NULL)
                  OR (Commessa <> N'UFF' AND Fase NOT IN (N'Acquisto terreno', N'Extra', N'Marketing')
                      AND Attivita IS NOT NULL AND Lavorazione IS NOT NULL)))
        OR (Tipo = N'Autorizzazione' AND NumeroLinea = 0 AND Decisione IS NOT NULL AND Commessa IS NULL AND Fase IS NULL
             AND Attivita IS NULL AND Lavorazione IS NULL AND Origine IS NULL
             AND (Decisione <> N'NonAutorizzata' OR Motivo IS NOT NULL) AND (Decisione <> N'Rinviata' OR Nota IS NOT NULL)))
);
GO
-- Una tabella creata prima del 18/12/2026 ha un vincolo vecchio (attivita e lavorazione sempre obbligatorie, oppure UFF
-- con le sole gen e tec): lo si rifa' nella forma nuova, solo se non nomina la fase 'Marketing' o nomina ancora 'gen'.
-- Stesso testo di FattureUffFasiGenerali.sql.
IF EXISTS (SELECT 1 FROM sys.check_constraints
           WHERE name = N'CK_DecisioniApp_Forma' AND parent_object_id = OBJECT_ID('fatture.DecisioniApp')
             AND (definition NOT LIKE N'%''Marketing''%' OR definition LIKE N'%''gen''%'))
    ALTER TABLE fatture.DecisioniApp DROP CONSTRAINT CK_DecisioniApp_Forma;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE name = N'CK_DecisioniApp_Forma' AND parent_object_id = OBJECT_ID('fatture.DecisioniApp'))
    ALTER TABLE fatture.DecisioniApp WITH CHECK ADD CONSTRAINT CK_DecisioniApp_Forma CHECK (
        (Tipo = N'Codifica' AND Decisione IS NULL AND Commessa IS NOT NULL AND Fase IS NOT NULL AND Origine IS NOT NULL
             AND ((Commessa = N'UFF' AND Attivita IS NULL)
                  OR (Commessa <> N'UFF' AND Fase IN (N'Acquisto terreno', N'Extra', N'Marketing') AND Attivita IS NULL AND Lavorazione IS NULL)
                  OR (Commessa <> N'UFF' AND Fase NOT IN (N'Acquisto terreno', N'Extra', N'Marketing')
                      AND Attivita IS NOT NULL AND Lavorazione IS NOT NULL)))
        OR (Tipo = N'Autorizzazione' AND NumeroLinea = 0 AND Decisione IS NOT NULL AND Commessa IS NULL AND Fase IS NULL
             AND Attivita IS NULL AND Lavorazione IS NULL AND Origine IS NULL
             AND (Decisione <> N'NonAutorizzata' OR Motivo IS NOT NULL) AND (Decisione <> N'Rinviata' OR Nota IS NOT NULL)));
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DecisioniApp_Giro')
    CREATE INDEX IX_DecisioniApp_Giro ON fatture.DecisioniApp (IdGiro, Chiave, Quando);
GO

-- 8. Il recepimento di una decisione da parte del giro delle Fatture: UN evento per decisione, mai
--    cambiato. Registrata = scritta nei CSV delle decisioni (Codifica2026.csv, ControlloFinale2026.csv);
--    Rifiutata = col motivo. Senza riga la decisione e' "Nuova".
IF OBJECT_ID('fatture.Recepimenti') IS NULL
CREATE TABLE fatture.Recepimenti (
    IdEvento      uniqueidentifier NOT NULL CONSTRAINT PK_Recepimenti PRIMARY KEY
                                   CONSTRAINT FK_Recepimenti_Evento REFERENCES fatture.DecisioniApp (IdEvento),
    Esito         nvarchar(12)     NOT NULL CONSTRAINT CK_Recepimenti_Esito CHECK (Esito IN (N'Registrata', N'Rifiutata')),
    MotivoRifiuto nvarchar(400)    NULL,
    IdCodifica    nvarchar(20)     NULL,   -- l'IdCodifica scritto nel CSV, per ritrovare la riga
    Quando        datetime2(3)     NOT NULL CONSTRAINT DF_Recepimenti_Quando DEFAULT (SYSUTCDATETIME()),
    ScrittoDa     nvarchar(255)    NOT NULL CONSTRAINT DF_Recepimenti_ScrittoDa DEFAULT (ORIGINAL_LOGIN()),
    CONSTRAINT CK_Recepimenti_Motivo CHECK (Esito <> N'Rifiutata' OR MotivoRifiuto IS NOT NULL)
);
GO

-- 9. Le richieste dell'app al PC 24/7 (giro straordinario, chiusura del giro: file di Roberta e mail),
--    un EVENTO per richiesta; i loro esiti, un evento per passo (Presa, Fatta, Rifiutata, Errore).
IF OBJECT_ID('fatture.RichiesteGiro') IS NULL
CREATE TABLE fatture.RichiesteGiro (
    IdRichiesta    uniqueidentifier NOT NULL CONSTRAINT PK_RichiesteGiro PRIMARY KEY,
    Tipo           nvarchar(20)     NOT NULL CONSTRAINT CK_RichiesteGiro_Tipo CHECK (Tipo IN (N'GiroStraordinario', N'ChiudiGiro')),
    IdGiro         int              NULL CONSTRAINT FK_RichiesteGiro_Giro REFERENCES fatture.GiriCodifica (IdGiro),
    Persona        nvarchar(120)    NOT NULL,
    IdPersona      nvarchar(80)     NOT NULL,
    Quando         datetime2(3)     NOT NULL CONSTRAINT DF_RichiesteGiro_Quando DEFAULT (SYSUTCDATETIME()),
    ScrittaDa      nvarchar(255)    NOT NULL CONSTRAINT DF_RichiesteGiro_ScrittaDa DEFAULT (ORIGINAL_LOGIN()),
    CONSTRAINT CK_RichiesteGiro_Chiudi CHECK (Tipo <> N'ChiudiGiro' OR IdGiro IS NOT NULL)
);
GO
IF OBJECT_ID('fatture.EsitiRichieste') IS NULL
CREATE TABLE fatture.EsitiRichieste (
    ID           int IDENTITY(1,1) NOT NULL CONSTRAINT PK_EsitiRichieste PRIMARY KEY,
    IdRichiesta  uniqueidentifier  NOT NULL CONSTRAINT FK_EsitiRichieste_Richiesta REFERENCES fatture.RichiesteGiro (IdRichiesta),
    Stato        nvarchar(12)      NOT NULL CONSTRAINT CK_EsitiRichieste_Stato CHECK (Stato IN (N'Presa', N'Fatta', N'Rifiutata', N'Errore')),
    Esito        nvarchar(400)     NULL,
    Quando       datetime2(3)      NOT NULL CONSTRAINT DF_EsitiRichieste_Quando DEFAULT (SYSUTCDATETIME()),
    ScrittoDa    nvarchar(255)     NOT NULL CONSTRAINT DF_EsitiRichieste_ScrittoDa DEFAULT (ORIGINAL_LOGIN())
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EsitiRichieste_Richiesta')
    CREATE INDEX IX_EsitiRichieste_Richiesta ON fatture.EsitiRichieste (IdRichiesta, ID);
GO

-- 10. Le viste che si leggono. Le colonne sono quelle della bozza dell'app (COLONNE in
--     src/archivio-giro-fatture.js), cosi' l'app cambia solo i nomi da cui legge.
-- Le commesse per l'app: la stessa vista di gruppo, riletta qui perche' l'app legga tutto dallo schema fatture.
CREATE OR ALTER VIEW fatture.VistaCommesse AS
SELECT Codice, Prefisso, Societa, PartitaIvaSocieta, Tipo, Stato, AltroNomeDi, Descrizione, SceltaInCodifica
FROM gruppo.VistaCommesse;
GO
CREATE OR ALTER VIEW fatture.VistaCoda AS
SELECT q.IdGiro, q.Chiave, f.Societa, f.Fornitore, f.PartitaIva, f.Numero, f.DataFattura, f.Imponibile, f.Totale, f.Scadenza,
       f.ArrivoIl, f.FonteArrivo, f.NomeFile, q.Famiglia, q.Blocco, q.MotivoBlocco, f.Protocollo, f.StatoPagamento,
       f.RegistrataMatrix, f.MatrixLettoIl, f.CopiaLeggibile, q.NotaDaGuardare AS DaGuardare, q.DaGuardare AS CodiciDaGuardare,
       CASE WHEN f.AggiornataIl > q.AggiornataIl THEN f.AggiornataIl ELSE q.AggiornataIl END AS AggiornataIl,
       f.DataPagamento, f.StatoFattura
FROM fatture.CodaGiro q
JOIN fatture.Fatture f ON f.Chiave = q.Chiave;
GO
CREATE OR ALTER VIEW fatture.VistaRigheGiro AS
SELECT q.IdGiro, r.Chiave, r.NumeroLinea, r.Descrizione, r.Quantita, r.UM, r.Importo, r.Commessa, r.Fase, r.Attivita,
       r.Lavorazione, r.FonteProposta, r.Colore, r.Motivo
FROM fatture.CodaGiro q
JOIN fatture.RigheFatture r ON r.Chiave = q.Chiave;
GO
CREATE OR ALTER VIEW fatture.VistaDecisioni AS
SELECT d.IdEvento, d.IdGiro, d.Chiave, d.NumeroLinea, d.Tipo, d.Commessa, d.Fase, d.Attivita, d.Lavorazione, d.Importo,
       d.Origine, d.Decisione, d.Motivo, d.Nota, d.Persona, d.IdPersona, d.Quando, d.Dispositivo,
       ISNULL(r.Esito, N'Nuova') AS Recepimento, r.Quando AS RecepitaIl, r.MotivoRifiuto, r.IdCodifica
FROM fatture.DecisioniApp d
LEFT JOIN fatture.Recepimenti r ON r.IdEvento = d.IdEvento;
GO
CREATE OR ALTER VIEW fatture.VistaRichieste AS
SELECT q.IdRichiesta, q.Tipo, q.IdGiro, q.Persona, q.IdPersona, q.Quando,
       ISNULL(e.Stato, N'Nuova') AS Stato, e.Esito, e.Quando AS AggiornataIl
FROM fatture.RichiesteGiro q
OUTER APPLY (SELECT TOP 1 x.Stato, x.Esito, x.Quando FROM fatture.EsitiRichieste x
             WHERE x.IdRichiesta = q.IdRichiesta ORDER BY x.ID DESC) e;
GO
-- Da pagare: per ogni fattura l'ultima autorizzazione valida (prima le autorizzazioni dell'app registrate dal giro, la
-- piu' recente; senza, quella automatica del giro, Blocco AAutomatica). Restano le Autorizzate APERTE: FatturaAperta = 1,
-- cioe' lo stato della fattura e' fra gli stati aperti dell'estratto (li manda il giro). FatturaAperta vuota = fattura
-- non ancora scritta dal carico nuovo: vale la regola di prima (StatoPagamento diverso da 'Pagata').
CREATE OR ALTER VIEW fatture.VistaDaPagare AS
WITH UltimaCoda AS (
    SELECT q.IdGiro, q.Chiave, q.Blocco, q.AggiornataIl, ROW_NUMBER() OVER (PARTITION BY q.Chiave ORDER BY q.IdGiro DESC) AS N
    FROM fatture.CodaGiro q
), Autorizzazioni AS (
    SELECT d.Chiave, d.Decisione, d.Quando, d.IdGiro, 0 AS Priorita
    FROM fatture.DecisioniApp d JOIN fatture.Recepimenti r ON r.IdEvento = d.IdEvento AND r.Esito = N'Registrata'
    WHERE d.Tipo = N'Autorizzazione'
    UNION ALL
    SELECT q.Chiave, N'Autorizzata', q.AggiornataIl, q.IdGiro, 1
    FROM fatture.CodaGiro q WHERE q.Blocco = N'AAutomatica'
), UltimaAutorizzazione AS (
    SELECT a.*, ROW_NUMBER() OVER (PARTITION BY a.Chiave ORDER BY a.Priorita, a.Quando DESC) AS N
    FROM Autorizzazioni a
), CommesseDecise AS (
    SELECT x.Chiave, STRING_AGG(x.Commessa, N', ') WITHIN GROUP (ORDER BY x.Commessa) AS Commesse
    FROM (SELECT DISTINCT d.Chiave, d.Commessa FROM fatture.DecisioniApp d
          JOIN fatture.Recepimenti r ON r.IdEvento = d.IdEvento AND r.Esito = N'Registrata'
          WHERE d.Tipo = N'Codifica') x
    GROUP BY x.Chiave
), CommesseProposte AS (
    SELECT x.Chiave, STRING_AGG(x.Commessa, N', ') WITHIN GROUP (ORDER BY x.Commessa) AS Commesse
    FROM (SELECT DISTINCT r.Chiave, r.Commessa FROM fatture.RigheFatture r WHERE r.Commessa IS NOT NULL) x
    GROUP BY x.Chiave
)
SELECT f.Chiave, f.Societa, f.Fornitore, f.Numero, f.DataFattura, f.Scadenza, f.Totale, f.Protocollo,
       f.RegistrataMatrix, f.CopiaLeggibile, a.Quando AS AutorizzataIl, a.IdGiro, COALESCE(m.Commesse, p.Commesse) AS Commesse,
       f.DataPagamento, f.StatoFattura
FROM UltimaCoda c
JOIN fatture.Fatture f ON f.Chiave = c.Chiave
JOIN UltimaAutorizzazione a ON a.Chiave = c.Chiave AND a.N = 1
LEFT JOIN CommesseDecise m ON m.Chiave = c.Chiave
LEFT JOIN CommesseProposte p ON p.Chiave = c.Chiave
WHERE c.N = 1 AND a.Decisione = N'Autorizzata'
  AND 1 = CASE WHEN f.FatturaAperta IS NOT NULL THEN CAST(f.FatturaAperta AS int)
               WHEN f.StatoPagamento IS NULL OR f.StatoPagamento <> N'Pagata' THEN 1
               ELSE 0 END;
GO
-- Le fasi che l'app offre nel menu, per commessa: la stessa regola di ScriviDecisione (tabella delle fasi per tipo),
-- sulle fasi in uso nel master. Solo codici principali (non gli altri nomi).
CREATE OR ALTER VIEW fatture.VistaFasiAmmesse AS
SELECT DISTINCT c.Codice AS Commessa, c.Tipo AS TipoCommessa, f.Nome AS Fase, f.Ambito, f.Ordine
FROM gruppo.Commesse c
JOIN fatture.FasiPerTipoCommessa r ON r.TipoCommessa = c.Tipo
JOIN codifica.Fasi f ON f.Nome = r.Fase OR f.Ambito = r.Ambito
WHERE c.AltroNomeDi IS NULL AND f.InUso = 1 AND f.NelMaster = 1;
GO

-- 11. Le procedure dell'APP (ruolo fatture_app). Restituiscono la riga com'e' nel database.
CREATE OR ALTER PROCEDURE fatture.ScriviDecisione
    @IdEvento nvarchar(max), @IdGiro int, @Chiave nvarchar(max), @NumeroLinea int, @Tipo nvarchar(max),
    @Commessa nvarchar(max) = NULL, @Fase nvarchar(max) = NULL, @Attivita nvarchar(max) = NULL, @Lavorazione nvarchar(max) = NULL,
    @Importo nvarchar(max) = NULL, @Origine nvarchar(max) = NULL, @Decisione nvarchar(max) = NULL, @Motivo nvarchar(max) = NULL,
    @Nota nvarchar(max) = NULL, @Persona nvarchar(max), @IdPersona nvarchar(max), @Dispositivo nvarchar(max) = NULL,
    @CodificaVista nvarchar(max) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @Id uniqueidentifier = TRY_CONVERT(uniqueidentifier, @IdEvento);
    DECLARE @Imp decimal(14,2) = TRY_CONVERT(decimal(14,2), @Importo);
    DECLARE @TipoCommessa nvarchar(20), @Frase nvarchar(2048);
    DECLARE @Mia bit = 0, @Blocco int, @Risorsa nvarchar(255) = LEFT(@Chiave, 255), @QuandoVista datetime2(3);
    -- Testo vuoto = campo assente: un vincolo IS NOT NULL non ferma il testo vuoto.
    SET @Attivita = NULLIF(LTRIM(RTRIM(@Attivita)), N'');
    SET @Lavorazione = NULLIF(LTRIM(RTRIM(@Lavorazione)), N'');
    IF @Id IS NULL THROW 52001, N'ScriviDecisione: IdEvento non e'' un identificativo valido.', 1;
    -- Una scrittura per volta sulla stessa fattura: chi arriva secondo aspetta fino a 1 secondo e legge cio' che ha scritto il primo.
    -- Il blocco e' della transazione: quella di chi chiama, se c'e' (l'app), o una aperta qui. Senza Chiave si va al 52004.
    IF @@TRANCOUNT = 0 BEGIN BEGIN TRANSACTION; SET @Mia = 1; END;
    IF @Risorsa IS NOT NULL
    BEGIN
        EXEC @Blocco = sp_getapplock @Resource = @Risorsa, @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 1000;
        IF @Blocco < 0 THROW 52017, N'ScriviDecisione: la fattura e'' occupata da un''altra scrittura, si riprova.', 1;
    END;
    -- Lo stesso evento rilanciato non fa una seconda riga: si restituisce la prima.
    IF NOT EXISTS (SELECT 1 FROM fatture.DecisioniApp WHERE IdEvento = @Id)
    BEGIN
        IF @Importo IS NOT NULL AND @Imp IS NULL THROW 52002, N'ScriviDecisione: Importo non e'' un numero (punto per i decimali).', 1;
        IF NOT EXISTS (SELECT 1 FROM fatture.GiriCodifica WHERE IdGiro = @IdGiro AND ChiusoIl IS NULL)
            THROW 52003, N'ScriviDecisione: il giro non c''e'' o e'' gia'' chiuso.', 1;
        IF NOT EXISTS (SELECT 1 FROM fatture.CodaGiro WHERE IdGiro = @IdGiro AND Chiave = @Chiave)
            THROW 52004, N'ScriviDecisione: la fattura non e'' nella coda di questo giro.', 1;
        IF @NumeroLinea > 0 AND NOT EXISTS (SELECT 1 FROM fatture.RigheFatture WHERE Chiave = @Chiave AND NumeroLinea = @NumeroLinea)
            THROW 52005, N'ScriviDecisione: la fattura non ha questa riga.', 1;
        -- Vale l'ultima decisione della persona non rifiutata dal giro delle Fatture; a parita' di ora vale Autorizzata, il caso prudente.
        -- 52014 guarda questo giro di codifica e, degli altri, solo le Registrata (come l'app); 52015 solo questo giro.
        IF @Tipo = N'Autorizzazione' AND @Decisione = N'Autorizzata'
           AND N'Autorizzata' = (SELECT TOP 1 v.Decisione FROM fatture.VistaDecisioni v
                                 WHERE v.Chiave = @Chiave AND v.Tipo = N'Autorizzazione' AND v.Recepimento <> N'Rifiutata'
                                   AND (v.IdGiro = @IdGiro OR v.Recepimento = N'Registrata')
                                 ORDER BY v.Quando DESC, CASE WHEN v.Decisione = N'Autorizzata' THEN 0 ELSE 1 END)
            THROW 52014, N'ScriviDecisione: la fattura e'' gia'' autorizzata.', 1;
        IF @Tipo = N'Codifica'
           AND N'Autorizzata' = (SELECT TOP 1 v.Decisione FROM fatture.VistaDecisioni v
                                 WHERE v.Chiave = @Chiave AND v.Tipo = N'Autorizzazione' AND v.Recepimento <> N'Rifiutata' AND v.IdGiro = @IdGiro
                                 ORDER BY v.Quando DESC, CASE WHEN v.Decisione = N'Autorizzata' THEN 0 ELSE 1 END)
            THROW 52015, N'ScriviDecisione: la fattura e'' gia'' autorizzata, la codifica non si cambia.', 1;
        -- La codifica che aveva davanti chi autorizza. NULL = non mandata (app fino alla 0.73.0): nessun controllo. Vuota = veniva dal giro
        -- delle Fatture. Si guardano le codifiche dell'app in questo giro, recepite o no. A parita' di ora si accetta: le righe di una
        -- codifica divisa entrano insieme e l'identificativo non le ordina.
        IF @Tipo = N'Autorizzazione' AND @Decisione = N'Autorizzata' AND @CodificaVista IS NOT NULL
        BEGIN
            IF @CodificaVista <> N''
            BEGIN
                SELECT @QuandoVista = Quando FROM fatture.DecisioniApp
                WHERE IdEvento = TRY_CONVERT(uniqueidentifier, @CodificaVista) AND Chiave = @Chiave AND IdGiro = @IdGiro AND Tipo = N'Codifica';
                IF @QuandoVista IS NULL
                    THROW 52016, N'ScriviDecisione: la codifica e'' cambiata rispetto a quella vista.', 1;
            END;
            IF EXISTS (SELECT 1 FROM fatture.DecisioniApp
                       WHERE Chiave = @Chiave AND IdGiro = @IdGiro AND Tipo = N'Codifica' AND (@QuandoVista IS NULL OR Quando > @QuandoVista))
                THROW 52016, N'ScriviDecisione: la codifica e'' cambiata rispetto a quella vista.', 1;
        END;
        IF @Tipo = N'Codifica'
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM gruppo.Commesse WHERE Codice = @Commessa AND AltroNomeDi IS NULL)
                THROW 52006, N'ScriviDecisione: commessa non nell''elenco (o e'' un altro nome: si sceglie il codice principale).', 1;
            IF @Commessa = N'UFF'
            BEGIN
                -- Spese generali: una fase di ambito generale in uso nel master (oggi gen, tec, cespiti), senza attivita;
                -- la lavorazione e' facoltativa. Le fasi si leggono dal master, non da un elenco nel codice.
                IF @Fase IS NULL OR @Attivita IS NOT NULL
                    THROW 52008, N'ScriviDecisione: su UFF va una fase generale del master, senza attivita.', 1;
                IF NOT EXISTS (SELECT 1 FROM codifica.Fasi WHERE Nome = @Fase AND Ambito = N'generale' AND InUso = 1 AND NelMaster = 1)
                    THROW 52008, N'ScriviDecisione: su UFF la fase deve essere una fase generale in uso nel master (gen, tec, cespiti...).', 1;
                IF @Lavorazione IS NOT NULL AND NOT EXISTS (SELECT 1 FROM codifica.Lavorazioni
                                                            WHERE Codice = @Lavorazione AND InUso = 1 AND NelMaster = 1)
                    THROW 52007, N'ScriviDecisione: la lavorazione non e'' in uso nel master.', 1;
            END
            ELSE
            BEGIN
                -- Le fasi generali (gen, tec, cespiti...) stanno solo su UFF.
                IF EXISTS (SELECT 1 FROM codifica.Fasi WHERE Nome = @Fase AND Ambito = N'generale')
                    THROW 52010, N'ScriviDecisione: le fasi generali (gen, tec, cespiti...) vanno solo su UFF, non su un cantiere.', 1;
                -- Fasi ammesse per tipo di commessa (Francesco, 19/12/2026): la fase deve essere nominata dalla tabella per il tipo
                -- della commessa, o essere di un ambito che la tabella ammette per quel tipo.
                SELECT @TipoCommessa = Tipo FROM gruppo.Commesse WHERE Codice = @Commessa;
                IF NOT EXISTS (SELECT 1 FROM fatture.FasiPerTipoCommessa r
                               WHERE r.TipoCommessa = @TipoCommessa
                                 AND (r.Fase = @Fase OR r.Ambito = (SELECT f.Ambito FROM codifica.Fasi f WHERE f.Nome = @Fase)))
                BEGIN
                    SET @Frase = CONCAT(N'ScriviDecisione: la fase "', LEFT(ISNULL(@Fase, N''), 60), N'" non e'' ammessa su una commessa di tipo ',
                                        @TipoCommessa, N' (', LEFT(@Commessa, 20), N'): vedi fatture.VistaFasiAmmesse.');
                    THROW 52013, @Frase, 1;
                END;
                -- Fasi di cantiere senza attivita (Francesco, 18/12/2026 13:11: "Solo la fase"): attivita e lavorazione vuote.
                IF @Fase IN (N'Acquisto terreno', N'Extra', N'Marketing')
                BEGIN
                    IF @Attivita IS NOT NULL OR @Lavorazione IS NOT NULL
                        THROW 52009, N'ScriviDecisione: Acquisto terreno, Extra e Marketing vanno con la sola fase, senza attivita ne lavorazione.', 1;
                    IF NOT EXISTS (SELECT 1 FROM codifica.Fasi WHERE Nome = @Fase AND Ambito = N'cantiere' AND InUso = 1 AND NelMaster = 1)
                        THROW 52009, N'ScriviDecisione: la fase non e'' in uso nel master.', 1;
                END
                -- Le altre commesse di cantiere: la lavorazione e' obbligatoria e la terna deve essere in uso nel master.
                ELSE IF @Lavorazione IS NULL
                    THROW 52007, N'ScriviDecisione: lavorazione obbligatoria sui cantieri (vanno senza solo UFF e le fasi Acquisto terreno, Extra e Marketing).', 1;
                ELSE IF NOT EXISTS (SELECT 1 FROM codifica.VistaLavorazioni
                               WHERE Fase = @Fase AND Attivita = @Attivita AND Codice = @Lavorazione AND InUso = 1 AND NelMaster = 1)
                    THROW 52007, N'ScriviDecisione: fase, attivita e lavorazione non sono una terna in uso del master.', 1;
            END;
        END;
        -- La forma (campi obbligatori per tipo) la controlla CK_DecisioniApp_Forma.
        INSERT INTO fatture.DecisioniApp (IdEvento, IdGiro, Chiave, NumeroLinea, Tipo, Commessa, Fase, Attivita, Lavorazione, Importo,
                                          Origine, Decisione, Motivo, Nota, Persona, IdPersona, Dispositivo)
        VALUES (@Id, @IdGiro, @Chiave, @NumeroLinea, @Tipo, @Commessa, @Fase, @Attivita, @Lavorazione, @Imp,
                @Origine, @Decisione, @Motivo, @Nota, @Persona, @IdPersona, @Dispositivo);
    END;
    IF @Mia = 1 COMMIT TRANSACTION;
    SELECT * FROM fatture.VistaDecisioni WHERE IdEvento = @Id;
END;
GO

CREATE OR ALTER PROCEDURE fatture.ScriviRichiesta
    @IdRichiesta nvarchar(max), @Tipo nvarchar(max), @IdGiro int = NULL, @Persona nvarchar(max), @IdPersona nvarchar(max)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @Id uniqueidentifier = TRY_CONVERT(uniqueidentifier, @IdRichiesta);
    IF @Id IS NULL THROW 52011, N'ScriviRichiesta: IdRichiesta non e'' un identificativo valido.', 1;
    IF NOT EXISTS (SELECT 1 FROM fatture.RichiesteGiro WHERE IdRichiesta = @Id)
    BEGIN
        IF @Tipo = N'ChiudiGiro' AND NOT EXISTS (SELECT 1 FROM fatture.GiriCodifica WHERE IdGiro = @IdGiro AND ChiusoIl IS NULL)
            THROW 52012, N'ScriviRichiesta: il giro da chiudere non c''e'' o e'' gia'' chiuso.', 1;
        INSERT INTO fatture.RichiesteGiro (IdRichiesta, Tipo, IdGiro, Persona, IdPersona)
        VALUES (@Id, @Tipo, @IdGiro, @Persona, @IdPersona);
    END;
    SELECT * FROM fatture.VistaRichieste WHERE IdRichiesta = @Id;
END;
GO

-- 12. Le procedure del GIRO delle Fatture (ruolo fatture_giro).
-- Apre un giro; lo stesso CodiceGiro rilanciato restituisce il giro gia' aperto.
CREATE OR ALTER PROCEDURE fatture.ApriGiro @CodiceGiro nvarchar(max), @Tipo nvarchar(max)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM fatture.GiriCodifica WHERE CodiceGiro = @CodiceGiro)
        INSERT INTO fatture.GiriCodifica (CodiceGiro, Tipo) VALUES (@CodiceGiro, @Tipo);
    SELECT * FROM fatture.GiriCodifica WHERE CodiceGiro = @CodiceGiro;
END;
GO
CREATE OR ALTER PROCEDURE fatture.ChiudiGiro @IdGiro int, @EsitoChiusura nvarchar(max)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM fatture.GiriCodifica WHERE IdGiro = @IdGiro) THROW 52021, N'ChiudiGiro: il giro non c''e''.', 1;
    UPDATE fatture.GiriCodifica SET ChiusoIl = SYSUTCDATETIME(), AggiornatoIl = SYSUTCDATETIME(), EsitoChiusura = @EsitoChiusura
    WHERE IdGiro = @IdGiro AND ChiusoIl IS NULL;
    SELECT * FROM fatture.GiriCodifica WHERE IdGiro = @IdGiro;
END;
GO
-- Testate: un array JSON di fatture con i nomi delle colonne. Nuove si aggiungono, cambiate si
-- aggiornano, quelle uguali non si toccano. Tutto o niente.
CREATE OR ALTER PROCEDURE fatture.ScriviFatture @IdGiro int = NULL, @Json nvarchar(max)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF ISJSON(@Json) <> 1 THROW 52031, N'ScriviFatture: il testo non e'' JSON valido.', 1;
    IF @IdGiro IS NOT NULL AND NOT EXISTS (SELECT 1 FROM fatture.GiriCodifica WHERE IdGiro = @IdGiro) THROW 52032, N'ScriviFatture: il giro non c''e''.', 1;
    DECLARE @ConStato bit = CASE WHEN EXISTS (SELECT 1 FROM OPENJSON(@Json) j CROSS APPLY OPENJSON(j.value) k
                                               WHERE j.type = 5 AND k.[key] = N'FatturaAperta') THEN 1 ELSE 0 END;
    SELECT * INTO #F FROM OPENJSON(@Json) WITH (
        Chiave nvarchar(4000), PartitaIva nvarchar(4000), Fornitore nvarchar(4000), PartitaIvaSocieta nvarchar(4000), Societa nvarchar(4000),
        TipoDocumento nvarchar(4000), Numero nvarchar(4000), DataFattura date, Imponibile decimal(14,2), Totale decimal(14,2), Scadenza date,
        ArrivoIl datetime2(0), FonteArrivo nvarchar(4000), NomeFile nvarchar(4000), Protocollo nvarchar(4000), StatoPagamento nvarchar(4000),
        RegistrataMatrix bit, MatrixLettoIl datetime2(0), CopiaLeggibile nvarchar(4000),
        DataPagamento date, StatoFattura nvarchar(4000), FatturaAperta bit);
    IF EXISTS (SELECT Chiave FROM #F GROUP BY Chiave HAVING COUNT(*) > 1) THROW 52033, N'ScriviFatture: la stessa Chiave due volte.', 1;
    IF @ConStato = 0
        UPDATE s SET DataPagamento = t.DataPagamento, StatoFattura = t.StatoFattura, FatturaAperta = t.FatturaAperta
        FROM #F s JOIN fatture.Fatture t ON t.Chiave = s.Chiave;
    DECLARE @Nuove int, @Cambiate int;
    BEGIN TRANSACTION;
        UPDATE t SET PartitaIva = s.PartitaIva, Fornitore = s.Fornitore, PartitaIvaSocieta = s.PartitaIvaSocieta, Societa = s.Societa,
                     TipoDocumento = s.TipoDocumento, Numero = s.Numero, DataFattura = s.DataFattura, Imponibile = s.Imponibile, Totale = s.Totale,
                     Scadenza = s.Scadenza, ArrivoIl = s.ArrivoIl, FonteArrivo = s.FonteArrivo, NomeFile = s.NomeFile, Protocollo = s.Protocollo,
                     StatoPagamento = s.StatoPagamento, RegistrataMatrix = ISNULL(s.RegistrataMatrix, 0), MatrixLettoIl = s.MatrixLettoIl,
                     CopiaLeggibile = s.CopiaLeggibile, DataPagamento = s.DataPagamento, StatoFattura = s.StatoFattura, FatturaAperta = s.FatturaAperta,
                     UltimoGiro = ISNULL(@IdGiro, t.UltimoGiro), AggiornataIl = SYSUTCDATETIME()
        FROM fatture.Fatture t JOIN #F s ON s.Chiave = t.Chiave
        WHERE EXISTS (SELECT t.PartitaIva, t.Fornitore, t.PartitaIvaSocieta, t.Societa, t.TipoDocumento, t.Numero, t.DataFattura, t.Imponibile,
                             t.Totale, t.Scadenza, t.ArrivoIl, t.FonteArrivo, t.NomeFile, t.Protocollo, t.StatoPagamento, t.RegistrataMatrix,
                             t.MatrixLettoIl, t.CopiaLeggibile, t.DataPagamento, t.StatoFattura, t.FatturaAperta
                      EXCEPT
                      SELECT s.PartitaIva, s.Fornitore, s.PartitaIvaSocieta, s.Societa, s.TipoDocumento, s.Numero, s.DataFattura, s.Imponibile,
                             s.Totale, s.Scadenza, s.ArrivoIl, s.FonteArrivo, s.NomeFile, s.Protocollo, s.StatoPagamento, ISNULL(s.RegistrataMatrix, 0),
                             s.MatrixLettoIl, s.CopiaLeggibile, s.DataPagamento, s.StatoFattura, s.FatturaAperta);
        SET @Cambiate = @@ROWCOUNT;
        INSERT INTO fatture.Fatture (Chiave, PartitaIva, Fornitore, PartitaIvaSocieta, Societa, TipoDocumento, Numero, DataFattura, Imponibile, Totale,
                                     Scadenza, ArrivoIl, FonteArrivo, NomeFile, Protocollo, StatoPagamento, RegistrataMatrix, MatrixLettoIl,
                                     CopiaLeggibile, DataPagamento, StatoFattura, FatturaAperta, UltimoGiro)
        SELECT s.Chiave, s.PartitaIva, s.Fornitore, s.PartitaIvaSocieta, s.Societa, s.TipoDocumento, s.Numero, s.DataFattura, s.Imponibile, s.Totale,
               s.Scadenza, s.ArrivoIl, s.FonteArrivo, s.NomeFile, s.Protocollo, s.StatoPagamento, ISNULL(s.RegistrataMatrix, 0), s.MatrixLettoIl,
               s.CopiaLeggibile, s.DataPagamento, s.StatoFattura, s.FatturaAperta, @IdGiro
        FROM #F s WHERE NOT EXISTS (SELECT 1 FROM fatture.Fatture t WHERE t.Chiave = s.Chiave);
        SET @Nuove = @@ROWCOUNT;
    COMMIT TRANSACTION;
    SELECT N'scritte' AS Esito, (SELECT COUNT(*) FROM #F) AS Ricevute, @Nuove AS Nuove, @Cambiate AS Cambiate;
END;
GO
-- Righe con la proposta del giro: stesso modo delle testate. La commessa proposta deve essere un
-- codice principale dell'elenco (o vuota). La terna fase-attivita-lavorazione proposta NON si
-- blocca qui: il colore e il motivo dicono se e' buona; la blocca solo la decisione.
CREATE OR ALTER PROCEDURE fatture.ScriviRigheFatture @IdGiro int = NULL, @Json nvarchar(max)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF ISJSON(@Json) <> 1 THROW 52041, N'ScriviRigheFatture: il testo non e'' JSON valido.', 1;
    IF @IdGiro IS NOT NULL AND NOT EXISTS (SELECT 1 FROM fatture.GiriCodifica WHERE IdGiro = @IdGiro) THROW 52042, N'ScriviRigheFatture: il giro non c''e''.', 1;
    SELECT * INTO #R FROM OPENJSON(@Json) WITH (
        Chiave nvarchar(4000), NumeroLinea int, Descrizione nvarchar(4000), Quantita decimal(14,4), UM nvarchar(4000), Importo decimal(14,2),
        Commessa nvarchar(4000), Fase nvarchar(4000), Attivita nvarchar(4000), Lavorazione nvarchar(4000), FonteProposta nvarchar(4000),
        Colore nvarchar(4000), Motivo nvarchar(4000));
    IF EXISTS (SELECT Chiave, NumeroLinea FROM #R GROUP BY Chiave, NumeroLinea HAVING COUNT(*) > 1)
        THROW 52043, N'ScriviRigheFatture: la stessa riga due volte.', 1;
    IF EXISTS (SELECT 1 FROM #R s WHERE NOT EXISTS (SELECT 1 FROM fatture.Fatture f WHERE f.Chiave = s.Chiave))
        THROW 52044, N'ScriviRigheFatture: una riga di una fattura che non c''e'' (scrivere prima la testata).', 1;
    IF EXISTS (SELECT 1 FROM #R s WHERE s.Commessa IS NOT NULL
               AND NOT EXISTS (SELECT 1 FROM gruppo.Commesse c WHERE c.Codice = s.Commessa AND c.AltroNomeDi IS NULL))
        THROW 52045, N'ScriviRigheFatture: commessa proposta non nell''elenco (o e'' un altro nome).', 1;
    DECLARE @Nuove int, @Cambiate int;
    BEGIN TRANSACTION;
        UPDATE t SET Descrizione = s.Descrizione, Quantita = s.Quantita, UM = s.UM, Importo = s.Importo, Commessa = s.Commessa, Fase = s.Fase,
                     Attivita = s.Attivita, Lavorazione = s.Lavorazione, FonteProposta = s.FonteProposta, Colore = s.Colore, Motivo = s.Motivo,
                     UltimoGiro = ISNULL(@IdGiro, t.UltimoGiro), AggiornataIl = SYSUTCDATETIME()
        FROM fatture.RigheFatture t JOIN #R s ON s.Chiave = t.Chiave AND s.NumeroLinea = t.NumeroLinea
        WHERE EXISTS (SELECT t.Descrizione, t.Quantita, t.UM, t.Importo, t.Commessa, t.Fase, t.Attivita, t.Lavorazione, t.FonteProposta, t.Colore, t.Motivo
                      EXCEPT
                      SELECT s.Descrizione, s.Quantita, s.UM, s.Importo, s.Commessa, s.Fase, s.Attivita, s.Lavorazione, s.FonteProposta, s.Colore, s.Motivo);
        SET @Cambiate = @@ROWCOUNT;
        INSERT INTO fatture.RigheFatture (Chiave, NumeroLinea, Descrizione, Quantita, UM, Importo, Commessa, Fase, Attivita, Lavorazione,
                                          FonteProposta, Colore, Motivo, UltimoGiro)
        SELECT s.Chiave, s.NumeroLinea, s.Descrizione, s.Quantita, s.UM, s.Importo, s.Commessa, s.Fase, s.Attivita, s.Lavorazione,
               s.FonteProposta, s.Colore, s.Motivo, @IdGiro
        FROM #R s WHERE NOT EXISTS (SELECT 1 FROM fatture.RigheFatture t WHERE t.Chiave = s.Chiave AND t.NumeroLinea = s.NumeroLinea);
        SET @Nuove = @@ROWCOUNT;
    COMMIT TRANSACTION;
    SELECT N'scritte' AS Esito, (SELECT COUNT(*) FROM #R) AS Ricevute, @Nuove AS Nuove, @Cambiate AS Cambiate;
END;
GO
-- La coda di un giro aperto: un array JSON (Chiave, Famiglia, Blocco, MotivoBlocco, DaGuardare, NotaDaGuardare).
-- Le fatture devono gia' esserci. I codici di DaGuardare sono un elenco chiuso.
CREATE OR ALTER PROCEDURE fatture.ScriviCoda @IdGiro int, @Json nvarchar(max)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF ISJSON(@Json) <> 1 THROW 52051, N'ScriviCoda: il testo non e'' JSON valido.', 1;
    IF NOT EXISTS (SELECT 1 FROM fatture.GiriCodifica WHERE IdGiro = @IdGiro AND ChiusoIl IS NULL)
        THROW 52052, N'ScriviCoda: il giro non c''e'' o e'' gia'' chiuso.', 1;
    SELECT * INTO #Q FROM OPENJSON(@Json) WITH (
        Chiave nvarchar(4000), Famiglia nvarchar(4000), Blocco nvarchar(4000), MotivoBlocco nvarchar(4000),
        DaGuardare nvarchar(4000), NotaDaGuardare nvarchar(4000));
    IF EXISTS (SELECT Chiave FROM #Q GROUP BY Chiave HAVING COUNT(*) > 1) THROW 52053, N'ScriviCoda: la stessa fattura due volte.', 1;
    IF EXISTS (SELECT 1 FROM #Q s WHERE NOT EXISTS (SELECT 1 FROM fatture.Fatture f WHERE f.Chiave = s.Chiave))
        THROW 52054, N'ScriviCoda: una fattura che non c''e'' (scrivere prima la testata).', 1;
    IF EXISTS (SELECT 1 FROM #Q s CROSS APPLY STRING_SPLIT(s.DaGuardare, N',') x
               WHERE LTRIM(RTRIM(x.value)) NOT IN (N'PagataSenzaAutorizzazione', N'SalNonRiscontrato', N'CorrezioneContabilita'))
        THROW 52055, N'ScriviCoda: un motivo da guardare fuori elenco (PagataSenzaAutorizzazione, SalNonRiscontrato, CorrezioneContabilita).', 1;
    DECLARE @Nuove int, @Cambiate int;
    BEGIN TRANSACTION;
        UPDATE t SET Famiglia = s.Famiglia, Blocco = s.Blocco, MotivoBlocco = s.MotivoBlocco, DaGuardare = s.DaGuardare,
                     NotaDaGuardare = s.NotaDaGuardare, AggiornataIl = SYSUTCDATETIME()
        FROM fatture.CodaGiro t JOIN #Q s ON s.Chiave = t.Chiave AND t.IdGiro = @IdGiro
        WHERE EXISTS (SELECT t.Famiglia, t.Blocco, t.MotivoBlocco, t.DaGuardare, t.NotaDaGuardare
                      EXCEPT SELECT s.Famiglia, s.Blocco, s.MotivoBlocco, s.DaGuardare, s.NotaDaGuardare);
        SET @Cambiate = @@ROWCOUNT;
        INSERT INTO fatture.CodaGiro (IdGiro, Chiave, Famiglia, Blocco, MotivoBlocco, DaGuardare, NotaDaGuardare)
        SELECT @IdGiro, s.Chiave, s.Famiglia, s.Blocco, s.MotivoBlocco, s.DaGuardare, s.NotaDaGuardare
        FROM #Q s WHERE NOT EXISTS (SELECT 1 FROM fatture.CodaGiro t WHERE t.IdGiro = @IdGiro AND t.Chiave = s.Chiave);
        SET @Nuove = @@ROWCOUNT;
        UPDATE fatture.GiriCodifica SET AggiornatoIl = SYSUTCDATETIME() WHERE IdGiro = @IdGiro;
    COMMIT TRANSACTION;
    SELECT N'scritte' AS Esito, (SELECT COUNT(*) FROM #Q) AS Ricevute, @Nuove AS Nuove, @Cambiate AS Cambiate;
END;
GO
-- Il recepimento: una volta sola per decisione. Lo stesso esito rilanciato non cambia niente;
-- un esito diverso per una decisione gia' recepita si ferma (la correzione e' una decisione nuova).
CREATE OR ALTER PROCEDURE fatture.RegistraRecepimento
    @IdEvento nvarchar(max), @Esito nvarchar(max), @MotivoRifiuto nvarchar(max) = NULL, @IdCodifica nvarchar(max) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @Id uniqueidentifier = TRY_CONVERT(uniqueidentifier, @IdEvento);
    IF @Id IS NULL OR NOT EXISTS (SELECT 1 FROM fatture.DecisioniApp WHERE IdEvento = @Id)
        THROW 52061, N'RegistraRecepimento: la decisione non c''e''.', 1;
    IF EXISTS (SELECT 1 FROM fatture.Recepimenti WHERE IdEvento = @Id AND Esito <> @Esito)
        THROW 52062, N'RegistraRecepimento: la decisione e'' gia'' recepita con un altro esito.', 1;
    IF NOT EXISTS (SELECT 1 FROM fatture.Recepimenti WHERE IdEvento = @Id)
        INSERT INTO fatture.Recepimenti (IdEvento, Esito, MotivoRifiuto, IdCodifica) VALUES (@Id, @Esito, @MotivoRifiuto, @IdCodifica);
    SELECT * FROM fatture.VistaDecisioni WHERE IdEvento = @Id;
END;
GO
CREATE OR ALTER PROCEDURE fatture.ScriviEsitoRichiesta @IdRichiesta nvarchar(max), @Stato nvarchar(max), @Esito nvarchar(max) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @Id uniqueidentifier = TRY_CONVERT(uniqueidentifier, @IdRichiesta);
    IF @Id IS NULL OR NOT EXISTS (SELECT 1 FROM fatture.RichiesteGiro WHERE IdRichiesta = @Id)
        THROW 52071, N'ScriviEsitoRichiesta: la richiesta non c''e''.', 1;
    IF EXISTS (SELECT 1 FROM fatture.VistaRichieste WHERE IdRichiesta = @Id AND Stato IN (N'Fatta', N'Rifiutata'))
        THROW 52072, N'ScriviEsitoRichiesta: la richiesta e'' gia'' chiusa.', 1;
    INSERT INTO fatture.EsitiRichieste (IdRichiesta, Stato, Esito) VALUES (@Id, @Stato, @Esito);
    SELECT * FROM fatture.VistaRichieste WHERE IdRichiesta = @Id;
END;
GO

-- 14. Tre ruoli, al minimo. Nessun INSERT, UPDATE o DELETE diretto; nessun permesso sullo schema intero.
--     fatture_app     : le funzioni dell'app. Leggono le viste; scrivono SOLO decisioni e richieste.
--     fatture_giro    : il giro delle Fatture (PC 24/7). Legge tutto; scrive con le sue procedure.
--     fatture_lettura : chi legge e basta (altri giri, copia giornaliera su L:).
IF DATABASE_PRINCIPAL_ID('fatture_app')     IS NULL CREATE ROLE fatture_app;
IF DATABASE_PRINCIPAL_ID('fatture_giro')    IS NULL CREATE ROLE fatture_giro;
IF DATABASE_PRINCIPAL_ID('fatture_lettura') IS NULL CREATE ROLE fatture_lettura;
GO
GRANT SELECT ON fatture.GiriCodifica   TO fatture_app;
GRANT SELECT ON fatture.VistaCommesse  TO fatture_app;
GRANT SELECT ON fatture.VistaCoda      TO fatture_app;
GRANT SELECT ON fatture.VistaRigheGiro TO fatture_app;
GRANT SELECT ON fatture.VistaDecisioni TO fatture_app;
GRANT SELECT ON fatture.VistaRichieste TO fatture_app;
GRANT SELECT ON fatture.VistaDaPagare  TO fatture_app;
GRANT EXECUTE ON fatture.ScriviDecisione TO fatture_app;
GRANT EXECUTE ON fatture.ScriviRichiesta TO fatture_app;
GRANT SELECT ON fatture.VistaFasiAmmesse TO fatture_app;
GO
GRANT SELECT ON fatture.GiriCodifica   TO fatture_giro;
GRANT SELECT ON fatture.Fatture        TO fatture_giro;
GRANT SELECT ON fatture.RigheFatture   TO fatture_giro;
GRANT SELECT ON fatture.CodaGiro       TO fatture_giro;
GRANT SELECT ON fatture.DecisioniApp   TO fatture_giro;
GRANT SELECT ON fatture.Recepimenti    TO fatture_giro;
GRANT SELECT ON fatture.RichiesteGiro  TO fatture_giro;
GRANT SELECT ON fatture.EsitiRichieste TO fatture_giro;
GRANT SELECT ON fatture.VistaCommesse  TO fatture_giro;
GRANT SELECT ON fatture.VistaCoda      TO fatture_giro;
GRANT SELECT ON fatture.VistaRigheGiro TO fatture_giro;
GRANT SELECT ON fatture.VistaDecisioni TO fatture_giro;
GRANT SELECT ON fatture.VistaRichieste TO fatture_giro;
GRANT SELECT ON fatture.VistaDaPagare  TO fatture_giro;
GRANT SELECT ON fatture.VistaFasiAmmesse     TO fatture_giro;
GRANT SELECT ON fatture.FasiPerTipoCommessa  TO fatture_giro;
GRANT EXECUTE ON fatture.ApriGiro             TO fatture_giro;
GRANT EXECUTE ON fatture.ChiudiGiro           TO fatture_giro;
GRANT EXECUTE ON fatture.ScriviFatture        TO fatture_giro;
GRANT EXECUTE ON fatture.ScriviRigheFatture   TO fatture_giro;
GRANT EXECUTE ON fatture.ScriviCoda           TO fatture_giro;
GRANT EXECUTE ON fatture.RegistraRecepimento  TO fatture_giro;
GRANT EXECUTE ON fatture.ScriviEsitoRichiesta TO fatture_giro;
GO
GRANT SELECT ON fatture.GiriCodifica   TO fatture_lettura;
GRANT SELECT ON fatture.Fatture        TO fatture_lettura;
GRANT SELECT ON fatture.RigheFatture   TO fatture_lettura;
GRANT SELECT ON fatture.CodaGiro       TO fatture_lettura;
GRANT SELECT ON fatture.DecisioniApp   TO fatture_lettura;
GRANT SELECT ON fatture.Recepimenti    TO fatture_lettura;
GRANT SELECT ON fatture.RichiesteGiro  TO fatture_lettura;
GRANT SELECT ON fatture.EsitiRichieste TO fatture_lettura;
GRANT SELECT ON fatture.VistaCommesse  TO fatture_lettura;
GRANT SELECT ON fatture.VistaDaPagare  TO fatture_lettura;
GRANT SELECT ON fatture.VistaFasiAmmesse     TO fatture_lettura;
GRANT SELECT ON fatture.FasiPerTipoCommessa  TO fatture_lettura;
GO
-- I tre ruoli leggono le commesse dello schema comune (ruolo gruppo_lettura di GruppoDatabase.sql); nessuno le scrive.
ALTER ROLE gruppo_lettura ADD MEMBER fatture_app;
ALTER ROLE gruppo_lettura ADD MEMBER fatture_giro;
ALTER ROLE gruppo_lettura ADD MEMBER fatture_lettura;
GO

-- 15. Riscontro (sola lettura). Atteso dopo il primo lancio (versione del 19/12/2026): tabelle 9, viste 7, procedure 9,
--     permessi 10 + 23 + 12 = 45, scritture dirette ai ruoli 0, membri fatture di gruppo_lettura 3.
--     COLLATE DATABASE_DEFAULT su ogni testo delle UNION con viste di sistema (errore 451).
SELECT N'tabelle' COLLATE DATABASE_DEFAULT AS cosa, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT AS valore
FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'fatture' AND TABLE_TYPE = 'BASE TABLE'
UNION ALL
SELECT N'viste' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'fatture' AND TABLE_TYPE = 'VIEW'
UNION ALL
SELECT N'procedure' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM sys.procedures WHERE SCHEMA_NAME(schema_id) = 'fatture'
UNION ALL
SELECT N'permessi ' COLLATE DATABASE_DEFAULT + pr.name COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id
WHERE pr.name IN ('fatture_app', 'fatture_giro', 'fatture_lettura') GROUP BY pr.name
UNION ALL
SELECT N'scritture dirette ai ruoli' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id
WHERE pr.name LIKE 'fatture[_]%' AND p.permission_name IN ('DELETE', 'INSERT', 'UPDATE', 'ALTER', 'CONTROL')
UNION ALL
SELECT N'membri fatture di gruppo_lettura' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT
FROM sys.database_role_members x JOIN sys.database_principals r ON r.principal_id = x.role_principal_id
JOIN sys.database_principals m ON m.principal_id = x.member_principal_id
WHERE r.name = 'gruppo_lettura' AND m.name LIKE 'fatture[_]%'
UNION ALL
SELECT N'righe Fatture' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM fatture.Fatture
UNION ALL
SELECT N'righe DecisioniApp' COLLATE DATABASE_DEFAULT, CAST(COUNT(*) AS nvarchar(20)) COLLATE DATABASE_DEFAULT FROM fatture.DecisioniApp;
