#Requires -Version 7.0
<#
.SYNOPSIS
    Carica il master delle fasi e attivita e quello delle lavorazioni nello schema "codifica" del
    database dei dati. Solo ASCII. Rieseguibile: con gli stessi file il database risponde "invariato".

.DESCRIPTION
    1. Legge FasiAttivita.json e Lavorazioni.json UNA volta ciascuno (copia ferma): l'impronta che
       manda e il testo che manda vengono dagli stessi byte.
    2. Fa sul file gli stessi controlli delle procedure e stampa la PREVISIONE (fasi, attivita,
       lavorazioni, legami lavorazione-fase). Se un controllo fallisce si ferma: codice 1.
    3. Con -Prova si ferma qui: nessuna connessione.
    4. Altrimenti prende il token (az, di chi lancia; oppure -Token), chiama prima
       codifica.CaricaFasiAttivita e poi codifica.CaricaLavorazioni, e stampa le due risposte.
       Se il database ha caricato numeri diversi dalla previsione lo dice: codice 5.

    Server e database si passano sempre: non stanno nel repository.

.EXAMPLE
    pwsh -NoProfile -File .\CodificaCarica.ps1 -CartellaMaster <cartella dei master> -Prova
.EXAMPLE
    pwsh -NoProfile -File .\CodificaCarica.ps1 -CartellaMaster <cartella dei master> -Server <server> -Database <database>

    Codici d'uscita: 0 riuscito (o invariato), 1 master non valido, 2 parametri o file, 3 token,
    4 connessione o procedura, 5 numeri caricati diversi dalla previsione.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string] $CartellaMaster,
    [string] $Server,
    [string] $Database,
    [switch] $Prova,
    [string] $Token,               # facoltativo: un token gia' preso (per esempio col certificato di un giro)
    [scriptblock] $EsecutoreFinto  # solo collaudo: sostituisce la connessione e le procedure
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'Codifica.psm1') -Force

try {
    $mf = Read-MasterCodifica -Percorso (Join-Path $CartellaMaster 'FasiAttivita.json')
    $ml = Read-MasterCodifica -Percorso (Join-Path $CartellaMaster 'Lavorazioni.json')
} catch {
    Write-Host "ERRORE nella lettura dei master: $($_.Exception.Message)"; exit 2
}
Write-Host ("FasiAttivita.json  versione {0}  file {1} byte  SHA-256 {2}" -f $mf.Dati.versione, $mf.Byte, $mf.ImprontaFile)
Write-Host ("Lavorazioni.json   versione {0}  file {1} byte  SHA-256 {2}" -f $ml.Dati.versione, $ml.Byte, $ml.ImprontaFile)

$esame = Test-MasterCodifica -Fasi $mf -Lavorazioni $ml
$p = $esame.Previsione
Write-Host ''
Write-Host 'PREVISIONE del carico (su tabelle vuote):'
Write-Host ("  fasi            {0}  ({1})" -f $p.Fasi, $p.FasiPerAmbito)
Write-Host ("  attivita        {0}" -f $p.Attivita)
Write-Host ("  lavorazioni     {0}  (in uso {1}, con sostituitaDa {2}, in piu' fasi {3})" -f $p.Lavorazioni, $p.LavorazioniInUso, $p.ConSostituitaDa, $p.ConPiuFasi)
Write-Host ("  legami lavorazione-fase {0}" -f $p.Legami)
if ($esame.Errori.Count -gt 0) {
    Write-Host ''
    Write-Host ("MASTER NON VALIDO: {0} problemi. Niente caricato." -f $esame.Errori.Count)
    $esame.Errori | Select-Object -First 50 | ForEach-Object { Write-Host "  - $_" }
    exit 1
}
Write-Host '  controlli sul file: tutti superati'

if ($Prova) { Write-Host ''; Write-Host 'Prova: nessuna connessione aperta, niente caricato.'; exit 0 }

$conn = $null
if (-not $EsecutoreFinto) {
    if (-not $Server -or -not $Database) { Write-Host 'ERRORE: servono -Server e -Database (oppure -Prova).'; exit 2 }
    try { $tk = Get-TokenCodifica -Token $Token } catch { Write-Host "ERRORE: $($_.Exception.Message)"; exit 3 }
    try { $conn = New-ConnessioneCodifica -Server $Server -Database $Database -Token $tk }
    catch { Write-Host "ERRORE alla connessione: $($_.Exception.GetBaseException().Message)"; Write-Host 'Niente caricato.'; exit 4 }
    finally { Remove-Variable tk -ErrorAction SilentlyContinue }
}

$codice = 0
try {
    Write-Host ''
    $r1 = Invoke-ProceduraCodifica -Connessione $conn -Procedura 'codifica.CaricaFasiAttivita' -Master $mf -Esecutore $EsecutoreFinto
    Write-Host ('FasiAttivita.json: ' + (($r1.GetEnumerator() | ForEach-Object { "$($_.Key) $($_.Value)" }) -join ', '))
    if ($r1['Esito'] -eq 'caricato' -and ([int]$r1['Fasi'] -ne $p.Fasi -or [int]$r1['Attivita'] -ne $p.Attivita)) {
        Write-Host 'ATTENZIONE: fasi o attivita caricate diverse dalla previsione.'; $codice = 5
    }
    $r2 = Invoke-ProceduraCodifica -Connessione $conn -Procedura 'codifica.CaricaLavorazioni' -Master $ml -Esecutore $EsecutoreFinto
    Write-Host ('Lavorazioni.json:  ' + (($r2.GetEnumerator() | ForEach-Object { "$($_.Key) $($_.Value)" }) -join ', '))
    if ($r2['Esito'] -eq 'caricato' -and ([int]$r2['Lavorazioni'] -ne $p.Lavorazioni -or [int]$r2['LavorazioniFasi'] -ne $p.Legami)) {
        Write-Host 'ATTENZIONE: lavorazioni o legami caricati diversi dalla previsione.'; $codice = 5
    }
} catch {
    $e = $_.Exception.GetBaseException()
    $num = if ($e -is [System.Data.SqlClient.SqlException]) { $e.Number } else { 'n/d' }
    Write-Host ("ERRORE dalla procedura (numero {0}): {1}" -f $num, $e.Message)
    Write-Host 'La procedura che si e'' fermata non ha scritto niente (una transazione sola).'
    $codice = 4
} finally {
    if ($conn) { $conn.Dispose() }
}
if ($codice -eq 0) { Write-Host ''; Write-Host 'Fatto. Riscontro: CodificaConfronta.ps1 con gli stessi master.' }
exit $codice
