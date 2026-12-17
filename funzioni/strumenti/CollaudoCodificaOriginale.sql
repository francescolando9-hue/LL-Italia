-- Collaudo delle procedure di CodificaOriginale.sql: un rosso voluto per ogni regola e il giro intero
-- (carico dai file, passaggio, bozza, prova, pubblicazione, esportazione registrata). Solo ASCII, dati
-- inventati. SOLO su un database di PROVA VUOTO, dopo CodificaDatabase.sql e CodificaOriginale.sql:
-- se in codifica.Caricamenti c'e' gia' una riga si ferma (59000). I dati inventati restano (niente
-- DELETE): per rilanciarlo serve un database di prova nuovo.
-- Tre pezzi (GO), sulla stessa connessione: il primo fa le prove e scrive gli esiti in #E; il secondo mostra
-- la tabella degli esiti (atteso, avuto, OK o KO); il terzo il totale. Lo script dei comandi SQL stampa solo il
-- primo insieme di risultati di ogni pezzo: per questo gli esiti stanno in pezzi a parte. Atteso: tutte OK.
SET NOCOUNT ON;
IF EXISTS (SELECT 1 FROM codifica.Caricamenti) OR NOT EXISTS (SELECT 1 FROM codifica.Stato WHERE Originale = 'file')
    THROW 59000, N'Collaudo: solo su un database di prova vuoto (Caricamenti vuota, originale file).', 1;

CREATE TABLE #E (N int IDENTITY(1,1), Prova nvarchar(200), Atteso int, Avuto int);
DECLARE @n int, @A64 char(64) = REPLICATE('a', 64), @B64 char(64) = REPLICATE('b', 64),
        @F1 char(64) = REPLICATE('1', 64), @L2 char(64) = REPLICATE('2', 64), @X int;
DECLARE @JF nvarchar(max) = N'{"versione":"2099-01-01.1","impronta":"' + @A64 + N'","descrizione":"Prova","fasi":[
 {"nome":"Fase uno","ambito":"cantiere","inUso":true,"attivita":[{"nome":"Getto","inUso":true,"origine":"P"},{"nome":"Scavo","inUso":true,"origine":"P"}]},
 {"nome":"Fase due","ambito":"urbanizzazione","inUso":true,"attivita":[{"nome":"Getto","inUso":true,"origine":"P"},{"nome":"Rete","inUso":true,"origine":"P"}]},
 {"nome":"Vuota","ambito":"generale","inUso":true,"attivita":[]}],
 "mappaElencoPrecedente":[{"da":"X","regole":[],"altrimenti":"Y","revisione":"r","nota":"n"}]}';
DECLARE @JL nvarchar(max) = N'{"versione":"2099-01-01.2","impronta":"' + @B64 + N'","descrizione":"Prova lavorazioni",
 "basatoSu":{"file":"FasiAttivita.json","versione":"2099-01-01.1","impronta":"' + @A64 + N'"},"lavorazioni":[
 {"codice":"LAV00001","fasi":["Fase uno","Fase due"],"attivita":"Getto","nome":"Getto pieno","um":"cad.","tipo":"Lavorazione","origine":"P","inUso":true},
 {"codice":"LAV00002","fasi":["Fase uno"],"attivita":"Scavo","nome":"Scavo","um":"Kg","tipo":"Posa","origine":"P","inUso":true},
 {"codice":"LAV00003","fasi":["Fase uno"],"attivita":"Getto","nome":"Getto vecchio","um":"mq","tipo":"Posa","origine":"P","inUso":false,"sostituitaDa":"LAV00001"}]}';

-- 1. Carico dai file (verde): il carico accetta unita' fuori elenco (Kg, mq), le conta il passaggio.
EXEC codifica.CaricaFasiAttivita @JF, @F1;
EXEC codifica.CaricaLavorazioni @JL, @L2;
INSERT INTO #E (Prova, Atteso, Avuto) SELECT N'carico: 3 fasi, 4 attivita (coppie fase-nome), 3 lavorazioni, 4 legami', 0,
    CASE WHEN (SELECT COUNT(*) FROM codifica.Fasi) = 3 AND (SELECT COUNT(*) FROM codifica.Attivita) = 4
          AND (SELECT COUNT(*) FROM codifica.Lavorazioni) = 3 AND (SELECT COUNT(*) FROM codifica.LavorazioniFasi) = 4 THEN 0 ELSE -1 END;

INSERT INTO #E (Prova, Atteso, Avuto) SELECT N'unita fuori elenco dopo il carico: 2 lavorazioni, 1 in uso', 0,
    CASE WHEN (SELECT COUNT(*) FROM codifica.Lavorazioni l WHERE NOT EXISTS (SELECT 1 FROM codifica.UnitaMisura u WHERE u.UM = l.UM COLLATE Latin1_General_100_BIN2 AND u.InUso = 1)) = 2
          AND (SELECT COUNT(*) FROM codifica.Lavorazioni l WHERE l.InUso = 1 AND NOT EXISTS (SELECT 1 FROM codifica.UnitaMisura u WHERE u.UM = l.UM COLLATE Latin1_General_100_BIN2 AND u.InUso = 1)) = 1 THEN 0 ELSE -1 END;

-- 2. Prima del passaggio
BEGIN TRY EXEC codifica.ApriVersione N'm', N'd'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'ApriVersione con originale file', 51092, @n);
BEGIN TRY EXEC codifica.AggiungiFase N'X', N'cantiere'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'AggiungiFase con originale file', 51092, @n);
BEGIN TRY EXEC codifica.RegistraEsportazione @A64, @B64, @F1, @L2; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'RegistraEsportazione senza versioni', 51111, @n);
BEGIN TRY EXEC codifica.CambiaOriginale 'database'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'CambiaOriginale senza esportazione', 51211, @n);
BEGIN TRY EXEC codifica.CambiaOriginale 'altro'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'CambiaOriginale fuori elenco', 51210, @n);
BEGIN TRY EXEC codifica.PreparaPassaggio N'non json', @JL, N'd'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'PreparaPassaggio con testo non JSON', 51202, @n);
BEGIN TRY EXEC codifica.PreparaPassaggio @JF, @JL, N''; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'PreparaPassaggio senza decisione', 51204, @n);
DECLARE @JFaltro nvarchar(max) = REPLACE(@JF, @A64, REPLICATE('c', 64));
BEGIN TRY EXEC codifica.PreparaPassaggio @JFaltro, @JL, N'd'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'PreparaPassaggio con un master non caricato', 51203, @n);

-- 3. Passaggio (verde) e suoi rossi
BEGIN TRY EXEC codifica.PreparaPassaggio @JF, @JL, N'collaudo'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'PreparaPassaggio', 0, @n);
INSERT INTO #E (Prova, Atteso, Avuto) SELECT N'testi 4, unita 10 (elenco chiuso), una versione d''origine', 0,
    CASE WHEN (SELECT COUNT(*) FROM codifica.Testi) = 4 AND (SELECT COUNT(*) FROM codifica.UnitaMisura) = 10
          AND (SELECT COUNT(*) FROM codifica.Versioni WHERE Origine = 'file' AND Stato = 'pubblicata') = 1 THEN 0 ELSE -1 END;
BEGIN TRY EXEC codifica.PreparaPassaggio @JF, @JL, N'collaudo'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'PreparaPassaggio due volte', 51201, @n);
BEGIN TRY EXEC codifica.RegistraEsportazione 'XYZ', @B64, @F1, @L2; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'RegistraEsportazione con impronta fuori forma', 51110, @n);
BEGIN TRY EXEC codifica.RegistraEsportazione @B64, @B64, @F1, @L2; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'RegistraEsportazione con impronte di un altro master', 51113, @n);
BEGIN TRY EXEC codifica.RegistraEsportazione @A64, @B64, @F1, @F1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'RegistraEsportazione con byte diversi (sha sbagliato)', 0, @n);
BEGIN TRY EXEC codifica.CambiaOriginale 'database'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'CambiaOriginale con esportazione diversa dai file', 51211, @n);
-- La registrazione e' una sola per versione: quella sbagliata qui sopra blocca anche la giusta.
BEGIN TRY EXEC codifica.RegistraEsportazione @A64, @B64, @F1, @L2; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'RegistraEsportazione dopo una diversa', 51112, @n);
-- (nel giro vero CodificaPassaggio.ps1 registra solo un'esportazione identica ai file; qui la si rimette a mano)
UPDATE codifica.Versioni SET Sha256Fasi = NULL, Sha256Lavorazioni = NULL, EsportataIl = NULL WHERE Origine = 'file';
BEGIN TRY EXEC codifica.RegistraEsportazione @A64, @B64, @F1, @L2; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'RegistraEsportazione identica ai file', 0, @n);
BEGIN TRY EXEC codifica.RegistraEsportazione @A64, @B64, @F1, @L2; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'RegistraEsportazione ripetuta uguale: gia registrata', 0, @n);
BEGIN TRY EXEC codifica.CambiaOriginale 'database'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'CambiaOriginale database', 0, @n);
BEGIN TRY EXEC codifica.CaricaFasiAttivita @JF, @F1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'carico fasi rifiutato dopo il passaggio', 50020, @n);
BEGIN TRY EXEC codifica.CaricaLavorazioni @JL, @L2; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'carico lavorazioni rifiutato dopo il passaggio', 50120, @n);
BEGIN TRY EXEC codifica.PreparaPassaggio @JF, @JL, N'd'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'PreparaPassaggio dopo il passaggio', 51200, @n);

-- 4. Versione
BEGIN TRY EXEC codifica.AggiungiFase N'X', N'cantiere'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'AggiungiFase senza bozza', 51093, @n);
BEGIN TRY EXEC codifica.ApriVersione N'', N'd'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'ApriVersione senza motivo', 51094, @n);
BEGIN TRY EXEC codifica.ApriVersione N'collaudo', N'collaudo', N'per conto di prova'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'ApriVersione', 0, @n);
BEGIN TRY EXEC codifica.ApriVersione N'm', N'd'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'ApriVersione con una bozza aperta', 51095, @n);
BEGIN TRY EXEC codifica.ProvaVersione; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'ProvaVersione con la bozza vuota', 51101, @n);
BEGIN TRY BEGIN TRANSACTION; EXEC codifica.AggiungiFase N'X', N'cantiere'; COMMIT; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'modifica dentro una transazione aperta', 51091, @n);
BEGIN TRY EXEC codifica.ApplicaBozza 1, N'x', N'x'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'ApplicaBozza fuori da una transazione', 51090, @n);
BEGIN TRY EXEC codifica.ApplicaModifica 'Altro', N'{}', N'x', N'x'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'tipo di modifica non previsto', 51099, @n);

-- 5. Un rosso per regola (con @Prova = 1: niente registrato, nessun codice consumato)
BEGIN TRY EXEC codifica.AggiungiFase N' Spazio', N'cantiere', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'fase con spazi ai lati', 51001, @n);
BEGIN TRY EXEC codifica.AggiungiFase N'Nuova', N'altro', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'fase con ambito fuori elenco', 51002, @n);
BEGIN TRY EXEC codifica.AggiungiFase N'fase UNO', N'cantiere', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'fase uguale a meno delle maiuscole', 51003, @n);
BEGIN TRY EXEC codifica.AggiungiAttivita N'Inesistente', N'Nuova', N'P', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'attivita in una fase che non c''e''', 51004, @n);
BEGIN TRY EXEC codifica.AggiungiAttivita N'fase uno', N'Nuova', N'P', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'attivita in una fase scritta con altre maiuscole', 51004, @n);
BEGIN TRY EXEC codifica.AggiungiAttivita N'Fase uno', N'Nuova', NULL, 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'attivita senza origine', 51005, @n);
BEGIN TRY EXEC codifica.AggiungiAttivita N'Fase uno', N'getto', N'P', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'attivita uguale a meno delle maiuscole', 51006, @n);
BEGIN TRY BEGIN TRANSACTION; EXEC codifica.ApplicaModifica 'AggiungiLavorazione', N'{"codice":"LAV00001","fasi":["Fase uno"],"attivita":"Getto","nome":"Altro","um":"m3","tipo":"Posa","origine":"P"}', N'x', N'x'; ROLLBACK; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'lavorazione con un codice gia dato', 51007, @n);
BEGIN TRY EXEC codifica.AggiungiLavorazione N'["Fase uno"]', N'Getto', N'', N'cad.', N'Posa', N'P', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'lavorazione senza nome', 51008, @n);
BEGIN TRY EXEC codifica.AggiungiLavorazione N'["Fase uno"]', N'Getto', N'Nuova', N'mq', N'Posa', N'P', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'lavorazione con unita fuori elenco', 51009, @n);
BEGIN TRY EXEC codifica.AggiungiLavorazione N'["Fase uno"]', N'Getto', N'Nuova', N'KG', N'Posa', N'P', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'lavorazione con unita in altre maiuscole', 51009, @n);
BEGIN TRY EXEC codifica.AggiungiLavorazione N'["Fase uno"]', N'Getto', N'Nuova', N'', N'Posa', N'P', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'lavorazione con unita vuota', 51009, @n);
BEGIN TRY EXEC codifica.AggiungiLavorazione N'["Fase uno"]', N'Getto', N'Nuova', N'cad.', N'Nolo', N'P', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'lavorazione con tipo fuori elenco', 51010, @n);
BEGIN TRY EXEC codifica.AggiungiLavorazione N'[]', N'Getto', N'Nuova', N'cad.', N'Posa', N'P', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'lavorazione senza fasi', 51011, @n);
BEGIN TRY EXEC codifica.AggiungiLavorazione N'["Fase uno","Fase uno"]', N'Getto', N'Nuova', N'cad.', N'Posa', N'P', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'lavorazione con la stessa fase due volte', 51011, @n);
BEGIN TRY EXEC codifica.AggiungiLavorazione N'["Fase due"]', N'Scavo', N'Nuova', N'cad.', N'Posa', N'P', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'lavorazione su una coppia che non c''e''', 51012, @n);
BEGIN TRY EXEC codifica.AggiungiLavorazione N'["Fase uno"]', N'Scavo', N'scavo', N'cad.', N'Posa', N'P', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'lavorazione con lo stesso nome nella stessa attivita', 51013, @n);
BEGIN TRY EXEC codifica.AggiungiFaseALavorazione 'LAV09999', N'Fase uno', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'fase a una lavorazione che non c''e''', 51014, @n);
BEGIN TRY EXEC codifica.AggiungiFaseALavorazione 'LAV00002', N'Fase due', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'fase senza la coppia con l''attivita', 51012, @n);
BEGIN TRY EXEC codifica.AggiungiFaseALavorazione 'LAV00001', N'Fase uno', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'fase gia legata', 51015, @n);
BEGIN TRY EXEC codifica.TogliFaseDaLavorazione 'LAV00002', N'Fase due', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'togliere una fase non legata', 51016, @n);
BEGIN TRY EXEC codifica.TogliFaseDaLavorazione 'LAV00002', N'Fase uno', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'togliere l''ultima fase', 51017, @n);
BEGIN TRY EXEC codifica.SostituisciLavorazione 'LAV00001', 'LAV00001', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'sostituire con se stessa', 51018, @n);
BEGIN TRY EXEC codifica.SostituisciLavorazione 'LAV00002', 'LAV00003', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'sostituire con una spenta e sostituita', 51018, @n);
BEGIN TRY EXEC codifica.SostituisciLavorazione 'LAV00003', 'LAV00002', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'sostituire una gia sostituita', 51019, @n);
BEGIN TRY EXEC codifica.ImpostaInUso N'fase', 0, N'Inesistente', NULL, NULL, 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'spegnere una fase che non c''e''', 51020, @n);
BEGIN TRY EXEC codifica.ImpostaInUso N'fase', 0, N'Fase uno', NULL, NULL, 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'spegnere una fase con attivita in uso', 51021, @n);
BEGIN TRY EXEC codifica.ImpostaInUso N'attivita', 0, N'Fase uno', N'Getto', NULL, 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'spegnere un''attivita con lavorazioni in uso', 51022, @n);
BEGIN TRY EXEC codifica.ImpostaInUso N'lavorazione', 1, NULL, NULL, 'LAV00003', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'riaccendere una sostituita', 51024, @n);
BEGIN TRY EXEC codifica.ImpostaInUso N'lavorazione', 1, NULL, NULL, 'LAV00001', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'accendere una gia accesa', 51025, @n);
BEGIN TRY EXEC codifica.ImpostaInUso N'fase', NULL, N'Fase uno', NULL, NULL, 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'inUso mancante', 51026, @n);
BEGIN TRY EXEC codifica.ImpostaInUso N'altro', 1, NULL, NULL, 'LAV00001', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'oggetto fuori elenco', 51027, @n);
BEGIN TRY EXEC codifica.CorreggiLavorazioni N'[]', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'correzione con elenco vuoto', 51029, @n);
BEGIN TRY EXEC codifica.CorreggiLavorazioni N'[{"codice":"LAV00001","nome":"Altro"}]', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'correzione del nome', 51030, @n);
BEGIN TRY EXEC codifica.CorreggiLavorazione 'LAV00001', NULL, NULL, NULL, 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'correzione senza niente da correggere', 51028, @n);
BEGIN TRY EXEC codifica.CorreggiLavorazioni N'[{"codice":"LAV00001","um":"kg"},{"codice":"LAV00001","tipo":"Posa"}]', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'correzione con un codice due volte', 51031, @n);
BEGIN TRY EXEC codifica.CorreggiLavorazioni N'[{"codice":"LAV09999","um":"kg"}]', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'correzione di un codice che non c''e''', 51014, @n);
BEGIN TRY EXEC codifica.CorreggiLavorazione 'LAV00001', N'mq', NULL, NULL, 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'correzione con unita fuori elenco', 51009, @n);
BEGIN TRY EXEC codifica.CorreggiLavorazione 'LAV00001', NULL, N'Nolo', NULL, 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'correzione con tipo fuori elenco', 51010, @n);
BEGIN TRY EXEC codifica.CorreggiLavorazioni N'[{"codice":"LAV00001","origine":"12345678901234567890123456789012345678901"}]', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'correzione con origine oltre 40', 51032, @n);
BEGIN TRY EXEC codifica.CorreggiTesti 'fileFasi', N'Altro.json', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'correzione di un testo fuori elenco', 51033, @n);
BEGIN TRY EXEC codifica.CorreggiTesti 'descrizioneFasi', N'', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'testo vuoto', 51034, @n);
BEGIN TRY EXEC codifica.CorreggiTesti 'mappaElencoPrecedente', N'{"a":1}', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'mappa che non e'' un elenco', 51035, @n);
BEGIN TRY EXEC codifica.ImpostaUnitaMisura N' x', 1, 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'unita con spazi', 51040, @n);
BEGIN TRY EXEC codifica.ImpostaUnitaMisura N'', 1, 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'unita vuota', 51040, @n);
BEGIN TRY EXEC codifica.ImpostaUnitaMisura N'cad.', 0, 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'spegnere un''unita usata', 51041, @n);
BEGIN TRY EXEC codifica.ProvaVersione 'forse'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'prova con parametro fuori elenco', 51100, @n);
INSERT INTO #E (Prova, Atteso, Avuto) SELECT N'le prove non hanno registrato niente', 0, CASE WHEN (SELECT COUNT(*) FROM codifica.Modifiche) = 0 THEN 0 ELSE -1 END;

-- 6. Bozza vera: fase e attivita nuove, poi spente; la riaccensione dell'attivita a fase spenta e' rossa.
BEGIN TRY EXEC codifica.AggiungiFase N'Tre', N'generale'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'AggiungiFase Tre', 0, @n);
BEGIN TRY EXEC codifica.AggiungiAttivita N'Tre', N'Uno', N'P'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'AggiungiAttivita Tre | Uno', 0, @n);
BEGIN TRY EXEC codifica.ImpostaInUso N'attivita', 0, N'Tre', N'Uno'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'spegnere Tre | Uno', 0, @n);
BEGIN TRY EXEC codifica.ImpostaInUso N'fase', 0, N'Tre'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'spegnere Tre', 0, @n);
BEGIN TRY EXEC codifica.ImpostaInUso N'attivita', 1, N'Tre', N'Uno', NULL, 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'riaccendere un''attivita a fase spenta', 51023, @n);
-- Kg e' fuori elenco e in uso: si corregge nella bozza, altrimenti la pubblicazione si ferma comunque.
BEGIN TRY EXEC codifica.CorreggiLavorazioni N'[{"codice":"LAV00002","um":"kg"}]'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'CorreggiLavorazioni Kg -> kg', 0, @n);
-- Fase due | Rete non ha lavorazioni: la prova blocca, con 'avvisa' passa.
BEGIN TRY EXEC codifica.ProvaVersione; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'attivita senza lavorazioni: blocca', 51102, @n);
BEGIN TRY EXEC codifica.ProvaVersione 'avvisa'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'attivita senza lavorazioni: avvisa', 0, @n);
BEGIN TRY EXEC codifica.AggiungiLavorazione N'["Fase due"]', N'Rete', N'Rete nuova', N'cad.', N'Posa', N'P', 0, N'per conto di prova'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'AggiungiLavorazione Rete nuova', 0, @n);
INSERT INTO #E (Prova, Atteso, Avuto) SELECT N'il codice dato dalla sequenza e'' LAV00004', 0,
    CASE WHEN EXISTS (SELECT 1 FROM codifica.Modifiche WHERE Tipo = 'AggiungiLavorazione' AND JSON_VALUE(Dati, '$.codice') = N'LAV00004') THEN 0 ELSE -1 END;
BEGIN TRY EXEC codifica.CorreggiTesti 'descrizioneLavorazioni', N'Generato dal database.'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'CorreggiTesti descrizione lavorazioni', 0, @n);
INSERT INTO #E (Prova, Atteso, Avuto) SELECT N'bozza: 7 modifiche, tabelle vere ancora intatte', 0,
    CASE WHEN (SELECT COUNT(*) FROM codifica.Modifiche) = 7 AND NOT EXISTS (SELECT 1 FROM codifica.Fasi WHERE Nome = N'Tre')
          AND NOT EXISTS (SELECT 1 FROM codifica.Lavorazioni WHERE Codice = 'LAV00004')
          AND EXISTS (SELECT 1 FROM codifica.Lavorazioni WHERE Codice = 'LAV00002' AND UM = N'Kg' COLLATE Latin1_General_100_BIN2) THEN 0 ELSE -1 END;

-- 7. Pubblicazione: prima la prova, poi la vera.
BEGIN TRY EXEC codifica.PubblicaVersione 'blocca', 1; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'PubblicaVersione in prova', 0, @n);
INSERT INTO #E (Prova, Atteso, Avuto) SELECT N'la prova non ha pubblicato', 0, CASE WHEN EXISTS (SELECT 1 FROM codifica.Versioni WHERE Stato = 'bozza') AND NOT EXISTS (SELECT 1 FROM codifica.Fasi WHERE Nome = N'Tre') THEN 0 ELSE -1 END;
DECLARE @StoriaPrima int = (SELECT COUNT(*) FROM codifica.LavorazioniStoria);
BEGIN TRY EXEC codifica.PubblicaVersione 'blocca', 0, N'per conto di prova'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'PubblicaVersione', 0, @n);
DECLARE @Oggi char(10) = CONVERT(char(10), CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'Central European Standard Time' AS date), 23);
INSERT INTO #E (Prova, Atteso, Avuto) SELECT N'versioni nuove AAAA-MM-GG.1 per tutti e due i file', 0,
    CASE WHEN EXISTS (SELECT 1 FROM codifica.Versioni WHERE Origine = 'database' AND Stato = 'pubblicata'
                        AND VersioneFasi = @Oggi + N'.1' AND VersioneLavorazioni = @Oggi + N'.1') THEN 0 ELSE -1 END;
INSERT INTO #E (Prova, Atteso, Avuto) SELECT N'righe nuove con la versione pubblicata; Kg -> kg; storia scritta', 0,
    CASE WHEN EXISTS (SELECT 1 FROM codifica.Lavorazioni WHERE Codice = 'LAV00004' AND VersioneMaster = @Oggi + N'.1')
          AND EXISTS (SELECT 1 FROM codifica.Fasi WHERE Nome = N'Tre' AND InUso = 0 AND VersioneMaster = @Oggi + N'.1')
          AND EXISTS (SELECT 1 FROM codifica.Lavorazioni WHERE Codice = 'LAV00002' AND UM = N'kg' COLLATE Latin1_General_100_BIN2)
          AND (SELECT COUNT(*) FROM codifica.LavorazioniStoria) > @StoriaPrima THEN 0 ELSE -1 END;
INSERT INTO #E (Prova, Atteso, Avuto) SELECT N'testi dell''esportazione della versione nuova', 0,
    CASE WHEN EXISTS (SELECT 1 FROM codifica.VistaTestiEsportazione WHERE JSON_VALUE(Json, '$.lavorazioni.versione') = @Oggi + N'.1'
                        AND JSON_VALUE(Json, '$.lavorazioni.descrizione') = N'Generato dal database.'
                        AND JSON_VALUE(Json, '$.fasiAttivita.mappaElencoPrecedente[0].da') = N'X') THEN 0 ELSE -1 END;

-- 8. Dopo la pubblicazione
BEGIN TRY EXEC codifica.CambiaOriginale 'file'; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'ritorno ai file dopo una pubblicazione', 51212, @n);
BEGIN TRY EXEC codifica.PubblicaVersione; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'PubblicaVersione senza bozza', 51093, @n);
BEGIN TRY EXEC codifica.AnnullaVersione; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'AnnullaVersione senza bozza', 51093, @n);
BEGIN TRY EXEC codifica.ApriVersione N'da annullare', N'collaudo'; EXEC codifica.AnnullaVersione; SET @n = 0; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @n = ERROR_NUMBER(); END CATCH; INSERT #E VALUES (N'apri e annulla', 0, @n);
INSERT INTO #E (Prova, Atteso, Avuto) SELECT N'versioni: 1 d''origine, 1 pubblicata, 1 annullata', 0,
    CASE WHEN (SELECT COUNT(*) FROM codifica.Versioni) = 3 AND (SELECT COUNT(*) FROM codifica.Versioni WHERE Stato = 'annullata') = 1 THEN 0 ELSE -1 END;

GO
SELECT N, Prova, Atteso, Avuto, CASE WHEN Atteso = Avuto THEN N'OK' ELSE N'KO' END AS Esito FROM #E ORDER BY N;
GO
SELECT SUM(CASE WHEN Atteso = Avuto THEN 1 ELSE 0 END) AS OK, SUM(CASE WHEN Atteso <> Avuto THEN 1 ELSE 0 END) AS KO FROM #E;
