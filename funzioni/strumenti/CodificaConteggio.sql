-- Conteggio di sola lettura dello schema codifica: si lancia PRIMA e DOPO uno script che cambia lo schema
-- (CodificaDatabase.sql, CodificaOriginale.sql, CodificaRitornoTemporali.sql) per dire "righe uguali a prima".
-- Solo ASCII. Non scrive niente: un pezzo solo, una tabella. Va bene anche se le tabelle nuove non ci sono ancora.
SET NOCOUNT ON;
DECLARE @Q TABLE (Ordine int IDENTITY(1,1), cosa nvarchar(200), valore nvarchar(200));
DECLARE @T sysname, @S nvarchar(600), @c int, @m int;
DECLARE t CURSOR LOCAL FAST_FORWARD FOR
    SELECT v.T FROM (VALUES (N'Fasi'), (N'Attivita'), (N'Lavorazioni'), (N'LavorazioniFasi'), (N'Caricamenti'),
                            (N'FasiStoria'), (N'AttivitaStoria'), (N'LavorazioniStoria'), (N'LavorazioniFasiStoria'),
                            (N'Versioni'), (N'Modifiche'), (N'Testi'), (N'UnitaMisura')) v (T);
OPEN t; FETCH NEXT FROM t INTO @T;
WHILE @@FETCH_STATUS = 0
BEGIN
    IF OBJECT_ID(N'codifica.' + @T) IS NULL
        INSERT INTO @Q (cosa, valore) VALUES (N'righe ' + @T, N'(tabella assente)');
    ELSE IF COL_LENGTH(N'codifica.' + @T, 'NelMaster') IS NOT NULL
    BEGIN
        SET @S = N'SELECT @c = COUNT(*), @m = SUM(CASE WHEN NelMaster = 1 THEN 1 ELSE 0 END) FROM codifica.' + QUOTENAME(@T) + N';';
        EXEC sp_executesql @S, N'@c int OUTPUT, @m int OUTPUT', @c = @c OUTPUT, @m = @m OUTPUT;
        INSERT INTO @Q (cosa, valore) VALUES (N'righe ' + @T, CAST(@c AS nvarchar(20)) + N' (nel master ' + CAST(ISNULL(@m, 0) AS nvarchar(20)) + N')');
    END
    ELSE
    BEGIN
        SET @S = N'SELECT @c = COUNT(*) FROM codifica.' + QUOTENAME(@T) + N';';
        EXEC sp_executesql @S, N'@c int OUTPUT', @c = @c OUTPUT;
        INSERT INTO @Q (cosa, valore) VALUES (N'righe ' + @T, CAST(@c AS nvarchar(20)));
    END;
    FETCH NEXT FROM t INTO @T;
END;
CLOSE t; DEALLOCATE t;
INSERT INTO @Q (cosa, valore)
SELECT N'tabelle', CAST(COUNT(*) AS nvarchar(20)) FROM sys.tables WHERE SCHEMA_NAME(schema_id) = 'codifica';
INSERT INTO @Q (cosa, valore)
SELECT N'temporali', CAST(COUNT(*) AS nvarchar(20)) FROM sys.tables WHERE SCHEMA_NAME(schema_id) = 'codifica' AND temporal_type = 2;
INSERT INTO @Q (cosa, valore)
SELECT N'storie rinominate (...StoriaRitorno...)', CAST(COUNT(*) AS nvarchar(20)) FROM sys.tables WHERE SCHEMA_NAME(schema_id) = 'codifica' AND name LIKE '%StoriaRitorno%';
INSERT INTO @Q (cosa, valore)
SELECT N'originale', CASE WHEN OBJECT_ID('codifica.Stato') IS NULL THEN N'(tabella Stato assente)' ELSE N'vedi sotto' END;
IF OBJECT_ID('codifica.Stato') IS NOT NULL
BEGIN
    EXEC sp_executesql N'SELECT @c = CASE (SELECT Originale FROM codifica.Stato WHERE ID = 1) WHEN ''file'' THEN 1 WHEN ''database'' THEN 2 ELSE 0 END;', N'@c int OUTPUT', @c = @c OUTPUT;
    UPDATE @Q SET valore = CASE @c WHEN 1 THEN N'file' WHEN 2 THEN N'database' ELSE N'(nessuna riga)' END WHERE cosa = N'originale';
END;
SELECT cosa, valore FROM @Q ORDER BY Ordine;
