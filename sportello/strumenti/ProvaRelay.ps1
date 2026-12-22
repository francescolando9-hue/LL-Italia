<#
.SYNOPSIS
  Lancia la prova breve col relay vero (prova-relay.mjs), a sportello fermo.

.DESCRIPTION
  Si lancia sul PC dello sportello, da PowerShell 7 come amministratore, dopo la fase
  Crea di CreaSportelloAzure.ps1 e prima di accendere l'attivita'. Legge la chiave
  "ascolta" dal file del PC e la chiave "chiedi" da Azure (sola lettura), le passa al
  solo processo della prova e poi le toglie. Non le stampa e non le scrive. Non cambia
  niente in Azure: fa passare dal relay circa 8 MB di file inventati.

  Esce con 0 se i sette passi riescono, con 1 se no.
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)] [string] $Sottoscrizione,
  [Parameter(Mandatory = $true)] [string] $GruppoRisorse,
  [Parameter(Mandatory = $true)] [string] $NomeSpazio,
  [Parameter(Mandatory = $true)] [string] $CartellaChiavi,
  [Parameter(Mandatory = $true)] [string] $Node,
  [string] $NomeConnessione = 'sportello'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $Node -PathType Leaf)) { throw "Node non trovato: ${Node}" }
$fileAscolta = Join-Path $CartellaChiavi 'RelayAscolta.chiave'
if (-not (Test-Path -LiteralPath $fileAscolta)) { throw 'Manca RelayAscolta.chiave nella cartella delle chiavi: serve prima la fase Crea.' }

$ErrorActionPreference = 'Continue' # az scrive avvisi su stderr: non devono fermare lo script
$uscita = & az relay hyco authorization-rule keys list --resource-group $GruppoRisorse --namespace-name $NomeSpazio --hybrid-connection-name $NomeConnessione --name chiedi --subscription $Sottoscrizione -o json 2>$null
$codice = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($codice -ne 0) { throw "az non ha letto la chiave chiedi (codice ${codice}): controlla l'accesso con az login." }

$esito = 1
try {
  $env:PROVA_RELAY_ASCOLTA = [System.IO.File]::ReadAllText($fileAscolta).Trim()
  $env:PROVA_RELAY_CHIEDI = [string] (($uscita -join "`n") | ConvertFrom-Json).primaryKey
  & $Node (Join-Path $PSScriptRoot 'prova-relay.mjs') $NomeSpazio $NomeConnessione
  $esito = $LASTEXITCODE
} finally {
  $env:PROVA_RELAY_ASCOLTA = $null
  $env:PROVA_RELAY_CHIEDI = $null
}
exit $esito
