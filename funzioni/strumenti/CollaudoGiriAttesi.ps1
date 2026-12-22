<#
Collaudo di GiriAttesiDatabase.sql su un LocalDB proprio (dati inventati). Solo ASCII.

  pwsh -File funzioni/strumenti/CollaudoGiriAttesi.ps1 -Istanza <nome> -Cartella <cartella vuota>

Crea l'istanza se manca, un database nuovo nella cartella data e giri.Esiti com'e' in
esercizio; alla fine ferma l'istanza. Non cancella niente. Non tocca altre istanze: si
rifiuta di partire con MSSQLLocalDB. Mai su Azure.

PREVISIONE, scritta prima di girarlo:
  1  lo script passa due volte di fila senza errori; 5 permessi, 0 giri, 0 accesi, 0 partenze;
  2  ScriviAttesa: giro fuori elenco 51001; partenza di due giorni fa 51002; la stessa
     partenza due volte = 1 riga; spostata = la vecchia annullata, 1 valida; NULL = 0
     valide; tornata com'era = di nuovo valida, senza una riga in piu';
  3  una partenza passata, e una fra 3 minuti, restano valide quando arriva la successiva;
  4  AccendiGiro: senza cadenza ne' partenze 51003; con una partenza futura si accende;
     riacceso, AttivoDal non cambia; a mano Acceso = 1 senza AttivoDal: errore 547;
  5  battito: 3 chiamate = 1 riga, l'ultima vince; un esito fuori elenco: errore 547;
  6  esito del controllo sul PC: senza battito dell'app nessuna riga restituita; due chiamate =
     1 riga sua, l'ultima vince; restituisce il battito con i minuti (0) e non lo cambia; un
     esito fuori elenco: 547 e la riga di prima resta; senza esito legge e non scrive; un
     testo di 1200 caratteri si ferma a 1000;
  7  giri_app: legge l'elenco e scrive il battito; NON scrive giri.Esiti, ne' una partenza,
     ne' l'esito del controllo, ne' accende un giro (229). giri_controllo: esegue le sue due
     procedure; NON accende, NON scrive il battito, NON legge, scrive o cancella nessuna delle
     tre tabelle (229); gli oggetti che vede nel database sono quelle due procedure e basta;
  8  un nome in elenco scritto con maiuscole diverse e' lo stesso giro.
#>
param([Parameter(Mandatory)][string] $Istanza, [Parameter(Mandatory)][string] $Cartella)
$ErrorActionPreference = 'Stop'
if ($Istanza -match 'MSSQLLocalDB') { throw 'Serve un''istanza propria, non quella predefinita.' }
$script:Verdi = 0; $script:Rossi = 0
function Verifica([string] $Cosa, [bool] $Vero, $Visto = '') {
    if ($Vero) { $script:Verdi++; Write-Host "  ok    $Cosa" } else { $script:Rossi++; Write-Host "  ROSSO $Cosa  [visto: $Visto]" }
}
$elenco = & sqllocaldb info
if ($elenco -notcontains $Istanza) { & sqllocaldb create $Istanza | Write-Host; if ($LASTEXITCODE) { throw 'istanza non creata' } }
& sqllocaldb start $Istanza | Write-Host
$nome = 'CollaudoGiri' + (Get-Date -Format 'yyyyMMddHHmmss')
function Apri([string] $Database) { $c = [System.Data.SqlClient.SqlConnection]::new("Server=(localdb)\$Istanza;Database=$Database;Integrated Security=True;Connection Timeout=60"); $c.Open(); $c }
function Chiedi([string] $Testo) {
    $k = $script:C.CreateCommand(); $k.CommandText = $Testo; $k.CommandTimeout = 60
    $t = [System.Data.DataTable]::new(); $r = $k.ExecuteReader()
    try { $t.Load($r) } finally { $r.Dispose() }
    , $t
}
function Uno([string] $Testo) { (Chiedi $Testo).Rows[0][0] }
function Errore([string] $Testo) { try { $null = Chiedi $Testo; 0 } catch { $e = $_.Exception.GetBaseException(); if ($e -is [System.Data.SqlClient.SqlException]) { $e.Number } else { -1 } } }
function LanciaFile([string] $File) {
    foreach ($p in [regex]::Split((Get-Content -LiteralPath $File -Raw), '(?im)^\s*GO\s*$')) { if ($p -match '(?m)^\s*[^-\s]') { $ultimo = Chiedi $p } }
    , $ultimo
}
$m = Apri 'master'; $k = $m.CreateCommand()
$k.CommandText = "CREATE DATABASE [$nome] ON (NAME = d, FILENAME = '$(Join-Path $Cartella "$nome.mdf")') LOG ON (NAME = l, FILENAME = '$(Join-Path $Cartella "$nome.ldf")')"
$null = $k.ExecuteNonQuery(); $m.Dispose()
$script:C = Apri $nome
try {
    $null = Chiedi 'CREATE SCHEMA giri'
    $null = Chiedi @'
CREATE TABLE giri.Esiti (ID int IDENTITY(1,1) NOT NULL PRIMARY KEY, Title nvarchar(255) NOT NULL UNIQUE, Area nvarchar(255) NOT NULL, Giro nvarchar(255) NOT NULL,
  Inizio datetime2(0) NOT NULL, Fine datetime2(0) NULL, Esito nvarchar(50) NOT NULL CHECK (Esito IN (N'Ok', N'Con avvisi', N'Fermo')), Riepilogo nvarchar(max) NULL,
  DaFare nvarchar(max) NULL, UltimoAggiornamento datetime2(0) NOT NULL, CadenzaOre decimal(9,4) NULL);
'@
    $sql = Join-Path $PSScriptRoot 'GiriAttesiDatabase.sql'
    Write-Host '1. Lo script, due volte'
    $null = LanciaFile $sql; $r = LanciaFile $sql
    $permessi = @($r.Rows | Where-Object cosa -eq 'permesso').Count
    $altri = ($r.Rows | Where-Object cosa -ne 'permesso' | ForEach-Object { $_.valore }) -join ','
    Verifica '5 permessi, 0 giri, 0 accesi, 0 partenze' ($permessi -eq 5 -and $altri -eq '0,0,0') "$permessi / $altri"

    Write-Host '2. Le partenze previste'
    $null = Chiedi "INSERT INTO giri.Attesi (Area, Giro) VALUES (N'Prova', N'Giro uno'), (N'Prova', N'Giro due')"
    $valide = "SELECT COUNT(*) FROM giri.CorseAttese WHERE Giro = N'Giro uno' AND AnnullataIl IS NULL"
    $righe = "SELECT COUNT(*) FROM giri.CorseAttese WHERE Giro = N'Giro uno'"
    function Attesa([string] $Quando, [string] $Giro = 'Giro uno') { "DECLARE @a datetime2(0) = $Quando; EXEC giri.ScriviAttesa N'Prova', N'$Giro', @a" }
    $oggi = 'CONVERT(datetime2(0), CONVERT(date, SYSUTCDATETIME()))'
    $A = "DATEADD(DAY, 2, $oggi)"; $B = "DATEADD(DAY, 3, $oggi)"
    Verifica 'giro fuori elenco: 51001' ((Errore (Attesa $A 'Giro che non c''''e''''')) -eq 51001)
    Verifica 'partenza di due giorni fa: 51002' ((Errore (Attesa "DATEADD(DAY, -2, $oggi)")) -eq 51002)
    $null = Chiedi (Attesa $A); $null = Chiedi (Attesa $A)
    Verifica 'la stessa due volte: una riga' ((Uno $righe) -eq 1) (Uno $righe)
    $null = Chiedi (Attesa $B)
    Verifica 'spostata: due righe, una valida' ((Uno $righe) -eq 2 -and (Uno $valide) -eq 1) "$(Uno $righe)/$(Uno $valide)"
    $null = Chiedi (Attesa $A)
    Verifica 'tornata com''era: due righe, una valida' ((Uno $righe) -eq 2 -and (Uno $valide) -eq 1) "$(Uno $righe)/$(Uno $valide)"
    $null = Chiedi (Attesa 'NULL')
    Verifica 'nessuna partenza: 0 valide' ((Uno $valide) -eq 0) (Uno $valide)

    Write-Host '3. Le mancate restano'
    $null = Chiedi "INSERT INTO giri.CorseAttese (Area, Giro, Attesa) VALUES (N'Prova', N'Giro uno', DATEADD(HOUR, -1, SYSUTCDATETIME())), (N'Prova', N'Giro uno', DATEADD(MINUTE, 3, SYSUTCDATETIME()))"
    $null = Chiedi (Attesa $B)
    Verifica 'passata e fra 3 minuti restano, piu'' la nuova: 3 valide' ((Uno $valide) -eq 3) (Uno $valide)

    Write-Host '4. Accendere'
    Verifica 'senza cadenza ne'' partenze: 51003' ((Errore "EXEC giri.AccendiGiro N'Prova', N'Giro due', 1") -eq 51003)
    $null = Chiedi "EXEC giri.AccendiGiro N'Prova', N'Giro uno', 1"
    $prima = Uno "SELECT AttivoDal FROM giri.Attesi WHERE Giro = N'Giro uno' AND Acceso = 1"
    Start-Sleep -Milliseconds 1100
    $null = Chiedi "EXEC giri.AccendiGiro N'Prova', N'Giro uno', 1"
    Verifica 'riacceso: la data non si sposta' ((Uno "SELECT AttivoDal FROM giri.Attesi WHERE Giro = N'Giro uno'") -eq $prima)
    Verifica 'acceso a mano senza data: 547' ((Errore "UPDATE giri.Attesi SET Acceso = 1 WHERE Giro = N'Giro due'") -eq 547)

    Write-Host '5. Il battito'
    Verifica 'controllo dell''app mai acceso: nessuna riga' ((Chiedi 'EXEC giri.ScriviEsitoControllo').Rows.Count -eq 0)
    $null = Chiedi "EXEC giri.ScriviControlloApp N'Fermo', N'uno', N'da fare'"
    $null = Chiedi "EXEC giri.ScriviControlloApp N'Con avvisi', N'due'"
    $null = Chiedi "EXEC giri.ScriviControlloApp N'Ok', N'tre', N''"
    $battiti = (Chiedi 'SELECT Area, Giro, Esito, Riepilogo, DaFare, CadenzaOre FROM giri.Esiti')
    Verifica 'tre chiamate: una riga, l''ultima' ($battiti.Rows.Count -eq 1 -and $battiti.Rows[0].Esito -eq 'Ok' -and $battiti.Rows[0].Riepilogo -eq 'tre' -and $battiti.Rows[0].DaFare -is [DBNull] -and $battiti.Rows[0].CadenzaOre -eq 0.25)
    Verifica 'esito fuori elenco: 547' ((Errore "EXEC giri.ScriviControlloApp N'Boh'") -eq 547)

    Write-Host '6. L''esito del controllo sul PC'
    $mia = "SELECT Area, Giro, Esito, Riepilogo, DaFare, CadenzaOre FROM giri.Esiti WHERE Area = N'Sistema'"
    $null = Chiedi "EXEC giri.ScriviEsitoControllo N'Fermo', N'uno', N'da fare'"
    $letto = Chiedi "EXEC giri.ScriviEsitoControllo N'Ok', N'due', N''"
    $r = (Chiedi $mia).Rows
    Verifica 'due chiamate: una riga sua, l''ultima' ($r.Count -eq 1 -and $r[0].Giro -eq 'Controllo dei giri sul PC 24/7' -and $r[0].Esito -eq 'Ok' -and $r[0].Riepilogo -eq 'due' -and $r[0].DaFare -is [DBNull] -and $r[0].CadenzaOre -eq 0.5)
    Verifica 'restituisce il battito dell''app, 0 minuti fa' ($letto.Rows.Count -eq 1 -and $letto.Rows[0].Esito -eq 'Ok' -and $letto.Rows[0].MinutiFa -eq 0 -and ($letto.Columns.ColumnName -join ',') -eq 'Inizio,MinutiFa,Esito,DaFare') ($letto.Columns.ColumnName -join ',')
    Verifica 'il battito non cambia' ((Uno "SELECT COUNT(*) FROM giri.Esiti WHERE Area = N'App' AND Riepilogo = N'tre'") -eq 1)
    Verifica 'esito fuori elenco: 547, la riga di prima resta' ((Errore "EXEC giri.ScriviEsitoControllo N'Boh', N'tre'") -eq 547 -and (Chiedi $mia).Rows[0].Riepilogo -eq 'due')
    $letto = Chiedi "EXEC giri.ScriviEsitoControllo NULL, N'quattro'"
    Verifica 'senza esito: legge il battito e non scrive' ($letto.Rows.Count -eq 1 -and (Chiedi $mia).Rows[0].Riepilogo -eq 'due')
    $null = Chiedi "UPDATE giri.Esiti SET Inizio = DATEADD(MINUTE, -50, Inizio) WHERE Area = N'App'; DECLARE @t nvarchar(max) = REPLICATE(CONVERT(nvarchar(max), N'x'), 1200); EXEC giri.ScriviEsitoControllo N'Con avvisi', @t, @t"
    $letto = Chiedi 'EXEC giri.ScriviEsitoControllo'
    Verifica 'battito vecchio: 50 minuti; testi lunghi fermi a 1000' ($letto.Rows[0].MinutiFa -eq 50 -and (Uno "SELECT LEN(Riepilogo) + LEN(DaFare) FROM giri.Esiti WHERE Area = N'Sistema'") -eq 2000) $letto.Rows[0].MinutiFa

    Write-Host '7. I ruoli'
    $null = Chiedi 'CREATE USER ProvaApp WITHOUT LOGIN; ALTER ROLE giri_app ADD MEMBER ProvaApp; CREATE USER ProvaControllo WITHOUT LOGIN; ALTER ROLE giri_controllo ADD MEMBER ProvaControllo;'
    function Come([string] $Utente, [string] $Testo) { $null = Chiedi "EXECUTE AS USER = '$Utente'"; try { Errore $Testo } finally { $null = Chiedi 'REVERT' } }
    $insEsiti = "INSERT INTO giri.Esiti (Title, Area, Giro, Inizio, Esito, UltimoAggiornamento) VALUES (N'x', N'x', N'x', SYSUTCDATETIME(), N'Ok', SYSUTCDATETIME())"
    $casi = @(
        @('ProvaApp', 'SELECT * FROM giri.Attesi', 0), @('ProvaApp', 'SELECT * FROM giri.CorseAttese', 0), @('ProvaApp', "EXEC giri.ScriviControlloApp N'Ok'", 0),
        @('ProvaApp', $insEsiti, 229), @('ProvaApp', (Attesa $B), 229), @('ProvaApp', "EXEC giri.AccendiGiro N'Prova', N'Giro uno', 0", 229),
        @('ProvaControllo', (Attesa $B), 0), @('ProvaControllo', "EXEC giri.AccendiGiro N'Prova', N'Giro uno', 0", 229),
        @('ProvaControllo', "UPDATE giri.Attesi SET TolleranzaMinuti = 60", 229), @('ProvaControllo', "EXEC giri.ScriviControlloApp N'Ok'", 229),
        @('ProvaControllo', 'DELETE FROM giri.CorseAttese', 229),
        @('ProvaApp', "EXEC giri.ScriviEsitoControllo N'Ok'", 229), @('ProvaControllo', "EXEC giri.ScriviEsitoControllo N'Ok'", 0),
        @('ProvaControllo', 'SELECT * FROM giri.Esiti', 229), @('ProvaControllo', $insEsiti, 229), @('ProvaControllo', "UPDATE giri.Esiti SET Esito = N'Ok'", 229), @('ProvaControllo', 'DELETE FROM giri.Esiti', 229),
        @('ProvaControllo', 'SELECT * FROM giri.Attesi', 229), @('ProvaControllo', 'SELECT * FROM giri.CorseAttese', 229), @('ProvaControllo', 'UPDATE giri.CorseAttese SET AnnullataIl = NULL', 229)
    )
    foreach ($caso in $casi) { $v = Come $caso[0] $caso[1]; Verifica "$($caso[0]): $($caso[1].Substring(0, [Math]::Min(60, $caso[1].Length))) -> $($caso[2])" ($v -eq $caso[2]) $v }

    $null = Chiedi "EXECUTE AS USER = 'ProvaControllo'"
    try { $visti = ((Chiedi 'SELECT name FROM sys.objects WHERE is_ms_shipped = 0 ORDER BY name').Rows | ForEach-Object { $_.name }) -join ',' } finally { $null = Chiedi 'REVERT' }
    Verifica 'giri_controllo vede solo le sue due procedure' ($visti -eq 'ScriviAttesa,ScriviEsitoControllo') $visti

    Write-Host '8. Maiuscole'
    Verifica 'stesso giro con maiuscole diverse' ((Errore "DECLARE @a datetime2(0) = $B; EXEC giri.ScriviAttesa N'PROVA', N'giro UNO', @a") -eq 0)
} finally {
    $script:C.Dispose(); [System.Data.SqlClient.SqlConnection]::ClearAllPools()
    & sqllocaldb stop $Istanza | Write-Host
}
Write-Host "Verdi $($script:Verdi), rossi $($script:Rossi). Database lasciato in $Cartella ($nome)."
exit ([int]($script:Rossi -gt 0))
