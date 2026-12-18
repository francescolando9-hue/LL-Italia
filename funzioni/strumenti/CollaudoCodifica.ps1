#Requires -Version 7.0
<#
.SYNOPSIS
    Collaudo di fasi e attivita sul database: CodificaDatabase.sql, Codifica.psm1, CodificaCarica.ps1,
    CodificaConfronta.ps1. Dati inventati, nessun accesso a niente (niente database, niente liste).

.DESCRIPTION
    A  il file SQL di R1: solo ASCII; nessun nome di server o identificativo; 11 permessi e nessun DELETE,
       INSERT o UPDATE diretto; numeri di errore unici; differenze cercate in binario; carichi rifiutati
       con l'originale nel database.
    A2 CodificaOriginale.sql, CodificaPassaggio.sql, CodificaRitornoFile.sql: ASCII, niente nomi;
       28 permessi, nessun DELETE, INSERT o UPDATE; procedure interne senza permessi; ogni tipo di
       modifica ha la sua regola; un numero d'errore un testo solo; storia letta solo da codifica_lettura.
    A3 CodificaRitornoTemporali.sql e CodificaConteggio.sql: ASCII, niente nomi, nessuna scrittura sulle righe;
       per ogni tabella il ritorno toglie esattamente cio' che la conversione crea; un modello simula conversione,
       ritorno e rilancio (anche ripetuti) e trova i rossi voluti.
    B  i tre script e il modulo: solo ASCII, nessun nome di server o identificativo.
    C  master inventato: -Prova stampa la previsione giusta, senza connessione.
    D  copia ferma: impronta = SHA-256 dei byte del file; BOM accettato; byte non UTF-8 rifiutati.
    E  -Prova rossa su master guasti messi apposta (uno per caso), anche su un cambio di sole maiuscole.
    F  carico con un database finto: ordine delle procedure, testo e impronta mandati, previsione
       rispettata (0), numeri diversi (5), procedura che si ferma (4).
    G  confronto: uguale (0); attivita rinominata (1); cambio di sole maiuscole (1); riga uscita dal
       master (1); liste con differenze note (stampate, codice 0).
    H  facoltativo, con -CartellaMasterVera: -Prova sul master vero (solo lettura del file).
    I  modulo per le Fatture con un database finto: parametri ammessi, -Prova, JSON di fasi ed elenco,
       errore del database riportato; esportazione dal database (tabelle e testi dati) e registrazione.
    J  CollaudoCodificaEsporta.py (esportatore al byte; con -CartellaMasterVera anche sul master vero).

    Si lancia:  pwsh -NoProfile -File .\CollaudoCodifica.ps1 [-CartellaMasterVera <cartella>]
#>
param([string] $CartellaMasterVera)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$qui = $PSScriptRoot
$sqlFile = Join-Path $qui 'CodificaDatabase.sql'
$carica = Join-Path $qui 'CodificaCarica.ps1'
$confronta = Join-Path $qui 'CodificaConfronta.ps1'
$modulo = Join-Path $qui 'Codifica.psm1'
$sqlOriginale = Join-Path $qui 'CodificaOriginale.sql'
$passaggio = Join-Path $qui 'CodificaPassaggio.ps1'
Import-Module $modulo -Force
$lavoro = Join-Path ([IO.Path]::GetTempPath()) ('CollaudoCodifica-' + [guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $lavoro

$script:ok = 0; $script:ko = 0
function Verifica([string] $nome, [bool] $condizione, [string] $dettaglio = '') {
    if ($condizione) { $script:ok++; Write-Host "  OK  $nome" }
    else { $script:ko++; Write-Host "  KO  $nome  $dettaglio" }
}
function Lancia([string] $file, [string[]] $argomenti) {
    $out = & pwsh -NoProfile -File $file @argomenti 2>&1 | Out-String
    return [pscustomobject]@{ Codice = $LASTEXITCODE; Testo = $out }
}
function Scrivi([string] $percorso, $oggetto) {
    [IO.File]::WriteAllText($percorso, ($oggetto | ConvertTo-Json -Depth 20), (New-Object System.Text.UTF8Encoding($false)))
}

# Testi con lettere accentate e apici, costruiti dai codici (il file resta ASCII).
$a_ = [string][char]0x00E0; $e_ = [string][char]0x00E8; $m2 = 'm' + [char]0x00B2
$attDiProva = "Attivit${a_} di prova"
$schemaPattern = '[A-Za-z0-9-]+\.database\.windows\.net|\\\\[A-Za-z0-9-]+\\|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|llitalia\.com|Dcmlp'

# ---------------------------------------------------------------- A. file SQL
Write-Host 'A. File SQL'
$sqlByte = [IO.File]::ReadAllBytes($sqlFile)
Verifica 'solo ASCII' (@($sqlByte | Where-Object { $_ -gt 127 }).Count -eq 0)
$sql = [IO.File]::ReadAllText($sqlFile)
Verifica 'nessun nome di server o identificativo' ($sql -notmatch $schemaPattern)
$grant = @([regex]::Matches($sql, '(?im)^\s*GRANT\s+.+$') | ForEach-Object { $_.Value.Trim() })
Verifica '11 GRANT' ($grant.Count -eq 11) "trovati $($grant.Count)"
Verifica 'nessun GRANT di DELETE, INSERT, UPDATE, CONTROL o sullo schema' (@($grant | Where-Object { $_ -match 'DELETE|INSERT|UPDATE|CONTROL|SCHEMA::|ALTER' }).Count -eq 0)
Verifica 'lettura: 7 SELECT a codifica_lettura' (@($grant | Where-Object { $_ -match '^GRANT SELECT ON codifica\.\w+\s+TO codifica_lettura;$' }).Count -eq 7)
Verifica 'carico: 2 EXECUTE e 2 SELECT (Caricamenti, Stato) a codifica_carico' ((@($grant | Where-Object { $_ -match '^GRANT EXECUTE ON codifica\.Carica\w+\s+TO codifica_carico;$' }).Count -eq 2) -and (@($grant | Where-Object { $_ -match '^GRANT SELECT ON codifica\.(Caricamenti|Stato)\s+TO codifica_carico;$' }).Count -eq 2))
$codici = @([regex]::Matches($sql, 'THROW (5\d{4})') | ForEach-Object { $_.Groups[1].Value })
Verifica 'numeri di errore unici' ($codici.Count -gt 0 -and $codici.Count -eq @($codici | Sort-Object -Unique).Count) "$($codici.Count) numeri"
Verifica 'nessuna istruzione DELETE fuori dai commenti' (@(($sql -split "`n") | Where-Object { $_ -notmatch '^\s*--' -and $_ -match '(?i)^\s*DELETE\b|\bDELETE\s+(FROM|TOP)\b|\bDELETE\s+codifica\.' }).Count -eq 0)
Verifica 'differenze in binario (almeno 20 COLLATE ..._BIN2)' (([regex]::Matches($sql, 'COLLATE Latin1_General_100_BIN2')).Count -ge 20)
Verifica 'tabelle temporanee con la collazione del database' (@([regex]::Matches($sql, '(?s)CREATE TABLE #\w+ \(.*?\);') | Where-Object { $_.Value -match 'nvarchar' -and $_.Value -notmatch 'COLLATE DATABASE_DEFAULT' }).Count -eq 0)
Verifica 'i due carichi rifiutano con originale database (50020, 50120)' ((([regex]::Matches($sql, "WHERE Originale = 'database'\)\s+THROW 50(020|120),")).Count) -eq 2)
foreach ($t in 'Caricamenti', 'Fasi', 'Attivita', 'Lavorazioni', 'LavorazioniFasi', 'Stato') {
    Verifica "tabella codifica.$t rieseguibile" ($sql -match "IF OBJECT_ID\('codifica\.$t'\) IS NULL\s+CREATE TABLE codifica\.$t \(")
}
Verifica 'riscontro finale con tabelle, permessi, DELETE e righe' ($sql -match "N'tabelle'" -and $sql -match "N'permesso'" -and $sql -match "N'permessi DELETE'" -and $sql -match "N'righe Caricamenti'")

# ---------------------------------------------------------------- A2. file SQL dell'originale nel database
Write-Host 'A2. File SQL dell''originale nel database'
$sqlO = [IO.File]::ReadAllText($sqlOriginale)
$sqlPass = [IO.File]::ReadAllText((Join-Path $qui 'CodificaPassaggio.sql'))
$sqlRit = [IO.File]::ReadAllText((Join-Path $qui 'CodificaRitornoFile.sql'))
foreach ($x in @(@('CodificaOriginale.sql', $sqlOriginale), @('CodificaPassaggio.sql', (Join-Path $qui 'CodificaPassaggio.sql')), @('CodificaRitornoFile.sql', (Join-Path $qui 'CodificaRitornoFile.sql')))) {
    Verifica "$($x[0]): solo ASCII" (@([IO.File]::ReadAllBytes($x[1]) | Where-Object { $_ -gt 127 }).Count -eq 0)
    Verifica "$($x[0]): nessun nome di server o identificativo" ([IO.File]::ReadAllText($x[1]) -notmatch $schemaPattern)
}
$righeO = @(($sqlO -split "`n") | Where-Object { $_ -notmatch '^\s*--' })
$grantO = @([regex]::Matches($sqlO, '(?im)^\s*GRANT\s+.+$') | ForEach-Object { $_.Value.Trim() })
Verifica '28 GRANT' ($grantO.Count -eq 28) "trovati $($grantO.Count)"
Verifica 'nessun GRANT di DELETE, INSERT, UPDATE, CONTROL, ALTER o sullo schema' (@($grantO | Where-Object { $_ -match 'DELETE|INSERT|UPDATE|CONTROL|SCHEMA::|ALTER' }).Count -eq 0)
$conta = { param($ruolo, $perm) @($grantO | Where-Object { $_ -match "^GRANT $perm ON codifica\.\w+\s+TO $ruolo;$" }).Count }
Verifica 'lettura: 8 SELECT in piu''' ((& $conta 'codifica_lettura' 'SELECT') -eq 8 -and (& $conta 'codifica_lettura' 'EXECUTE') -eq 0)
Verifica 'bozza: 12 EXECUTE e 2 SELECT' ((& $conta 'codifica_bozza' 'EXECUTE') -eq 12 -and (& $conta 'codifica_bozza' 'SELECT') -eq 2)
Verifica 'pubblica: 4 EXECUTE e 2 SELECT' ((& $conta 'codifica_pubblica' 'EXECUTE') -eq 4 -and (& $conta 'codifica_pubblica' 'SELECT') -eq 2)
Verifica 'la storia la legge solo codifica_lettura' (@($grantO | Where-Object { $_ -match 'Storia' }).Count -eq 4 -and @($grantO | Where-Object { $_ -match 'Storia' -and $_ -notmatch 'codifica_lettura' }).Count -eq 0)
$create = @([regex]::Matches($sqlO, 'CREATE OR ALTER PROCEDURE codifica\.(\w+)') | ForEach-Object { $_.Groups[1].Value })
Verifica '22 procedure (24 con le due di carico)' ($create.Count -eq 22) "trovate $($create.Count)"
$concesse = @([regex]::Matches($sqlO, 'GRANT EXECUTE ON codifica\.(\w+)') | ForEach-Object { $_.Groups[1].Value })
Verifica 'ogni procedura concessa esiste nel file' (@($concesse | Where-Object { $create -cnotcontains $_ }).Count -eq 0)
$interne = 'ApplicaModifica', 'ApplicaBozza', 'RegistraModifica', 'ChiudiVersione', 'PreparaPassaggio', 'CambiaOriginale'
Verifica 'procedure interne e del passaggio senza permessi' (@($interne | Where-Object { $concesse -ccontains $_ -or $create -cnotcontains $_ }).Count -eq 0)
$tipi = @([regex]::Matches(([regex]::Match($sqlO, "(?s)CK_Modifiche_Tipo CHECK \(Tipo IN \((.*?)\)\)")).Groups[1].Value, "'(\w+)'") | ForEach-Object { $_.Groups[1].Value })
Verifica '9 tipi di modifica' ($tipi.Count -eq 9) "trovati $($tipi.Count)"
$corpoApplica = ([regex]::Match($sqlO, '(?s)CREATE OR ALTER PROCEDURE codifica\.ApplicaModifica.*?\nGO')).Value
Verifica 'ogni tipo ha la sua regola in ApplicaModifica' (@($tipi | Where-Object { $corpoApplica -notmatch "@Tipo = '$_'" }).Count -eq 0)
$registrati = @([regex]::Matches($sqlO, "EXEC codifica\.RegistraModifica '(\w+)'") | ForEach-Object { $_.Groups[1].Value })
Verifica 'le procedure di bozza registrano solo tipi previsti' ($registrati.Count -eq 10 -and @($registrati | Where-Object { $tipi -cnotcontains $_ }).Count -eq 0) "chiamate $($registrati.Count)"
foreach ($pr in 'AggiungiFase', 'AggiungiAttivita', 'AggiungiLavorazione', 'AggiungiFaseALavorazione', 'TogliFaseDaLavorazione', 'SostituisciLavorazione', 'ImpostaInUso', 'CorreggiLavorazione', 'CorreggiLavorazioni', 'CorreggiTesti') {
    $corpo = ([regex]::Match($sqlO, "(?s)CREATE OR ALTER PROCEDURE codifica\.$pr\b.*?\nGO")).Value
    Verifica "${pr}: @Prova bit = 0, @Chi e RegistraModifica" ($corpo -match '@Prova bit = 0' -and $corpo -match '@Chi nvarchar\(255\) = NULL' -and $corpo -match 'EXEC codifica\.RegistraModifica')
}
$coppie = @([regex]::Matches($sqlO, "THROW (5\d{4}), (N'(?:[^']|'')*')") | ForEach-Object { [pscustomobject]@{ n = $_.Groups[1].Value; m = $_.Groups[2].Value } })
$numeriR1 = @([regex]::Matches($sql, 'THROW (5\d{4})') | ForEach-Object { $_.Groups[1].Value })
Verifica 'un numero d''errore, un testo solo' (@($coppie | Group-Object n | Where-Object { @($_.Group.m | Sort-Object -Unique).Count -gt 1 }).Count -eq 0) "$(@($coppie.n | Sort-Object -Unique).Count) numeri"
Verifica 'numeri d''errore diversi da quelli di R1' (@($coppie.n | Where-Object { $numeriR1 -contains $_ }).Count -eq 0)
Verifica 'nessuna istruzione DELETE fuori dai commenti' (@($righeO | Where-Object { $_ -match '(?i)^\s*DELETE\b|\bDELETE\s+(FROM|TOP)\b|\bDELETE\s+codifica\.' }).Count -eq 0)
Verifica '4 tabelle temporali con la storia in ...Storia' (([regex]::Matches($sqlO, 'SYSTEM_VERSIONING = ON \(HISTORY_TABLE = codifica\.(Fasi|Attivita|Lavorazioni|LavorazioniFasi)Storia, DATA_CONSISTENCY_CHECK = ON\)')).Count -eq 4)
Verifica 'colonne di periodo nascoste' (([regex]::Matches($sqlO, 'GENERATED ALWAYS AS ROW (START|END)\s+HIDDEN')).Count -eq 8)
foreach ($tb in 'Versioni', 'Modifiche', 'Testi', 'UnitaMisura') { Verifica "tabella codifica.$tb rieseguibile" ($sqlO -match "IF OBJECT_ID\('codifica\.$tb'\) IS NULL\s+CREATE TABLE codifica\.$tb \(") }
Verifica 'unita'' con chiave in binario (Kg e kg distinte)' ($sqlO -match 'UM\s+nvarchar\(10\)\s+COLLATE Latin1_General_100_BIN2 NOT NULL CONSTRAINT PK_UnitaMisura')
Verifica 'elenco chiuso di 10 unita, m2 e m3 con NCHAR, nessuna vuota' ($sqlO -match "\(N'cad\.'\), \(N'm'\), \(N'm' \+ NCHAR\(178\)\), \(N'm' \+ NCHAR\(179\)\), \(N'kg'\), \(N't'\), \(N'ora'\), \(N'kW'\), \(N'kWp'\), \(N'a corpo'\)" -and $sqlO -match 'CK_UnitaMisura_UM CHECK \(LEN\(UM\) > 0\)')
Verifica 'il carico dai file non guarda l''elenco delle unita' ($sql -notmatch 'UnitaMisura')
Verifica 'il passaggio conta le lavorazioni con unita fuori elenco' ($sqlO -match 'AS LavorazioniFuoriElenco' -and $sqlPass -match 'unita fuori elenco' -and [IO.File]::ReadAllText($passaggio) -match "unita' fuori elenco")
Verifica 'una sola bozza aperta (indice unico filtrato)' ($sqlO -match "CREATE UNIQUE INDEX UX_Versioni_UnaBozza ON codifica\.Versioni \(Stato\) WHERE Stato = 'bozza'")
$chiudi = ([regex]::Match($sqlO, '(?s)CREATE OR ALTER PROCEDURE codifica\.ChiudiVersione.*?\nGO')).Value
Verifica 'i problemi della pubblicazione sopravvivono al ROLLBACK (variabile tabella)' ($chiudi -match 'DECLARE @P TABLE' -and $chiudi -notmatch '#P')
Verifica 'attivita senza lavorazioni: blocca di base' ($sqlO -match "PubblicaVersione\s+@AttivitaSenzaLavorazioni varchar\(10\) = 'blocca'" -and $sqlO -match "ProvaVersione\s+@AttivitaSenzaLavorazioni varchar\(10\) = 'blocca'")
Verifica 'descrizioni e testi letti senza il limite di 4000 caratteri' ($sqlO -notmatch "JSON_VALUE\([^)]*'\$\.(descrizione|testo)'\)")
Verifica 'le procedure di bozza rifiutano finche'' l''originale e'' il file' ((([regex]::Matches($sqlO, "IF NOT EXISTS \(SELECT 1 FROM codifica\.Stato WHERE Originale = 'database'\)\s+THROW 51092")).Count) -ge 3)
Verifica 'CodificaPassaggio.sql: solo CambiaOriginale database' (@([regex]::Matches($sqlPass, '(?m)^EXEC .+$')).Count -eq 1 -and $sqlPass -match "(?m)^EXEC codifica\.CambiaOriginale @Originale = 'database'")
Verifica 'CodificaRitornoFile.sql: solo CambiaOriginale file' (@([regex]::Matches($sqlRit, '(?m)^EXEC .+$')).Count -eq 1 -and $sqlRit -match "(?m)^EXEC codifica\.CambiaOriginale @Originale = 'file'")
$sqlColl = [IO.File]::ReadAllText((Join-Path $qui 'CollaudoCodificaOriginale.sql'))
Verifica 'CollaudoCodificaOriginale.sql: solo ASCII, niente nomi' (@([IO.File]::ReadAllBytes((Join-Path $qui 'CollaudoCodificaOriginale.sql')) | Where-Object { $_ -gt 127 }).Count -eq 0 -and $sqlColl -notmatch $schemaPattern)
$senzaRosso = @(@($coppie.n | Sort-Object -Unique) + @('50020', '50120') | Where-Object { $_ -ne '51036' -and $sqlColl -notmatch ", $_, @n\)" })
Verifica 'ogni regola ha il suo rosso voluto nel collaudo SQL (tranne 51036, irraggiungibile)' ($senzaRosso.Count -eq 0) "senza rosso: $($senzaRosso -join ', ')"
$righeO = @(($sqlO -split "`n") | Where-Object { $_ -notmatch '^\s*--' })
Verifica 'chi esegue: nessun SUSER_SNAME() fuori dai commenti, ORIGINAL_LOGIN nei 3 DEFAULT' (@($righeO | Where-Object { $_ -match 'SUSER_SNAME\(' }).Count -eq 0 -and ([regex]::Matches($sqlO, 'DEFAULT \(ORIGINAL_LOGIN\(\)\)')).Count -ge 6)
Verifica 'chi esegue: i DEFAULT gia creati si aggiornano solo se hanno ancora SUSER_SNAME (rieseguibile)' (([regex]::Matches($sqlO, "definition LIKE '%suser\[_\]sname%'\)\s*\nBEGIN\s*\n\s*ALTER TABLE codifica\.\w+ DROP CONSTRAINT DF_\w+;\s*\n\s*ALTER TABLE codifica\.\w+ ADD CONSTRAINT DF_\w+ DEFAULT \(ORIGINAL_LOGIN\(\)\)")).Count -eq 3 -and $sqlO -match "N'DEFAULT con SUSER_SNAME")
$sqlPerm = [IO.File]::ReadAllText((Join-Path $qui 'CollaudoCodificaPermessi.sql'))
Verifica 'CollaudoCodificaPermessi.sql: solo ASCII, niente nomi' (@([IO.File]::ReadAllBytes((Join-Path $qui 'CollaudoCodificaPermessi.sql')) | Where-Object { $_ -gt 127 }).Count -eq 0 -and $sqlPerm -notmatch $schemaPattern)
Verifica 'collaudo permessi: utenti senza login, ogni EXECUTE AS col suo REVERT, utenti tolti in fondo' (([regex]::Matches($sqlPerm, 'WITHOUT LOGIN')).Count -eq 3 -and ([regex]::Matches($sqlPerm, '(?m)^EXECUTE AS USER')).Count -eq ([regex]::Matches($sqlPerm, '(?m)^REVERT;')).Count -and ([regex]::Matches($sqlPerm, '(?m)^DROP USER collaudo_')).Count -eq 3 -and $sqlPerm -match 'THROW 59001')
Verifica 'collaudo permessi: prova che resta il nome vero' ($sqlPerm -match 'ApertaDa = ORIGINAL_LOGIN\(\)')
Verifica 'collaudo permessi: 17 esiti, come dice la testata' (([regex]::Matches($sqlPerm, 'INSERT #P')).Count -eq 17 -and $sqlPerm -match 'Atteso: 17 OK, 0 KO')
Verifica 'il collaudo SQL si ferma su un database non vuoto' ($sqlColl -match 'IF EXISTS \(SELECT 1 FROM codifica\.Caricamenti\)[^\n]*\n\s+THROW 59000')
Verifica 'riscontro: 39 permessi in tutto (R1 11 + 28)' ($sqlO -match 'permessi 39' -and (11 + $grantO.Count) -eq 39)
# ---------------------------------------------------------------- A3. ritorno delle temporali e rilancio
Write-Host 'A3. Ritorno delle temporali e rilancio di CodificaOriginale.sql (modello)'
$sqlRT = [IO.File]::ReadAllText((Join-Path $qui 'CodificaRitornoTemporali.sql'))
$sqlCont = [IO.File]::ReadAllText((Join-Path $qui 'CodificaConteggio.sql'))
foreach ($x in @(@('CodificaRitornoTemporali.sql', $sqlRT), @('CodificaConteggio.sql', $sqlCont))) {
    Verifica "$($x[0]): solo ASCII, niente nomi" (@([Text.Encoding]::UTF8.GetBytes($x[1]) | Where-Object { $_ -gt 127 }).Count -eq 0 -and $x[1] -notmatch $schemaPattern)
}
$righeRT = @(($sqlRT -split "`n") | Where-Object { $_ -notmatch '^\s*--' }) -join "`n"
Verifica 'ritorno: nessuna scrittura sulle righe (INSERT, UPDATE, DELETE, TRUNCATE, DROP TABLE solo su #R e #O)' (
    $righeRT -notmatch '(?i)\b(DELETE|TRUNCATE|DROP\s+TABLE|MERGE)\b' -and
    @([regex]::Matches($righeRT, '(?i)\b(INSERT\s+INTO|UPDATE)\s+(\S+)') | Where-Object { $_.Groups[2].Value -notmatch '^#[RO]\b' }).Count -eq 0)
$righeCont = @(($sqlCont -split "`n") | Where-Object { $_ -notmatch '^\s*--' }) -join "`n"
Verifica 'conteggio: sola lettura (scrive solo nella variabile tabella)' (
    $righeCont -notmatch '(?i)\b(DELETE|TRUNCATE|DROP\s+TABLE|MERGE|ALTER|CREATE|GRANT|REVOKE|EXEC\s+codifica)\b' -and
    @([regex]::Matches($righeCont, '(?i)\b(INSERT\s+INTO|UPDATE)\s+(\S+)') | Where-Object { $_.Groups[2].Value -ne '@Q' }).Count -eq 0)
$tabTemp = 'Fasi', 'Attivita', 'Lavorazioni', 'LavorazioniFasi'
$conv = @{}; $rit = @{}
foreach ($T in $tabTemp) {
    $m = [regex]::Match($sqlO, "IF NOT EXISTS \(SELECT 1 FROM sys\.tables WHERE object_id = OBJECT_ID\('codifica\.$T'\) AND temporal_type = 2\)\s*\nBEGIN(.*?)\nEND;", 'Singleline')
    $b = $m.Groups[1].Value
    $st = [regex]::Match($b, "HISTORY_TABLE = codifica\.(\w+)").Groups[1].Value
    $conv[$T] = [pscustomobject]@{
        Trovato = $m.Success
        Guardia = [regex]::Match($b, "IF COL_LENGTH\('codifica\.$T', '(\w+)'\) IS NULL").Groups[1].Value
        Colonne = @([regex]::Matches($b, '(\w+)\s+datetime2\(7\) GENERATED ALWAYS') | ForEach-Object { $_.Groups[1].Value })
        Default = @([regex]::Matches($b, 'CONSTRAINT (DF_\w+)\s+DEFAULT') | ForEach-Object { $_.Groups[1].Value })
        Storia  = $st
        Lettura = ($st -ne '' -and $sqlO -match "GRANT SELECT ON codifica\.$st\s+TO codifica_lettura;")
    }
    $r = [regex]::Match($sqlRT, "(?ms)^-- $T\s*\n(.*?)^GO\s*$").Groups[1].Value
    $sr = [regex]::Match($r, "EXEC sp_rename N'codifica\.(\w+)', @Nuovo;").Groups[1].Value
    $rit[$T] = [pscustomobject]@{
        Transazione = ($r -match 'SET XACT_ABORT ON;' -and $r -match 'BEGIN TRANSACTION;' -and $r -match '(?m)^COMMIT;')
        Off     = ($r -match "IF EXISTS \(SELECT 1 FROM sys\.tables WHERE object_id = OBJECT_ID\('codifica\.$T'\) AND temporal_type = 2\)\s*\n\s*EXEC\(N'ALTER TABLE codifica\.$T SET \(SYSTEM_VERSIONING = OFF\);'\);")
        Periodo = ($r -match "IF EXISTS \(SELECT 1 FROM sys\.periods WHERE object_id = OBJECT_ID\('codifica\.$T'\)\)\s*\n\s*EXEC\(N'ALTER TABLE codifica\.$T DROP PERIOD FOR SYSTEM_TIME;'\);")
        Default = @([regex]::Matches($r, "IF OBJECT_ID\('codifica\.(DF_\w+)'\) IS NOT NULL EXEC\(N'ALTER TABLE codifica\.$T DROP CONSTRAINT (DF_\w+);'\);") | Where-Object { $_.Groups[1].Value -eq $_.Groups[2].Value } | ForEach-Object { $_.Groups[1].Value })
        Colonne = @([regex]::Matches($r, "IF COL_LENGTH\('codifica\.$T', '(\w+)'\) IS NOT NULL EXEC\(N'ALTER TABLE codifica\.$T DROP COLUMN (\w+);'\);") | Where-Object { $_.Groups[1].Value -eq $_.Groups[2].Value } | ForEach-Object { $_.Groups[1].Value })
        Storia  = $sr
        GuardiaStoria = ($r -match "IF OBJECT_ID\('codifica\.$sr'\) IS NOT NULL\s*\n\s*AND NOT EXISTS \(SELECT 1 FROM sys\.tables WHERE object_id = OBJECT_ID\('codifica\.$T'\) AND temporal_type = 2\)")
        Revoca  = ($sr -ne '' -and $r.IndexOf("REVOKE SELECT ON codifica.$sr FROM codifica_lettura;") -ge 0 -and $r.IndexOf("REVOKE SELECT ON codifica.$sr FROM") -lt $r.IndexOf('EXEC sp_rename'))
    }
}
foreach ($T in $tabTemp) {
    $o = $conv[$T]; $q = $rit[$T]
    Verifica "ritorno ${T}: in una transazione sua, ogni passo con la sua condizione" ($o.Trovato -and $q.Transazione -and $q.Off -and $q.Periodo -and $q.GuardiaStoria -and $q.Revoca)
    Verifica "ritorno ${T}: toglie gli stessi DEFAULT, colonne e storia che la conversione crea" (
        (@(Compare-Object ($o.Default | Sort-Object) ($q.Default | Sort-Object)).Count -eq 0) -and $o.Default.Count -eq 2 -and
        (@(Compare-Object ($o.Colonne | Sort-Object) ($q.Colonne | Sort-Object)).Count -eq 0) -and $o.Colonne.Count -eq 2 -and
        $o.Guardia -in $o.Colonne -and $o.Storia -eq $q.Storia -and $o.Storia -eq "${T}Storia" -and $o.Lettura)
}
# Modello: lo stato di una tabella e i passi dei due script, con i conflitti che in SQL darebbero errore.
function Sim-Converti($s, $o) {
    if ($s.Temporale) { return }
    if ($o.Guardia -notin $s.Colonne) {
        foreach ($d in $o.Default) { if ($s.Oggetti -contains $d) { throw "conversione: il DEFAULT $d c'e' gia'" } }
        foreach ($k in $o.Colonne) { if ($s.Colonne -contains $k) { throw "conversione: la colonna $k c'e' gia'" } }
        $s.Colonne += $o.Colonne; $s.Oggetti += $o.Default; $s.Periodo = $true
    }
    if (-not $s.Periodo) { throw 'conversione: SYSTEM_VERSIONING = ON senza PERIOD (colonne rimaste senza periodo)' }
    if ($s.Tabelle -contains $o.Storia) { throw "conversione: $($o.Storia) c'e' gia' (verrebbe riusata la storia vecchia)" }
    $s.Temporale = $true; $s.Tabelle += $o.Storia; $s.Lette += $o.Storia
}
function Sim-Ritorno($s, $q, [int] $n) {
    if ($s.Temporale -and $q.Off) { $s.Temporale = $false }
    if ($s.Periodo -and $q.Periodo) { $s.Periodo = $false }
    foreach ($d in $q.Default) { $s.Oggetti = @($s.Oggetti | Where-Object { $_ -ne $d }) }
    foreach ($k in $q.Colonne) { if ($s.Colonne -contains $k) { if ($s.Periodo) { throw "ritorno: colonna $k tolta col PERIOD ancora attivo" }; $s.Colonne = @($s.Colonne | Where-Object { $_ -ne $k }) } }
    if (($s.Tabelle -contains $q.Storia) -and -not $s.Temporale) {
        $nuovo = "$($q.Storia)Ritorno$n"
        if ($q.Revoca) { $s.Lette = @($s.Lette | Where-Object { $_ -ne $q.Storia }) }
        $s.Tabelle = @($s.Tabelle | Where-Object { $_ -ne $q.Storia }) + $nuovo
        if ($s.Lette -contains $q.Storia) { $s.Lette = @($s.Lette | Where-Object { $_ -ne $q.Storia }) + $nuovo }
    }
}
foreach ($T in $tabTemp) {
    $s = [pscustomobject]@{ Temporale = $false; Periodo = $false; Colonne = @(); Oggetti = @(); Tabelle = @(); Lette = @() }
    $errore = ''; $dopoRitorno = $true
    try {
        Sim-Converti $s $conv[$T]
        Sim-Ritorno $s $rit[$T] 1
        $dopoRitorno = (-not $s.Temporale -and -not $s.Periodo -and $s.Colonne.Count -eq 0 -and $s.Oggetti.Count -eq 0 -and $s.Lette.Count -eq 0 -and $s.Tabelle.Count -eq 1)
        Sim-Ritorno $s $rit[$T] 2
        Sim-Converti $s $conv[$T]
        Sim-Converti $s $conv[$T]
        Sim-Ritorno $s $rit[$T] 3
        Sim-Converti $s $conv[$T]
    } catch { $errore = $_.Exception.Message }
    Verifica "modello ${T}: conversione, ritorno, ritorno, rilancio, rilancio, ritorno, rilancio senza errori" ($errore -eq '' -and $dopoRitorno -and $s.Temporale -and $s.Periodo -and $s.Tabelle.Count -eq 3 -and $s.Lette.Count -eq 1 -and $s.Lette[0] -eq "${T}Storia") $errore
}
# Il modello stesso deve accorgersi degli errori: un ritorno che non toglie le colonne, uno che non rinomina la storia.
$q0 = $rit['Fasi']
$senzaColonne = [pscustomobject]@{ Transazione = $true; Off = $true; Periodo = $true; Default = $q0.Default; Colonne = @(); Storia = $q0.Storia; GuardiaStoria = $true; Revoca = $true }
$senzaStoria  = [pscustomobject]@{ Transazione = $true; Off = $true; Periodo = $true; Default = $q0.Default; Colonne = $q0.Colonne; Storia = 'AltroNome'; GuardiaStoria = $true; Revoca = $true }
foreach ($guasto in @(@('ritorno che lascia le colonne', $senzaColonne), @('ritorno che lascia la storia col suo nome', $senzaStoria))) {
    $s = [pscustomobject]@{ Temporale = $false; Periodo = $false; Colonne = @(); Oggetti = @(); Tabelle = @(); Lette = @() }
    $preso = $false
    try { Sim-Converti $s $conv['Fasi']; Sim-Ritorno $s $guasto[1] 1; Sim-Converti $s $conv['Fasi'] } catch { $preso = $true }
    Verifica "il modello trova il rosso voluto: $($guasto[0])" $preso
}
Verifica 'ritorno: riscontro con temporali, periodi, colonne, righe prima e dopo, storie ed esito' ($sqlRT -match "N'temporali \(delle 4\)'" -and $sqlRT -match "N'righe ' \+ Tabella" -and $sqlRT -match "N'storie lette da codifica_lettura'" -and $sqlRT -match "SELECT N'esito'")
Verifica 'ritorno: la storia non si cancella, si rinomina con data e ora' ($sqlRT -notmatch '(?i)DROP\s+TABLE' -and ([regex]::Matches($sqlRT, "sp_rename N'codifica\.\w+Storia', @Nuovo")).Count -eq 4 -and ([regex]::Matches($sqlRT, "StoriaRitorno' \+ \(SELECT Ora FROM #O\)")).Count -eq 4)
# ---------------------------------------------------------------- B. script e modulo
Write-Host 'B. Script e modulo'
foreach ($f in $carica, $confronta, $modulo, $passaggio, (Join-Path $qui 'CodificaEsporta.py'), $PSCommandPath) {
    $b = [IO.File]::ReadAllBytes($f); $t = [IO.File]::ReadAllText($f)
    Verifica "$([IO.Path]::GetFileName($f)): solo ASCII" (@($b | Where-Object { $_ -gt 127 }).Count -eq 0)
    if ($f -ne $PSCommandPath) { Verifica "$([IO.Path]::GetFileName($f)): nessun nome di server o identificativo" ($t -notmatch $schemaPattern) }
}

# ---------------------------------------------------------------- master inventato
$improntaFasi = ('ab' * 32)
function Nuovo-Master {
    $fasi = [ordered]@{
        versione = '2099-01-01.1'; impronta = $improntaFasi; descrizione = 'inventato'
        fasi = @(
            [ordered]@{ nome = 'Fase uno'; ambito = 'cantiere'; inUso = $true; attivita = @(
                [ordered]@{ nome = $attDiProva; inUso = $true; origine = 'Prova' },
                [ordered]@{ nome = 'Comune'; inUso = $true; origine = 'Prova' }) },
            [ordered]@{ nome = 'Fase due'; ambito = 'urbanizzazione'; inUso = $true; attivita = @(
                [ordered]@{ nome = 'Comune'; inUso = $true; origine = 'Prova' }) },
            [ordered]@{ nome = 'vuota'; ambito = 'generale'; inUso = $true; attivita = @() }
        )
    }
    $lav = [ordered]@{
        versione = '2099-01-01.2'; impronta = ('cd' * 32); basatoSu = [ordered]@{ file = 'FasiAttivita.json'; versione = '2099-01-01.1'; impronta = $improntaFasi }
        lavorazioni = @(
            [ordered]@{ codice = 'LAV90001'; fasi = @('Fase uno'); attivita = $attDiProva; nome = "Posa di prova"; um = $m2; tipo = 'Lavorazione'; origine = 'Prova'; inUso = $true },
            [ordered]@{ codice = 'LAV90002'; fasi = @('Fase uno', 'Fase due'); attivita = 'Comune'; nome = 'Voce comune'; um = 'cad.'; tipo = 'Fornitura'; origine = 'Prova'; inUso = $true },
            [ordered]@{ codice = 'LAV90003'; fasi = @('Fase uno'); attivita = 'Comune'; nome = 'Voce vecchia'; um = ''; tipo = 'Posa'; origine = 'Prova'; inUso = $false; sostituitaDa = 'LAV90002' },
            [ordered]@{ codice = 'LAV90004'; fasi = @('Fase due'); attivita = 'Comune'; nome = "Consumo ${e_} prova"; um = 'ore'; tipo = 'Consumo'; origine = 'Prova'; inUso = $true }
        )
    }
    return @{ F = $fasi; L = $lav }
}
function Cartella-Master([string] $nome, $m) {
    $c = Join-Path $lavoro $nome; $null = New-Item -ItemType Directory -Path $c
    Scrivi (Join-Path $c 'FasiAttivita.json') $m.F; Scrivi (Join-Path $c 'Lavorazioni.json') $m.L
    return $c
}
$buona = Cartella-Master 'buona' (Nuovo-Master)

# ---------------------------------------------------------------- C. -Prova
Write-Host 'C. -Prova sul master inventato'
$r = Lancia $carica @('-CartellaMaster', $buona, '-Prova')
Verifica 'codice 0' ($r.Codice -eq 0) "codice $($r.Codice)"
Verifica 'fasi 3 per ambito' ($r.Testo -match 'fasi\s+3\s+\(cantiere 1, urbanizzazione 1, generale 1\)')
Verifica 'attivita 3' ($r.Testo -match 'attivita\s+3\b')
Verifica 'lavorazioni 4 (in uso 3, sostituitaDa 1, piu fasi 1)' ($r.Testo -match "lavorazioni\s+4\s+\(in uso 3, con sostituitaDa 1, in piu' fasi 1\)")
Verifica 'legami 5' ($r.Testo -match 'legami lavorazione-fase 5\b')
Verifica 'nessuna connessione' ($r.Testo -match 'nessuna connessione aperta')

# ---------------------------------------------------------------- D. copia ferma
Write-Host 'D. Copia ferma'
$mf = Read-MasterCodifica -Percorso (Join-Path $buona 'FasiAttivita.json')
Verifica 'impronta = SHA-256 del file' ($mf.ImprontaFile -ceq (Get-FileHash -Algorithm SHA256 (Join-Path $buona 'FasiAttivita.json')).Hash.ToLowerInvariant())
Verifica 'testo = byte del file' ($mf.Testo -ceq [IO.File]::ReadAllText((Join-Path $buona 'FasiAttivita.json')))
Verifica 'accenti letti giusti' (@($mf.Dati.fasi[0].attivita | Where-Object { $_.nome -ceq $attDiProva }).Count -eq 1)
$conBom = Join-Path $lavoro 'bom.json'
[IO.File]::WriteAllBytes($conBom, [byte[]](0xEF, 0xBB, 0xBF) + [IO.File]::ReadAllBytes((Join-Path $buona 'FasiAttivita.json')))
$mb = Read-MasterCodifica -Percorso $conBom
Verifica 'BOM accettato, testo senza BOM' ($mb.Dati.versione -eq '2099-01-01.1' -and $mb.Testo[0] -eq '{')
$rotto = Join-Path $lavoro 'rotto.json'
[IO.File]::WriteAllBytes($rotto, [byte[]](0x7B, 0x22, 0x61, 0x22, 0x3A, 0x22, 0xC3, 0x28, 0x22, 0x7D))
$rifiutato = $false; try { $null = Read-MasterCodifica -Percorso $rotto } catch { $rifiutato = $true }
Verifica 'byte non UTF-8 rifiutati' $rifiutato

# ---------------------------------------------------------------- E. master guasti
Write-Host 'E. -Prova rossa sui master guasti'
$guasti = [ordered]@{
    'basatoSu di un altro master delle fasi' = { param($m) $m.L.basatoSu.impronta = ('ef' * 32) }
    'codice doppio'                         = { param($m) $m.L.lavorazioni[3].codice = 'LAV90001' }
    'coppia fase-attivita assente'          = { param($m) $m.L.lavorazioni[3].attivita = 'Inesistente' }
    'sostituitaDa verso un codice assente'  = { param($m) $m.L.lavorazioni[2].sostituitaDa = 'LAV99999' }
    'fase doppia'                           = { param($m) $m.F.fasi[1].nome = 'Fase uno' }
    'attivita doppia nella fase'            = { param($m) $m.F.fasi[0].attivita[1].nome = $attDiProva }
    'cambio di sole maiuscole sull attivita' = { param($m) $m.L.lavorazioni[0].attivita = "attivit${a_} di prova" }
    'codice fuori forma'                    = { param($m) $m.L.lavorazioni[1].codice = 'LAV9002' }
    'tipo fuori elenco'                     = { param($m) $m.L.lavorazioni[1].tipo = 'Nolo' }
    'ambito fuori elenco'                   = { param($m) $m.F.fasi[2].ambito = 'altro' }
    'lavorazione senza fase'                = { param($m) $m.L.lavorazioni[3].fasi = @() }
}
$n = 0
foreach ($k in $guasti.Keys) {
    $n++; $m = Nuovo-Master; & $guasti[$k] $m
    $c = Cartella-Master "guasto$n" $m
    $r = Lancia $carica @('-CartellaMaster', $c, '-Prova')
    Verifica "rosso: $k" ($r.Codice -eq 1 -and $r.Testo -match 'MASTER NON VALIDO') "codice $($r.Codice)"
}

# ---------------------------------------------------------------- F. carico con database finto
Write-Host 'F. Carico con un database finto'
$registro = Join-Path $lavoro 'chiamate.jsonl'
$finto = @"
param(`$Procedura, `$Json, `$ImprontaFile)
Add-Content -LiteralPath `$env:FINTO_REGISTRO -Value ([pscustomobject]@{ p = `$Procedura; n = `$Json.Length; h = `$ImprontaFile; j = `$Json } | ConvertTo-Json -Compress -Depth 3)
if (`$Procedura -eq 'codifica.CaricaFasiAttivita') { return [ordered]@{ Esito = 'caricato'; Versione = 'v'; Fasi = [int]`$env:FINTO_FASI; Attivita = 3; Nuove = 6; Cambiate = 0; Uscite = 0 } }
if (`$env:FINTO_ERRORE) { throw 'errore finto della procedura' }
return [ordered]@{ Esito = 'caricato'; Versione = 'v'; Lavorazioni = 4; LavorazioniFasi = 5; Nuove = 4; Cambiate = 0; Uscite = 0 }
"@
$fintoFile = Join-Path $lavoro 'Finto.ps1'; Set-Content -LiteralPath $fintoFile -Value $finto -Encoding utf8
$lanciaFinto = Join-Path $lavoro 'LanciaFinto.ps1'
Set-Content -LiteralPath $lanciaFinto -Encoding utf8 -Value @"
param([string] `$Cartella)
& '$carica' -CartellaMaster `$Cartella -EsecutoreFinto ([scriptblock]::Create((Get-Content -Raw -LiteralPath '$fintoFile')))
exit `$LASTEXITCODE
"@
$env:FINTO_FASI = '3'; $env:FINTO_ERRORE = ''; $env:FINTO_REGISTRO = $registro
$r = Lancia $lanciaFinto @('-Cartella', $buona)
Verifica 'riuscito: codice 0' ($r.Codice -eq 0) "codice $($r.Codice)`n$($r.Testo)"
$ch = @(Get-Content -LiteralPath $registro | ForEach-Object { $_ | ConvertFrom-Json })
Verifica 'due chiamate, prima le fasi poi le lavorazioni' ($ch.Count -eq 2 -and $ch[0].p -eq 'codifica.CaricaFasiAttivita' -and $ch[1].p -eq 'codifica.CaricaLavorazioni')
$mlv = Read-MasterCodifica -Percorso (Join-Path $buona 'Lavorazioni.json')
Verifica 'testo e impronta mandati = quelli del file' ($ch.Count -eq 2 -and $ch[0].j -ceq $mf.Testo -and $ch[0].h -ceq $mf.ImprontaFile -and $ch[1].j -ceq $mlv.Testo -and $ch[1].h -ceq $mlv.ImprontaFile)
Verifica 'impronta: 64 cifre esadecimali minuscole' ($ch.Count -eq 2 -and $ch[0].h -cmatch '^[0-9a-f]{64}$')
$env:FINTO_FASI = '2'; $env:FINTO_REGISTRO = (Join-Path $lavoro 'chiamate2.jsonl')
$r = Lancia $lanciaFinto @('-Cartella', $buona)
Verifica 'numeri diversi dalla previsione: codice 5' ($r.Codice -eq 5 -and $r.Testo -match 'diverse dalla previsione') "codice $($r.Codice)"
$env:FINTO_FASI = '3'; $env:FINTO_ERRORE = '1'; $env:FINTO_REGISTRO = (Join-Path $lavoro 'chiamate3.jsonl')
$r = Lancia $lanciaFinto @('-Cartella', $buona)
Verifica 'procedura che si ferma: codice 4' ($r.Codice -eq 4 -and $r.Testo -match 'ERRORE dalla procedura') "codice $($r.Codice)"
[Environment]::SetEnvironmentVariable('FINTO_FASI', $null); [Environment]::SetEnvironmentVariable('FINTO_ERRORE', $null)
$registro4 = Join-Path $lavoro 'chiamate4.jsonl'; $env:FINTO_REGISTRO = $registro4
$c = Cartella-Master 'guastoF' (& { $m = Nuovo-Master; $m.L.basatoSu.impronta = ('ef' * 32); $m })
$r = Lancia $lanciaFinto @('-Cartella', $c)
Verifica 'master guasto: nessuna chiamata al database' ($r.Codice -eq 1 -and -not (Test-Path $registro4))
[Environment]::SetEnvironmentVariable('FINTO_REGISTRO', $null)

# ---------------------------------------------------------------- G. confronto
Write-Host 'G. Confronto chiave per chiave'
function Tabella-Da($m) {
    [pscustomobject]@{
        fasi = @($m.F.fasi | ForEach-Object { [pscustomobject]@{ nome = $_.nome; ambito = $_.ambito; inUso = $_.inUso; nelMaster = $true } })
        attivita = @($m.F.fasi | ForEach-Object { $fn = $_.nome; $_.attivita | ForEach-Object { [pscustomobject]@{ fase = $fn; nome = $_.nome; inUso = $_.inUso; nelMaster = $true; origine = $_.origine } } })
        lavorazioni = @($m.L.lavorazioni | ForEach-Object { [pscustomobject]@{ codice = $_.codice; attivita = $_.attivita; nome = $_.nome; um = $_.um; tipo = $_.tipo; origine = $_.origine; inUso = $_.inUso; nelMaster = $true; sostituitaDa = $(if ($_.Contains('sostituitaDa')) { $_.sostituitaDa } else { $null }); fasi = @($_.fasi) } })
    }
}
$tUguale = Join-Path $lavoro 'tabella-uguale.json'; Scrivi $tUguale (Tabella-Da (Nuovo-Master))
$r = Lancia $confronta @('-CartellaMaster', $buona, '-TabellaJson', $tUguale)
Verifica 'uguale: codice 0, 0 differenze' ($r.Codice -eq 0 -and $r.Testo -match 'MASTER <-> TABELLA: 0 differenze') "codice $($r.Codice)"
Verifica 'conta le righe: fasi 3, attivita 3, lavorazioni 4, legami 5' ($r.Testo -match 'fasi 3, attivita 3, lavorazioni 4, legami 5')

$t = Tabella-Da (Nuovo-Master); $t.attivita[1].nome = 'Comune rinominata'
$tR = Join-Path $lavoro 'tabella-rinominata.json'; Scrivi $tR $t
$r = Lancia $confronta @('-CartellaMaster', $buona, '-TabellaJson', $tR)
Verifica 'attivita rinominata: codice 1, nominata' ($r.Codice -eq 1 -and $r.Testo -match "attivita solo nel master: 'Fase uno \| Comune'" -and $r.Testo -match "attivita solo nella tabella: 'Fase uno \| Comune rinominata'") "codice $($r.Codice)"

$t = Tabella-Da (Nuovo-Master); $t.lavorazioni[1].nome = 'Voce Comune'
$tM = Join-Path $lavoro 'tabella-maiuscole.json'; Scrivi $tM $t
$r = Lancia $confronta @('-CartellaMaster', $buona, '-TabellaJson', $tM)
Verifica 'sole maiuscole: codice 1, nominata' ($r.Codice -eq 1 -and $r.Testo -match "lavorazione LAV90002, nome: master 'Voce comune', tabella 'Voce Comune'") "codice $($r.Codice)"

$t = Tabella-Da (Nuovo-Master); $t.lavorazioni[3].nelMaster = $false; $t.lavorazioni[0].fasi = @('Fase uno', 'Fase due')
$tU = Join-Path $lavoro 'tabella-uscita.json'; Scrivi $tU $t
$r = Lancia $confronta @('-CartellaMaster', $buona, '-TabellaJson', $tU)
Verifica 'riga uscita e fase in piu: codice 1, due differenze' ($r.Codice -eq 1 -and $r.Testo -match 'MASTER <-> TABELLA: 2 differenze' -and $r.Testo -match 'lavorazione solo nel master: LAV90004' -and $r.Testo -match "LAV90001, fase solo nella tabella: 'Fase due'") "codice $($r.Codice)"

$liste = [pscustomobject]@{
    fasi = @([pscustomobject]@{ Title = 'Fase uno'; InUso = $true }, [pscustomobject]@{ Title = 'Fase due'; InUso = $true }, [pscustomobject]@{ Title = 'Vecchia'; InUso = $false })
    attivita = @([pscustomobject]@{ Fase = 'Fase uno'; Title = $attDiProva; InUso = $true }, [pscustomobject]@{ Fase = 'Fase uno'; Title = 'Comune'; InUso = $true }, [pscustomobject]@{ Fase = 'Fase due'; Title = 'Comune'; InUso = $true })
}
$lJ = Join-Path $lavoro 'liste.json'; Scrivi $lJ $liste
$r = Lancia $confronta @('-CartellaMaster', $buona, '-TabellaJson', $tUguale, '-ListeJson', $lJ)
Verifica 'liste: 2 differenze note, stampate, codice 0' ($r.Codice -eq 0 -and $r.Testo -match 'MASTER <-> LISTE \(Fasi 3, Attivita 3\): 2 differenze' -and $r.Testo -match "fase solo nel master: 'vuota'" -and $r.Testo -match "fase solo nella lista: 'Vecchia'") "codice $($r.Codice)"

# ---------------------------------------------------------------- H. master vero (facoltativo)
if ($CartellaMasterVera) {
    Write-Host 'H. -Prova sul master vero (sola lettura)'
    $r = Lancia $carica @('-CartellaMaster', $CartellaMasterVera, '-Prova')
    Verifica 'master vero: codice 0' ($r.Codice -eq 0) "codice $($r.Codice)"
    ($r.Testo -split "`r?`n") | Where-Object { $_ -match 'versione|fasi |attivita |lavorazioni |legami' } | ForEach-Object { Write-Host "      $_" }
}

# ---------------------------------------------------------------- I. modulo per le Fatture, database finto
Write-Host 'I. Modulo per le Fatture con un database finto'
$script:chiamate = [System.Collections.Generic.List[object]]::new()
$fintoMod = { param($Procedura, $Parametri)
    $script:chiamate.Add([pscustomobject]@{ p = $Procedura; par = $Parametri })
    if ($Parametri.Contains('@Nome') -and $Parametri['@Nome'] -eq 'rosso') { $e = [Exception]::new('Una coppia fase e attivita che non c''e'''); $e.Data['Numero'] = 51012; throw $e }
    return , @(, @([pscustomobject]@{ Esito = 'prova riuscita, niente scritto'; Tipo = 'x' }))
}
$lancio = { param($blocco) try { & $blocco; $false } catch { $true } }
Verifica 'procedura fuori elenco rifiutata' (& $lancio { Invoke-ModificaCodifica -Procedura 'CaricaFasiAttivita' -Esecutore $fintoMod -Silenzioso })
Verifica 'parametro fuori elenco rifiutato' (& $lancio { Invoke-ModificaCodifica -Procedura 'AggiungiFase' -Parametri @{ Nome = 'x'; Codice = 'LAV00001' } -Esecutore $fintoMod -Silenzioso })
Verifica '-Prova rifiutato dove la procedura non l''ha' (& $lancio { Invoke-ModificaCodifica -Procedura 'ApriVersione' -Parametri @{ Motivo = 'm'; Decisione = 'd' } -Prova -Esecutore $fintoMod -Silenzioso })
$script:chiamate.Clear()
$r = Invoke-ModificaCodifica -Procedura 'AggiungiLavorazione' -Parametri @{ Fasi = @('Fase uno', 'Fase due'); Attivita = 'Comune'; Nome = "Voce ${e_}"; UM = $m2; Tipo = 'Posa'; Origine = 'Prova' } -Prova -Chi 'per conto di prova' -Esecutore $fintoMod -Silenzioso
$c0 = $script:chiamate[0]
Verifica 'AggiungiLavorazione: nome della procedura, @Prova vero, @Chi' ($c0.p -eq 'codifica.AggiungiLavorazione' -and $c0.par['@Prova'] -eq $true -and $c0.par['@Chi'] -eq 'per conto di prova')
Verifica 'AggiungiLavorazione: fasi mandate come elenco JSON' ($c0.par['@Fasi'] -ceq '["Fase uno","Fase due"]') "$($c0.par['@Fasi'])"
Verifica 'esito: l''ultima riga restituita' ($r.Esito.Esito -eq 'prova riuscita, niente scritto' -and $null -eq $r.Errore)
$script:chiamate.Clear()
$null = Invoke-ModificaCodifica -Procedura 'CorreggiLavorazioni' -Parametri @{ Elenco = @([ordered]@{ codice = 'LAV90004'; um = 'ora' }) } -Esecutore $fintoMod -Silenzioso
Verifica 'CorreggiLavorazioni: elenco di uno resta un elenco JSON, @Prova falso' ($script:chiamate[0].par['@Elenco'] -ceq '[{"codice":"LAV90004","um":"ora"}]' -and $script:chiamate[0].par['@Prova'] -eq $false) "$($script:chiamate[0].par['@Elenco'])"
$r = Invoke-ModificaCodifica -Procedura 'AggiungiFase' -Parametri @{ Nome = 'rosso'; Ambito = 'cantiere' } -Esecutore $fintoMod -Silenzioso
Verifica 'errore del database riportato col numero, senza esito' ($r.Errore.Numero -eq 51012 -and $null -eq $r.Esito)
# esportazione dal database: tabelle e testi come li darebbe il database
$mInv = Nuovo-Master
$testiInv = [ordered]@{ fasiAttivita = [ordered]@{ versione = '2099-01-01.1'; descrizione = "Descrizione ${e_}"; mappaElencoPrecedente = @() }
                        lavorazioni = [ordered]@{ versione = '2099-01-01.2'; descrizione = 'Lavorazioni'; fileFasi = 'FasiAttivita.json' } } | ConvertTo-Json -Depth 5
$usc = Join-Path $lavoro 'esportazione'
$script:chiamate.Clear()
$fintoReg = { param($Procedura, $Parametri) $script:chiamate.Add([pscustomobject]@{ p = $Procedura; par = $Parametri }); return , @(, @([pscustomobject]@{ Esito = 'registrata' })) }
$ex = Export-MasterDalDatabase -Uscita $usc -Tabelle (Tabella-Da $mInv) -TestiJson $testiInv -Registra -Esecutore $fintoReg
Verifica 'esportazione: codice 0, conteggi 3/3/4/5' ($ex.Codice -eq 0 -and $ex.Riassunto.fasi -eq 3 -and $ex.Riassunto.attivita -eq 3 -and $ex.Riassunto.lavorazioni -eq 4 -and $ex.Riassunto.legami -eq 5) "codice $($ex.Codice) $($ex.Errore)"
$fe = Join-Path $usc 'FasiAttivita.json'; $le = Join-Path $usc 'Lavorazioni.json'
$shaF = if (Test-Path $fe) { (Get-FileHash -Algorithm SHA256 $fe).Hash.ToLowerInvariant() } else { '' }
$shaL = if (Test-Path $le) { (Get-FileHash -Algorithm SHA256 $le).Hash.ToLowerInvariant() } else { '' }
Verifica 'SHA-256 del riassunto = quelli dei file scritti' ($shaF -eq $ex.Riassunto.sha256Fasi -and $shaL -eq $ex.Riassunto.sha256Lavorazioni)
$reg = @($script:chiamate | Where-Object { $_.p -eq 'codifica.RegistraEsportazione' })
Verifica '-Registra: RegistraEsportazione con gli SHA-256 dei file' ($reg.Count -eq 1 -and $reg[0].par['@Sha256Fasi'] -eq $shaF -and $reg[0].par['@Sha256Lavorazioni'] -eq $shaL -and $reg[0].par['@ImprontaFasi'] -eq $ex.Riassunto.improntaFasi)
$mlE = Read-MasterCodifica -Percorso $le; $mfE = Read-MasterCodifica -Percorso $fe
Verifica 'i file esportati passano i controlli del carico, basatoSu compreso' ((Test-MasterCodifica -Fasi $mfE -Lavorazioni $mlE).Errori.Count -eq 0)
$diffE = Compare-CodificaTabella -Fasi $mfE -Lavorazioni $mlE -Tabella (Tabella-Da $mInv)
Verifica 'i file esportati = le tabelle, chiave per chiave' ($diffE.Count -eq 0) "$($diffE.Count) differenze"
$script:chiamate.Clear()
$ex2 = Export-MasterDalDatabase -Uscita $usc -Tabelle (Tabella-Da $mInv) -TestiJson ($testiInv -replace '2099-01-01\.2', '2099-01-01.3') -Registra -Esecutore $fintoReg
Verifica 'file diverso gia'' presente: codice 3, niente registrato' ($ex2.Codice -eq 3 -and $script:chiamate.Count -eq 0) "codice $($ex2.Codice)"

# ---------------------------------------------------------------- J. esportatore Python
Write-Host 'J. Esportatore Python (CollaudoCodificaEsporta.py)'
$pyArg = @('-I', (Join-Path $qui 'CollaudoCodificaEsporta.py'))
if ($CartellaMasterVera) { $pyArg += @('--master', $CartellaMasterVera) }
$pyCmd = if (Get-Command py -ErrorAction SilentlyContinue) { @('py', '-3') } else { @('python') }
$pyOut = & $pyCmd[0] @($pyCmd | Select-Object -Skip 1) @pyArg 2>&1 | Out-String
Verifica 'collaudo Python: uscita 0' ($LASTEXITCODE -eq 0) $pyOut
($pyOut -split "`r?`n") | Where-Object { $_ -match '^\d+ OK|F[12] |conteggi|SHA-256' } | ForEach-Object { Write-Host "      $_" }

# ---------------------------------------------------------------- K. token: rinnovo dell'accesso Azure delle sessioni
# Modulo d'accesso finto (registra la risorsa chiesta) e az finto (da' un token finto): nessuna
# chiamata vera ad Azure. La variabile d'ambiente si rimette com'era alla fine.
Write-Host 'K. Token del database e accesso Azure delle sessioni'
$ambientePrima = [Environment]::GetEnvironmentVariable('LLITALIA_MODULO_ACCESSO_AZURE')
$global:ChiamateAccessoFinto = @()
$fintoAccesso = Join-Path $lavoro 'AccessoFinto.psm1'
[IO.File]::WriteAllText($fintoAccesso, "function Confirm-AccessoAzureSessioni { param([string] `$Risorsa) `$global:ChiamateAccessoFinto += `$Risorsa; [pscustomobject]@{ Stato = 'Valido' } }`nExport-ModuleMember -Function Confirm-AccessoAzureSessioni`n")
function global:az { $global:LASTEXITCODE = 0; '{"accessToken":"token-finto"}' }
try {
    $env:LLITALIA_MODULO_ACCESSO_AZURE = $fintoAccesso
    $tk = Get-TokenCodifica -Token 'passato'
    Verifica 'con -Token: token passato, modulo d''accesso non chiamato' ($tk -eq 'passato' -and $global:ChiamateAccessoFinto.Count -eq 0)
    $tk = Get-TokenCodifica
    Verifica 'con il modulo: accesso confermato una volta, per il database, poi token da az' ($tk -eq 'token-finto' -and $global:ChiamateAccessoFinto.Count -eq 1 -and $global:ChiamateAccessoFinto[0] -eq 'https://database.windows.net/') "chiamate: $($global:ChiamateAccessoFinto -join ', ')"
    $global:ChiamateAccessoFinto = @()
    $env:LLITALIA_MODULO_ACCESSO_AZURE = Join-Path $lavoro 'NonCe.psm1'
    $tk = Get-TokenCodifica
    Verifica 'modulo indicato ma assente: come prima (token da az, nessun accesso)' ($tk -eq 'token-finto' -and $global:ChiamateAccessoFinto.Count -eq 0)

    # Ricerca per cartelle, come sul server: <radice>\Script\AppAzureSessioni.psm1 accanto a
    # <radice>\DatabaseEsercizio\ e sopra <radice>\DatabaseEsercizio\OriginaleDatabase\.
    [Environment]::SetEnvironmentVariable('LLITALIA_MODULO_ACCESSO_AZURE', '')  # vuota = non indicata
    $radice = Join-Path $lavoro 'Server'
    $copie = @((Join-Path $radice 'DatabaseEsercizio'), (Join-Path $radice 'DatabaseEsercizio\OriginaleDatabase'))
    foreach ($c in $copie) { $null = New-Item -ItemType Directory -Force -Path $c; Copy-Item -LiteralPath $modulo -Destination $c }
    $null = New-Item -ItemType Directory -Force -Path (Join-Path $radice 'Script')
    Copy-Item -LiteralPath $fintoAccesso -Destination (Join-Path $radice 'Script\AppAzureSessioni.psm1')
    foreach ($c in $copie) {
        $global:ChiamateAccessoFinto = @()
        Import-Module (Join-Path $c 'Codifica.psm1') -Force
        $tk = Get-TokenCodifica
        Verifica "copia in $([IO.Path]::GetFileName($c)): trova Script\AppAzureSessioni.psm1 e lo chiama" ($tk -eq 'token-finto' -and $global:ChiamateAccessoFinto.Count -eq 1)
    }
    $senza = Join-Path $lavoro 'Repository\funzioni\strumenti'
    $null = New-Item -ItemType Directory -Force -Path $senza
    Copy-Item -LiteralPath $modulo -Destination $senza
    $global:ChiamateAccessoFinto = @()
    Import-Module (Join-Path $senza 'Codifica.psm1') -Force
    $tk = Get-TokenCodifica
    Verifica 'copia senza cartella Script vicina: come prima' ($tk -eq 'token-finto' -and $global:ChiamateAccessoFinto.Count -eq 0)
} finally {
    # L'az finto resta fino alla fine del collaudo, che finisce subito dopo.
    [Environment]::SetEnvironmentVariable('LLITALIA_MODULO_ACCESSO_AZURE', $ambientePrima)
    Import-Module $modulo -Force
}
Write-Host ''
Write-Host ("Collaudo: {0} OK, {1} KO" -f $script:ok, $script:ko)
if ($script:ko -gt 0) { exit 1 }
exit 0
