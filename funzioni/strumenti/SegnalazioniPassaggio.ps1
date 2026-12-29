#Requires -Version 7.0
<#
.SYNOPSIS
    Il passaggio delle segnalazioni dalla lista al database, e il ritorno indietro, un passo per volta.
    Versione 202612290200. Solo ASCII. Il lavoro sta in SegnalazioniPassaggio.psm1, accanto.

.DESCRIPTION
    EsportaLista       legge la lista e scrive -Cartella (nuova o vuota). Non scrive altrove.
    CopiaNelDatabase   legge -Cartella e scrive nel database. Senza -Scrivi e' la prova a secco.
    EsportaDatabase    legge dal database cio' che e' nato dopo la copia e scrive -Cartella.
    RiportaNellaLista  legge -Cartella e scrive nella lista. Senza -Scrivi e' la prova a secco.

    Si lancia con SEGNALAZIONI_ARCHIVIO su "fermo": se qualcuno scrive intanto, i passi si perderebbero.

    I passi sulla lista usano l'accesso del giro delle foto: -Configurazione e' il suo file (chiavi
    siteUrl, clientId, tenantId, thumbprint) e il certificato sta nel PC dove gira.
    I passi sul database usano il token di "az" di chi lancia. Nessun nome di server o di database e'
    predefinito; con -Scrivi si ripete il nome del database in -Conferma, e deve essere lo stesso.

    Codici d'uscita: 0 riuscito; 1 fermato da un controllo (niente scritto, o riscontro rosso sulla
    lista); 2 parametri; 3 token o accesso; 4 errore durante il lavoro (il database resta come prima).

.EXAMPLE
    pwsh -NoProfile -File .\SegnalazioniPassaggio.ps1 -Passo EsportaLista -Cartella <cartella nuova> -Configurazione <file>
.EXAMPLE
    pwsh -NoProfile -File .\SegnalazioniPassaggio.ps1 -Passo CopiaNelDatabase -Cartella <cartella> -Server <server> -Database <database>
.EXAMPLE
    pwsh -NoProfile -File .\SegnalazioniPassaggio.ps1 -Passo CopiaNelDatabase -Cartella <cartella> -Server <server> -Database <database> -Scrivi -Conferma <database>
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('EsportaLista', 'CopiaNelDatabase', 'EsportaDatabase', 'RiportaNellaLista')][string] $Passo,
    [Parameter(Mandatory)][string] $Cartella,
    [string] $Configurazione,
    [string] $Server,
    [string] $Database,
    [switch] $Scrivi,
    [string] $Conferma
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'SegnalazioniPassaggio.psm1') -Force

$sullaLista = $Passo -in 'EsportaLista', 'RiportaNellaLista'
if ($sullaLista -and -not $Configurazione) { Write-Host 'ERRORE: manca -Configurazione (il file del giro delle foto).'; exit 2 }
if (-not $sullaLista -and (-not $Server -or -not $Database)) { Write-Host 'ERRORE: mancano -Server e -Database.'; exit 2 }
if ($Scrivi -and $Passo -eq 'CopiaNelDatabase' -and $Conferma -cne $Database) { Write-Host "ERRORE: per scrivere serve -Conferma uguale a -Database ($Database)."; exit 2 }
if ($Scrivi -and $Passo -like 'Esporta*') { Write-Host 'ERRORE: -Scrivi non serve per esportare.'; exit 2 }
if ($Passo -in 'CopiaNelDatabase', 'RiportaNellaLista' -and -not (Test-Path -LiteralPath $Cartella)) { Write-Host "ERRORE: la cartella non c'e': $Cartella"; exit 2 }
$Cartella = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Cartella)

function Write-Numeri($Oggetto) {
    $coppie = if ($Oggetto -is [System.Collections.IDictionary]) { $Oggetto.GetEnumerator() } else { $Oggetto.PSObject.Properties }
    foreach ($c in $coppie) { Write-Host ('  {0,-24} {1}' -f $c.Name, $c.Value) }
}

$conn = $null; $accesso = $null
try {
    if ($sullaLista) {
        $cfg = [System.IO.File]::ReadAllText($Configurazione) | ConvertFrom-Json -AsHashtable
        Import-Module PnP.PowerShell
        $pnp = Connect-PnPOnline -Url $cfg['siteUrl'] -ClientId $cfg['clientId'] -Tenant $cfg['tenantId'] -Thumbprint $cfg['thumbprint'] -ReturnConnection
        $accesso = New-AccessoListePnP -Connessione $pnp
    }
    else {
        $token = ''
        if ($Server -notlike '(localdb)\*') {
            $token = az account get-access-token --resource https://database.windows.net/ --query accessToken -o tsv
            if ($LASTEXITCODE -ne 0 -or -not $token) { Write-Host 'ERRORE: az non ha dato il token. Lancia "az login" e riprova.'; exit 3 }
        }
        $conn = New-ConnessionePassaggio -Server $Server -Database $Database -Token $token
    }
} catch { Write-Host "ERRORE di accesso: $($_.Exception.GetBaseException().Message)"; exit 3 }

try {
    if ($Passo -like 'Esporta*') {
        $r = if ($sullaLista) { Export-ListaSegnalazioni -Accesso $accesso -Cartella $Cartella } else { Export-DatabaseSegnalazioni -Conn $conn -Cartella $Cartella }
        Write-Host "ESPORTATO in $Cartella"; Write-Numeri $r; exit 0
    }
    $r = if ($sullaLista) { Restore-CartellaNellaLista -Accesso $accesso -Cartella $Cartella -Scrivi:$Scrivi } else { Copy-CartellaNelDatabase -Cartella $Cartella -Conn $conn -Scrivi:$Scrivi }
    Write-Numeri $r.Numeri
    if ($r.PSObject.Properties['Avvisi']) { foreach ($a in $r.Avvisi) { Write-Host "AVVISO: $a" } }
    if (-not $r.Riuscita) {
        Write-Host "FERMATO: $($r.Arresti.Count) controlli rossi. $(if ($r.Scritto) { 'Le scritture fatte restano: si guarda, e si rilancia.' } else { 'Niente scritto.' })"
        $r.Arresti | Select-Object -First 30 | ForEach-Object { Write-Host "  - $_" }
        exit 1
    }
    Write-Host $(if ($r.Scritto) { 'FATTO, e riletto uguale.' } else { 'PROVA A SECCO riuscita: niente scritto.' })
    exit 0
}
catch { Write-Host "ERRORE: $($_.Exception.GetBaseException().Message)"; exit 4 }
finally { if ($conn) { $conn.Dispose() } }
