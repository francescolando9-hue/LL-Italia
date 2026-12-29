#Requires -Version 7.0
<#
.SYNOPSIS
    Il passaggio delle segnalazioni dalla lista al database, e il ritorno indietro, un passo per volta.
    Versione 202612290410. Solo ASCII. Il lavoro sta in SegnalazioniPassaggio.psm1, accanto.

.DESCRIPTION
    EsportaLista       legge la lista e scrive -Cartella (nuova o vuota). Non scrive altrove.
    CopiaNelDatabase   legge -Cartella e scrive nel database. Senza -Scrivi e' la prova a secco.
    ConfermaCopia      legge -Cartella, un'esportazione NUOVA cominciata almeno 2 minuti dopo la copia, e
                       se e' uguale al database mette il segno di copia confermata. Senza il segno il
                       database non risponde all'app. Senza -Scrivi dice solo se si potrebbe.
    EsportaDatabase    legge dal database cio' che e' nato dopo la copia e scrive -Cartella.
    RiportaNellaLista  legge -Cartella e scrive nella lista. Senza -Scrivi e' la prova a secco. Mai dopo
                       che l'interruttore e' tornato su "lista": se la lista e' andata avanti si arresta.
    ConfermaRitorno    legge -Cartella, un'esportazione della LISTA fatta dopo RiportaNellaLista, e la
                       confronta col database com'e' adesso: se cio' che e' nato li' c'e' tutto, mette il
                       segno "riportata" e il database non risponde piu' all'app. Prima di rimettere
                       l'interruttore su "lista". Senza -Scrivi dice solo com'e'.
    RitiraConferma     toglie il segno di copia confermata, se non si e' passati da ConfermaRitorno.

    Copia: con SEGNALAZIONI_ARCHIVIO su "fermo", e dopo piu' di 2 minuti, il tempo che un invio gia'
    partito finisca. Ritorno: su "fermo-database". Se qualcuno scrive intanto, i passi si perderebbero.
    Per ripassare dopo un ritorno, prima si lancia SegnalazioniMettiDaParte.sql.

    I passi sulla lista usano l'accesso del giro delle foto: -Configurazione e' il suo file (chiavi
    siteUrl, clientId, tenantId, thumbprint) e il certificato sta nel PC dove gira.
    I passi sul database usano il token di "az" di chi lancia. Nessun nome di server o di database e'
    predefinito. Con -Scrivi si ripete in -Conferma dove si scrive: il nome del database, o per la lista
    l'indirizzo del sito (siteUrl) scritto in -Configurazione. Deve essere lo stesso.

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
    [Parameter(Mandatory)][ValidateSet('EsportaLista', 'CopiaNelDatabase', 'ConfermaCopia', 'EsportaDatabase', 'RiportaNellaLista', 'ConfermaRitorno', 'RitiraConferma')][string] $Passo,
    [string] $Cartella,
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
if (-not $Cartella -and $Passo -ne 'RitiraConferma') { Write-Host 'ERRORE: manca -Cartella.'; exit 2 }
if ($Scrivi -and $Passo -in 'CopiaNelDatabase', 'ConfermaCopia', 'ConfermaRitorno', 'RitiraConferma' -and $Conferma -cne $Database) { Write-Host "ERRORE: per scrivere serve -Conferma uguale a -Database ($Database)."; exit 2 }
if ($Scrivi -and $Passo -like 'Esporta*') { Write-Host 'ERRORE: -Scrivi non serve per esportare.'; exit 2 }
$cfg = $null
if ($sullaLista) {
    if (-not (Test-Path -LiteralPath $Configurazione)) { Write-Host "ERRORE: la configurazione non c'e': $Configurazione"; exit 2 }
    $cfg = [System.IO.File]::ReadAllText($Configurazione) | ConvertFrom-Json -AsHashtable
    if ($Scrivi -and $Passo -eq 'RiportaNellaLista' -and $Conferma -cne $cfg['siteUrl']) { Write-Host "ERRORE: per scrivere nella lista serve -Conferma uguale al siteUrl della configurazione ($($cfg['siteUrl']))."; exit 2 }
}
if ($Passo -in 'CopiaNelDatabase', 'ConfermaCopia', 'RiportaNellaLista', 'ConfermaRitorno' -and -not (Test-Path -LiteralPath $Cartella)) { Write-Host "ERRORE: la cartella non c'e': $Cartella"; exit 2 }
if ($Cartella) { $Cartella = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Cartella) }

function Write-Numeri($Oggetto) {
    $coppie = if ($Oggetto -is [System.Collections.IDictionary]) { $Oggetto.GetEnumerator() } else { $Oggetto.PSObject.Properties }
    foreach ($c in $coppie) { Write-Host ('  {0,-24} {1}' -f $c.Name, $c.Value) }
}

$conn = $null; $accesso = $null
try {
    if ($sullaLista) {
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
    $r = switch ($Passo) {
        'RiportaNellaLista' { Restore-CartellaNellaLista -Accesso $accesso -Cartella $Cartella -Scrivi:$Scrivi }
        'CopiaNelDatabase' { Copy-CartellaNelDatabase -Cartella $Cartella -Conn $conn -Scrivi:$Scrivi }
        'ConfermaCopia' { Confirm-CopiaSegnalazioni -Cartella $Cartella -Conn $conn -Scrivi:$Scrivi }
        'ConfermaRitorno' { Confirm-RitornoSegnalazioni -Cartella $Cartella -Conn $conn -Scrivi:$Scrivi }
        'RitiraConferma' { Undo-ConfermaSegnalazioni -Conn $conn -Scrivi:$Scrivi }
    }
    Write-Numeri $r.Numeri
    if ($r.PSObject.Properties['Avvisi']) { foreach ($a in $r.Avvisi) { Write-Host "AVVISO: $a" } }
    if (-not $r.Riuscita) {
        Write-Host "FERMATO: $($r.Arresti.Count) controlli rossi. $(if ($r.Scritto) { 'Le scritture fatte restano: si guarda, e si rilancia.' } else { 'Niente scritto.' })"
        $r.Arresti | Select-Object -First 30 | ForEach-Object { Write-Host "  - $_" }
        exit 1
    }
    Write-Host $(if ($r.Scritto) { 'FATTO, e riletto.' } elseif ($Scrivi) { 'Niente da scrivere: era gia'' a posto.' } else { 'PROVA A SECCO riuscita: niente scritto.' })
    exit 0
}
catch { Write-Host "ERRORE: $($_.Exception.GetBaseException().Message)"; exit 4 }
finally { if ($conn) { $conn.Dispose() } }
