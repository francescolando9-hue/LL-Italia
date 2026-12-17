-- Ritorno dell'originale di fasi, attivita e lavorazioni dal database ai file: il segno torna 'file'.
-- DA NON LANCIARE senza il si' di Francesco. Solo ASCII. Amministratore Entra, script dei comandi SQL.
-- CambiaOriginale lo rifiuta (51212) se dal database c'e' gia' una versione pubblicata o una bozza
-- aperta: tornare ai file perderebbe quelle modifiche (prima si annulla la bozza; una versione
-- pubblicata va prima ripresa nel master a mano dalle Fatture, con i file esportati).
-- Dopo il ritorno i carichi dai file ripartono (CodificaCarica.ps1). Le tabelle nuove, la storia e la
-- versione d'origine restano: non si cancella niente.
EXEC codifica.CambiaOriginale @Originale = 'file', @Chi = NULL;
GO
SELECT N'originale' AS cosa, CAST(Originale AS nvarchar(100)) AS valore FROM codifica.Stato;
