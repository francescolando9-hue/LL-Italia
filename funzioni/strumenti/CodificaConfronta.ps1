#Requires -Version 7.0
<#
.SYNOPSIS
    Confronta il master delle fasi, attivita e lavorazioni con le tabelle dello schema "codifica" e,
    se gliele si da', con le liste SharePoint "Fasi" e "Attivita". Chiave per chiave, in binario
    (un cambio di sole maiuscole e' una differenza). Sola lettura. Solo ASCII.

.DESCRIPTION
    La tabella si legge dal database (-Server, -Database, token di chi lancia o -Token) oppure da
    un'esportazione JSON gia' fatta (-TabellaJson, la forma di Export-TabelleCodifica; con -Salva la
    lettura dal database si scrive in quel formato). Le liste si leggono SOLO da un'esportazione
    (-ListeJson), fatta da chi le legge con la sua identita':
        { "fasi": [ { "Title": "...", "InUso": true } ],
          "attivita": [ { "Fase": "...", "Title": "...", "InUso": true } ] }

    Codici d'uscita: 0 master e tabella uguali; 1 almeno una differenza fra master e tabella;
    2 parametri o file; 3 token; 4 connessione. Le differenze con le liste si stampano e si contano
    ma non cambiano il codice: le liste sono copie in via di spegnimento, con differenze note.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string] $CartellaMaster,
    [string] $Server,
    [string] $Database,
    [string] $Token,
    [string] $TabellaJson,
    [string] $Salva,
    [string] $ListeJson
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'Codifica.psm1') -Force

try {
    $mf = Read-MasterCodifica -Percorso (Join-Path $CartellaMaster 'FasiAttivita.json')
    $ml = Read-MasterCodifica -Percorso (Join-Path $CartellaMaster 'Lavorazioni.json')
} catch { Write-Host "ERRORE nella lettura dei master: $($_.Exception.Message)"; exit 2 }
Write-Host ("Master: FasiAttivita.json {0} (SHA-256 {1}), Lavorazioni.json {2} (SHA-256 {3})" -f `
    $mf.Dati.versione, $mf.ImprontaFile.Substring(0, 12), $ml.Dati.versione, $ml.ImprontaFile.Substring(0, 12))

if ($TabellaJson) {
    if (-not (Test-Path -LiteralPath $TabellaJson -PathType Leaf)) { Write-Host "ERRORE: file non trovato: $TabellaJson"; exit 2 }
    $tab = Get-Content -LiteralPath $TabellaJson -Raw -Encoding utf8 | ConvertFrom-Json -Depth 20
    Write-Host "Tabella: dall'esportazione $TabellaJson"
} else {
    if (-not $Server -or -not $Database) { Write-Host 'ERRORE: servono -Server e -Database, oppure -TabellaJson.'; exit 2 }
    try { $tk = Get-TokenCodifica -Token $Token } catch { Write-Host "ERRORE: $($_.Exception.Message)"; exit 3 }
    try { $conn = New-ConnessioneCodifica -Server $Server -Database $Database -Token $tk }
    catch { Write-Host "ERRORE alla connessione: $($_.Exception.GetBaseException().Message)"; exit 4 }
    finally { Remove-Variable tk -ErrorAction SilentlyContinue }
    try { $tab = Export-TabelleCodifica -Connessione $conn } finally { $conn.Dispose() }
    Write-Host 'Tabella: letta dal database'
    if ($Salva) { $tab | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath $Salva -Encoding utf8; Write-Host "Esportazione scritta: $Salva" }
}
$nf = @($tab.fasi | Where-Object { $_.nelMaster }).Count
$na = @($tab.attivita | Where-Object { $_.nelMaster }).Count
$nl = @($tab.lavorazioni | Where-Object { $_.nelMaster }).Count
$nlf = (@($tab.lavorazioni | Where-Object { $_.nelMaster } | ForEach-Object { @($_.fasi).Count }) | Measure-Object -Sum).Sum
Write-Host ("Tabella, righe nel master: fasi {0}, attivita {1}, lavorazioni {2}, legami {3}" -f $nf, $na, $nl, [int]$nlf)

$dt = Compare-CodificaTabella -Fasi $mf -Lavorazioni $ml -Tabella $tab
Write-Host ''
Write-Host ("MASTER <-> TABELLA: {0} differenze" -f $dt.Count)
$dt | Select-Object -First 200 | ForEach-Object { Write-Host "  - $_" }

if ($ListeJson) {
    if (-not (Test-Path -LiteralPath $ListeJson -PathType Leaf)) { Write-Host "ERRORE: file non trovato: $ListeJson"; exit 2 }
    $liste = Get-Content -LiteralPath $ListeJson -Raw -Encoding utf8 | ConvertFrom-Json -Depth 20
    $dl = Compare-CodificaListe -Fasi $mf -Liste $liste
    Write-Host ''
    Write-Host ("MASTER <-> LISTE (Fasi {0}, Attivita {1}): {2} differenze" -f @($liste.fasi).Count, @($liste.attivita).Count, $dl.Count)
    $dl | Select-Object -First 200 | ForEach-Object { Write-Host "  - $_" }
}
if ($dt.Count -gt 0) { exit 1 }
exit 0
