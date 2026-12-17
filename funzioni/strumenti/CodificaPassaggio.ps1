#Requires -Version 7.0
<#
.SYNOPSIS
    Passaggio dell'originale di fasi, attivita e lavorazioni dai file al database: la parte che prepara
    e verifica. Il segno vero e proprio (codifica.Stato = 'database') lo mette CodificaPassaggio.sql,
    dopo, e solo se questo script e' finito con 0. Solo ASCII.

.DESCRIPTION
    Prima: CodificaDatabase.sql e CodificaOriginale.sql lanciati; l'ultimo carico dai file fatto con
    CodificaCarica.ps1 sugli STESSI file di -CartellaMaster.
    1. Legge i due master una volta ciascuno e fa i controlli sul file (come CodificaCarica).
    2. Si collega e verifica che l'ultimo carico sia proprio di questi byte (ImprontaFile = SHA-256).
    3. Confronta master e tabelle chiave per chiave, in binario: zero differenze o si ferma. Conta le
       lavorazioni con un'unita' fuori dall'elenco chiuso (non ferma).
    4. Con -Prova si ferma qui: niente scritto.
    5. codifica.PreparaPassaggio: testi, elenco delle unita', versione d'origine, sequenza dei codici.
    6. Esporta i due JSON dal database in -Uscita (cartella nuova o vuota) con CodificaEsporta.py e
       confronta gli SHA-256 coi file: devono essere gli stessi byte. Se si', RegistraEsportazione.

    Codici d'uscita: 0 pronto per CodificaPassaggio.sql; 1 master non valido o differenze chiave per
    chiave; 2 parametri o file; 3 token; 4 connessione o procedura; 5 l'ultimo carico non e' di questi
    file; 6 esportazione diversa dai file (niente registrato: non si passa).
    Il ritorno: finche' il segno non e' messo non c'e' niente da disfare (l'originale resta il file);
    dopo, CodificaRitornoFile.sql, possibile finche' dal database non si pubblica niente.

.EXAMPLE
    pwsh -NoProfile -File .\CodificaPassaggio.ps1 -CartellaMaster <cartella> -Server <server> -Database <database> -Uscita <cartella vuota> -Decisione "<chi e quando>" -Prova
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string] $CartellaMaster,
    [Parameter(Mandatory)][string] $Server,
    [Parameter(Mandatory)][string] $Database,
    [Parameter(Mandatory)][string] $Uscita,
    [Parameter(Mandatory)][string] $Decisione,
    [switch] $Prova,
    [string] $Chi,
    [string] $Token,
    [string] $Python
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'Codifica.psm1') -Force

try {
    $mf = Read-MasterCodifica -Percorso (Join-Path $CartellaMaster 'FasiAttivita.json')
    $ml = Read-MasterCodifica -Percorso (Join-Path $CartellaMaster 'Lavorazioni.json')
} catch { Write-Host "ERRORE nella lettura dei master: $($_.Exception.Message)"; exit 2 }
if ((Test-Path -LiteralPath $Uscita) -and @(Get-ChildItem -LiteralPath $Uscita -Force).Count -gt 0) {
    Write-Host "ERRORE: la cartella d'uscita deve essere nuova o vuota: $Uscita"; exit 2
}
Write-Host ("FasiAttivita.json  versione {0}  SHA-256 {1}" -f $mf.Dati.versione, $mf.ImprontaFile)
Write-Host ("Lavorazioni.json   versione {0}  SHA-256 {1}" -f $ml.Dati.versione, $ml.ImprontaFile)
$esame = Test-MasterCodifica -Fasi $mf -Lavorazioni $ml
if ($esame.Errori.Count -gt 0) { Write-Host "MASTER NON VALIDO: $($esame.Errori.Count) problemi."; $esame.Errori | Select-Object -First 20 | ForEach-Object { Write-Host "  - $_" }; exit 1 }
$p = $esame.Previsione
Write-Host ("Previsione: fasi {0}, attivita {1}, lavorazioni {2}, legami {3}" -f $p.Fasi, $p.Attivita, $p.Lavorazioni, $p.Legami)

try { $tk = Get-TokenCodifica -Token $Token } catch { Write-Host "ERRORE: $($_.Exception.Message)"; exit 3 }
try { $conn = New-ConnessioneCodifica -Server $Server -Database $Database -Token $tk }
catch { Write-Host "ERRORE alla connessione: $($_.Exception.GetBaseException().Message)"; exit 4 }
finally { Remove-Variable tk -ErrorAction SilentlyContinue }

try {
    # 2. l'ultimo carico e' di questi byte, e l'originale e' ancora il file
    $cmd = $conn.CreateCommand()
    $cmd.CommandText = @"
SELECT (SELECT TOP 1 ImprontaFile FROM codifica.Caricamenti WHERE Master = N'FasiAttivita.json' ORDER BY ID DESC) AS F,
       (SELECT TOP 1 ImprontaFile FROM codifica.Caricamenti WHERE Master = N'Lavorazioni.json' ORDER BY ID DESC) AS L,
       (SELECT Originale FROM codifica.Stato) AS O, (SELECT COUNT(*) FROM codifica.Versioni) AS V
"@
    $t = New-Object System.Data.DataTable; $rd = $cmd.ExecuteReader(); $t.Load($rd); $rd.Close()
    $r = $t.Rows[0]
    Write-Host ("Database: originale '{0}', versioni {1}" -f $r.O, $r.V)
    if ("$($r.O)" -ne 'file') { Write-Host "ERRORE: l'originale e' gia' il database."; exit 4 }
    if ("$($r.F)" -ne $mf.ImprontaFile -or "$($r.L)" -ne $ml.ImprontaFile) {
        Write-Host 'ERRORE: l''ultimo carico non e'' di questi file. Prima CodificaCarica.ps1 con la stessa cartella.'; exit 5
    }
    # 3. chiave per chiave
    $tab = Export-TabelleCodifica -Connessione $conn
    $diff = Compare-CodificaTabella -Fasi $mf -Lavorazioni $ml -Tabella $tab
    Write-Host "Confronto chiave per chiave: $($diff.Count) differenze"
    if ($diff.Count -gt 0) { $diff | Select-Object -First 30 | ForEach-Object { Write-Host "  - $_" }; exit 1 }
    # le unita' fuori dall'elenco chiuso: si contano, non fermano il passaggio
    $cmd = $conn.CreateCommand()
    $cmd.CommandText = @"
SELECT l.UM, COUNT(*) AS N, SUM(CAST(l.InUso AS int)) AS InUso FROM codifica.Lavorazioni l
WHERE l.NelMaster = 1 AND NOT EXISTS (SELECT 1 FROM codifica.UnitaMisura u WHERE u.UM = l.UM COLLATE Latin1_General_100_BIN2 AND u.InUso = 1)
GROUP BY l.UM ORDER BY l.UM
"@
    $u = New-Object System.Data.DataTable; $rd = $cmd.ExecuteReader(); $u.Load($rd); $rd.Close()
    $tot = 0; foreach ($x in $u.Rows) { $tot += [int]$x.N }
    Write-Host "Lavorazioni con unita' fuori elenco: $tot$(if ($tot -gt 0) { ' (quelle in uso fermano la prima pubblicazione finche'' non sono corrette)' })"
    foreach ($x in $u.Rows) { Write-Host ("  '{0}': {1} (in uso {2})" -f $x.UM, $x.N, $x.InUso) }
    if ($Prova) { Write-Host 'Prova: controlli superati, niente scritto.'; exit 0 }

    # 5. preparazione (se c'e' gia' una versione, e' gia' stata fatta: si passa all'esportazione)
    if ([int]$r.V -eq 0) {
        $pp = Invoke-ModificaCodifica -Connessione $conn -Procedura 'PreparaPassaggio' -Chi $Chi -Parametri @{
            JsonFasi = $mf.Testo; JsonLavorazioni = $ml.Testo; Decisione = $Decisione }
        if ($pp.Errore) { exit 4 }
    } else { Write-Host 'PreparaPassaggio gia'' fatto: passo all''esportazione.' }

    # 6. esportazione identica ai file
    $ex = Export-MasterDalDatabase -Connessione $conn -Uscita $Uscita -Python $Python
    if ($ex.Codice -ne 0) { exit 6 }
    $ugualeF = $ex.Riassunto.sha256Fasi -eq $mf.ImprontaFile
    $ugualeL = $ex.Riassunto.sha256Lavorazioni -eq $ml.ImprontaFile
    Write-Host ("Esportazione = file: FasiAttivita.json {0}, Lavorazioni.json {1}" -f $(if ($ugualeF) { 'SI' } else { 'NO' }), $(if ($ugualeL) { 'SI' } else { 'NO' }))
    if (-not ($ugualeF -and $ugualeL)) { Write-Host 'Esportazione diversa dai file: niente registrato, non si passa. Si confrontano i file in uscita coi master.'; exit 6 }
    $re = Invoke-ModificaCodifica -Connessione $conn -Procedura 'RegistraEsportazione' -Chi $Chi -Parametri @{
        ImprontaFasi = $ex.Riassunto.improntaFasi; ImprontaLavorazioni = $ex.Riassunto.improntaLavorazioni
        Sha256Fasi = $ex.Riassunto.sha256Fasi; Sha256Lavorazioni = $ex.Riassunto.sha256Lavorazioni }
    if ($re.Errore) { exit 4 }
} catch {
    $e = $_.Exception.GetBaseException()
    Write-Host ("ERRORE: {0}" -f $e.Message); exit 4
} finally { if ($conn) { $conn.Dispose() } }
Write-Host ''
Write-Host 'Pronto. Il segno lo mette CodificaPassaggio.sql (col si'' di Francesco).'
exit 0
