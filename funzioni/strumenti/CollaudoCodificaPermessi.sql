-- Collaudo dei permessi di CodificaOriginale.sql: le procedure lanciate da chi ha SOLO il ruolo, non da dbo.
-- Prova soprattutto il codice LAV preso dalla sequenza da un membro di codifica_bozza (NEXT VALUE FOR dentro
-- la procedura, catena di proprieta') e le scritture sulle tabelle temporali fatte dalla pubblicazione.
-- Solo ASCII, dati inventati.
-- SOLO su un database di PROVA, DOPO CollaudoCodificaOriginale.sql: originale 'database', una versione
-- pubblicata dal database, nessuna bozza aperta; altrimenti si ferma (59001).
-- Come funziona: crea tre utenti SENZA login (nessuno puo' entrare con loro), li mette nei ruoli, e chi lancia
-- il file (dbo) li impersona con EXECUTE AS USER e torna se stesso con REVERT. In fondo li toglie dai ruoli e
-- li elimina. La bozza aperta per la prova si annulla: resta una versione 'annullata' in piu' e un numero
-- della sequenza consumato.
-- Chi esegue si registra con ORIGINAL_LOGIN(): anche dentro EXECUTE AS resta chi si e' collegato davvero.
-- Tre pezzi (GO), sulla stessa connessione: prove, tabella degli esiti, totale. Atteso: 17 OK, 0 KO.
SET NOCOUNT ON;
IF NOT EXISTS (SELECT 1 FROM codifica.Stato WHERE Originale = 'database')
   OR EXISTS (SELECT 1 FROM codifica.Versioni WHERE Stato = 'bozza')
   OR NOT EXISTS (SELECT 1 FROM codifica.Versioni WHERE Origine = 'database' AND Stato = 'pubblicata')
    THROW 59001, N'Collaudo permessi: solo su un database di prova dopo CollaudoCodificaOriginale.sql (originale database, una versione pubblicata, nessuna bozza).', 1;
IF DATABASE_PRINCIPAL_ID('collaudo_bozza') IS NOT NULL OR DATABASE_PRINCIPAL_ID('collaudo_lettura') IS NOT NULL
   OR DATABASE_PRINCIPAL_ID('collaudo_pubblica') IS NOT NULL
    THROW 59002, N'Collaudo permessi: gli utenti di collaudo ci sono gia'' (un lancio interrotto?): vanno tolti prima.', 1;

CREATE USER collaudo_bozza WITHOUT LOGIN;
CREATE USER collaudo_lettura WITHOUT LOGIN;
CREATE USER collaudo_pubblica WITHOUT LOGIN;
ALTER ROLE codifica_bozza ADD MEMBER collaudo_bozza;
ALTER ROLE codifica_lettura ADD MEMBER collaudo_lettura;
ALTER ROLE codifica_pubblica ADD MEMBER collaudo_pubblica;

CREATE TABLE #P (N int IDENTITY(1,1), Prova nvarchar(200), Atteso int, Avuto int);
DECLARE @n int, @x bigint, @c int, @Seq bigint, @V int,
        @PrimaMax int = (SELECT MAX(CAST(SUBSTRING(Codice, 4, 5) AS int)) FROM codifica.Lavorazioni);

-- 1. codifica_bozza
EXECUTE AS USER = N'collaudo_bozza';
BEGIN TRY EXEC codifica.ApriVersione N'collaudo permessi', N'collaudo'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH;
REVERT; INSERT #P VALUES (N'bozza: ApriVersione', 0, @n);

EXECUTE AS USER = N'collaudo_bozza';
BEGIN TRY EXEC codifica.AggiungiLavorazione N'["Fase uno"]', N'Getto', N'Collaudo permessi', N'cad.', N'Posa', N'P'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH;
REVERT; INSERT #P VALUES (N'bozza: AggiungiLavorazione (NEXT VALUE FOR nella procedura)', 0, @n);

SELECT @Seq = CAST(current_value AS bigint) FROM sys.sequences WHERE object_id = OBJECT_ID('codifica.ProssimaLavorazione');
INSERT #P SELECT N'il codice nuovo viene dalla sequenza ed e'' oltre i codici di prima', 0,
    CASE WHEN @Seq > @PrimaMax AND EXISTS (SELECT 1 FROM codifica.Modifiche m JOIN codifica.Versioni v ON v.ID = m.VersioneID
                                           WHERE v.Stato = 'bozza' AND m.Tipo = 'AggiungiLavorazione'
                                             AND JSON_VALUE(m.Dati, '$.codice') = 'LAV' + RIGHT('00000' + CAST(@Seq AS varchar(5)), 5)) THEN 0 ELSE -1 END;

INSERT #P SELECT N'chi esegue resta chi si e'' collegato (ORIGINAL_LOGIN), non l''utente impersonato', 0,
    CASE WHEN EXISTS (SELECT 1 FROM codifica.Versioni WHERE Stato = 'bozza' AND ApertaDa = ORIGINAL_LOGIN())
          AND EXISTS (SELECT 1 FROM codifica.Modifiche m JOIN codifica.Versioni v ON v.ID = m.VersioneID WHERE v.Stato = 'bozza' AND m.EseguitaDa = ORIGINAL_LOGIN()) THEN 0 ELSE -1 END;

EXECUTE AS USER = N'collaudo_bozza';
BEGIN TRY EXEC codifica.ProvaVersione 'avvisa'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH;
REVERT; INSERT #P VALUES (N'bozza: ProvaVersione (rigioca la bozza sulle tabelle temporali)', 0, @n);

EXECUTE AS USER = N'collaudo_bozza';
BEGIN TRY SET @x = NEXT VALUE FOR codifica.ProssimaLavorazione; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH;
REVERT; INSERT #P VALUES (N'bozza: la sequenza fuori dalla procedura e'' negata', 229, @n);

EXECUTE AS USER = N'collaudo_bozza';
BEGIN TRY UPDATE codifica.Lavorazioni SET Nome = Nome WHERE 1 = 0; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH;
REVERT; INSERT #P VALUES (N'bozza: scrittura diretta su Lavorazioni negata', 229, @n);

EXECUTE AS USER = N'collaudo_bozza';
BEGIN TRY SELECT @c = COUNT(*) FROM codifica.LavorazioniStoria; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH;
REVERT; INSERT #P VALUES (N'bozza: la storia non la legge', 229, @n);

EXECUTE AS USER = N'collaudo_bozza';
BEGIN TRY EXEC codifica.PubblicaVersione 'avvisa', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH;
REVERT; INSERT #P VALUES (N'bozza: PubblicaVersione negata', 229, @n);

-- 2. codifica_lettura
EXECUTE AS USER = N'collaudo_lettura';
BEGIN TRY SELECT @c = COUNT(*) FROM codifica.LavorazioniStoria; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH;
REVERT; INSERT #P VALUES (N'lettura: legge la storia', 0, @n);

EXECUTE AS USER = N'collaudo_lettura';
BEGIN TRY EXEC codifica.ProvaVersione 'avvisa'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH;
REVERT; INSERT #P VALUES (N'lettura: le procedure di bozza negate', 229, @n);

-- 3. codifica_pubblica
EXECUTE AS USER = N'collaudo_pubblica';
BEGIN TRY EXEC codifica.PubblicaVersione 'avvisa', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH;
REVERT; INSERT #P VALUES (N'pubblica: PubblicaVersione in prova (scrive sulle temporali e annulla)', 0, @n);

INSERT #P SELECT N'pubblica: la prova non ha pubblicato', 0,
    CASE WHEN EXISTS (SELECT 1 FROM codifica.Versioni WHERE Stato = 'bozza')
          AND NOT EXISTS (SELECT 1 FROM codifica.Lavorazioni WHERE Nome = N'Collaudo permessi') THEN 0 ELSE -1 END;

EXECUTE AS USER = N'collaudo_pubblica';
BEGIN TRY DELETE FROM codifica.Modifiche WHERE 1 = 0; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH;
REVERT; INSERT #P VALUES (N'pubblica: cancellazione diretta negata', 229, @n);

SET @V = (SELECT ID FROM codifica.Versioni WHERE Stato = 'bozza');
EXECUTE AS USER = N'collaudo_pubblica';
BEGIN TRY EXEC codifica.AnnullaVersione; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH;
REVERT; INSERT #P VALUES (N'pubblica: AnnullaVersione', 0, @n);

INSERT #P SELECT N'fine: nessuna bozza, la versione di prova annullata con 1 modifica', 0,
    CASE WHEN NOT EXISTS (SELECT 1 FROM codifica.Versioni WHERE Stato = 'bozza')
          AND EXISTS (SELECT 1 FROM codifica.Versioni WHERE ID = @V AND Stato = 'annullata')
          AND (SELECT COUNT(*) FROM codifica.Modifiche WHERE VersioneID = @V) = 1 THEN 0 ELSE -1 END;

-- 4. Pulizia: gli utenti di collaudo escono dai ruoli e si eliminano.
ALTER ROLE codifica_bozza DROP MEMBER collaudo_bozza;
ALTER ROLE codifica_lettura DROP MEMBER collaudo_lettura;
ALTER ROLE codifica_pubblica DROP MEMBER collaudo_pubblica;
DROP USER collaudo_bozza;
DROP USER collaudo_lettura;
DROP USER collaudo_pubblica;
INSERT #P SELECT N'utenti di collaudo tolti', 0,
    CASE WHEN DATABASE_PRINCIPAL_ID('collaudo_bozza') IS NULL AND DATABASE_PRINCIPAL_ID('collaudo_lettura') IS NULL
          AND DATABASE_PRINCIPAL_ID('collaudo_pubblica') IS NULL THEN 0 ELSE -1 END;

GO
SELECT N, Prova, Atteso, Avuto, CASE WHEN Atteso = Avuto THEN N'OK' ELSE N'KO' END AS Esito FROM #P ORDER BY N;
GO
SELECT SUM(CASE WHEN Atteso = Avuto THEN 1 ELSE 0 END) AS OK, SUM(CASE WHEN Atteso <> Avuto THEN 1 ELSE 0 END) AS KO FROM #P;
