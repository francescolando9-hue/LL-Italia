#Requires -Version 7.0
<#
.SYNOPSIS
    Scrive una decisione nella lista «Decisioni» (o nella gemella «DecisioniProva»): lo usa il Responsabile di un'area, col
    meccanismo del giro della sua area (regola 15, punto 1 bis).

.DESCRIPTION
    Non apre un accesso suo: usa il collegamento a Microsoft Graph che il giro dell'area ha già aperto (Connect-MgGraph con la
    sua app). L'app del giro deve avere il ruolo «write» sulla lista (lo dà Francesco, come per le liste del SAL).
    La riga si controlla prima (New-CampiDecisione di Decisioni.psm1): domanda senza codici, da 2 a 4 opzioni, consigliata fra
    le opzioni, chi decide. Con -Prova non scrive niente: stampa i campi.

    Dalla 0.68.0 -Archivio è obbligatorio: «lista» come sopra; «database» scrive con la procedura del database
    (decisioni.ScriviDecisione), col token dell'identità indicata da -IdTenant, -IdApplicazione e -ImprontaCertificato.

    Le persone di -ChiDecide sono quelle del gestionale dell'app, col nome com'è lì («Francesco Lando») o col suo id.

.EXAMPLE
    .\ScriviDecisione.ps1 -Archivio lista -Sito <indirizzo del sito> -Lista DecisioniProva -Area 'SAL' -ScrittaDa 'SAL · Responsabile' `
        -Domanda 'Il fornitore di prova chiede un prezzo nuovo per i ponteggi: lo accettiamo?' `
        -Contesto "Il listino firmato dice 10,00 €/m².`nIl fornitore ora chiede 11,00 €/m² dal prossimo SAL." `
        -Opzioni 'Accetta il prezzo nuovo | Se scegli questa: il giro usa 11,00 dal prossimo SAL', 'Tieni il listino firmato | il giro segna rosse le righe a 11,00' `
        -Consigliata 2 -Perche 'Il listino è firmato e vale fino a fine lavori.' -ChiDecide 'Francesco Lando' -Riservata -Scadenza 2026-12-15
#>
[CmdletBinding()]
param(
    # Dalla 0.68.0: dove si scrive, sempre detto, senza valore predefinito (una casa sola: si scrive dove l'app legge,
    # cioè dove punta DECISIONI_ARCHIVIO; il momento del passaggio lo dice il Responsabile App).
    [Parameter(Mandatory)] [ValidateSet('database', 'lista')] [string] $Archivio,
    # Per la lista:
    [string] $Sito = '',
    [ValidateSet('Decisioni', 'DecisioniProva')] [string] $Lista = 'DecisioniProva',
    # Per il database: server e database, e l'identità che il database conosce (app di Entra col certificato nel
    # negozio dell'utente, cercato per impronta). Nessun segreto nei parametri.
    [string] $Server = '', [string] $Database = '', [string] $IdTenant = '', [string] $IdApplicazione = '', [string] $ImprontaCertificato = '',
    # La chiave della decisione: rilanciando con la stessa chiave non nasce una seconda riga. Senza, ne nasce una nuova.
    [Nullable[guid]] $Chiave = $null,
    [Parameter(Mandatory)] [string] $Domanda,
    [Parameter(Mandatory)] [string] $Contesto,
    [Parameter(Mandatory)] [string[]] $Opzioni,
    [Parameter(Mandatory)] [int] $Consigliata,
    [Parameter(Mandatory)] [string] $Perche,
    [Parameter(Mandatory)] [string] $Area,
    [Parameter(Mandatory)] [string[]] $ChiDecide,
    [Nullable[datetime]] $Scadenza = $null,
    [string] $Sblocca = '',
    [switch] $Riservata,
    [string] $Argomento = '',
    [Parameter(Mandatory)] [string] $ScrittaDa,
    [switch] $Prova
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'Decisioni.psm1') -Force

$campi = New-CampiDecisione -Domanda $Domanda -Contesto $Contesto -Opzioni $Opzioni -Consigliata $Consigliata -Perche $Perche -Area $Area `
    -ChiDecide $ChiDecide -Scadenza $Scadenza -Sblocca $Sblocca -Riservata:$Riservata -Argomento $Argomento -ScrittaDa $ScrittaDa
if ($Prova) { $campi | ConvertTo-Json -Depth 5; exit 0 }
if ($Archivio -eq 'database') {
    $mancano = @(@{ Server = $Server; Database = $Database; IdTenant = $IdTenant; IdApplicazione = $IdApplicazione; ImprontaCertificato = $ImprontaCertificato }.GetEnumerator() |
            Where-Object { [string]::IsNullOrWhiteSpace($_.Value) } | ForEach-Object { $_.Key } | Sort-Object)
    if ($mancano.Count -gt 0) { throw "per scrivere nel database mancano: $($mancano -join ', ')" }
    $certificato = Get-Item -LiteralPath "Cert:\CurrentUser\My\$ImprontaCertificato" -ErrorAction SilentlyContinue
    if ($null -eq $certificato) { throw "certificato non trovato nel negozio dell'utente: $ImprontaCertificato" }
    Import-Module (Join-Path $PSScriptRoot '..\..\funzioni\strumenti\GiriEsiti.psm1') -Force
    $token = Get-TokenDatabase -IdTenant $IdTenant -IdApplicazione $IdApplicazione -Certificato $certificato
    $chiaveUsata = if ($null -ne $Chiave) { [guid]$Chiave } else { [guid]::NewGuid() }
    $id = Add-DecisioneDatabase -Server $Server -Database $Database -Token $token -Campi $campi -Chiave $chiaveUsata
    Remove-Variable token
    Write-Host "Decisione scritta nel database (riga $id, chiave $chiaveUsata): «$($campi.Title)»"
    exit 0
}
if ([string]::IsNullOrWhiteSpace($Sito)) { throw 'per scrivere nella lista serve -Sito' }
if ($null -eq (Get-MgContext)) { throw 'nessun collegamento a Microsoft Graph: apri prima quello del giro (Connect-MgGraph)' }
if ($Sito -notmatch '^https://([^/]+)(/.+?)/?$') { throw "indirizzo del sito non riconosciuto: $Sito" }
$s = Invoke-MgGraphRequest -Method GET -Uri "https://graph.microsoft.com/v1.0/sites/$($Matches[1]):$($Matches[2])?`$select=id" -OutputType PSObject
$l = Invoke-MgGraphRequest -Method GET -Uri "https://graph.microsoft.com/v1.0/sites/$($s.id)/lists/$Lista`?`$select=id" -OutputType PSObject
$r = Invoke-MgGraphRequest -Method POST -Uri "https://graph.microsoft.com/v1.0/sites/$($s.id)/lists/$($l.id)/items" -Body (@{ fields = $campi } | ConvertTo-Json -Depth 5) -ContentType 'application/json' -OutputType PSObject
Write-Host "Decisione scritta in $Lista (riga $($r.id)): «$($campi.Title)»"
