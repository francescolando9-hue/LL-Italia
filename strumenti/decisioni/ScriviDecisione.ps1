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
    (decisioni.ScriviDecisione). Server, database e identità (tenant e applicazione) li legge dal file d'accesso indicato da
    -Configurazione, obbligatorio con -Archivio database: un JSON senza segreti che vive sul server, la cui forma è in
    DecisioniAccessoEsempio.json (valori finti). Il certificato dell'identità si cerca per impronta (-ImprontaCertificato)
    nel negozio dell'utente che lancia lo script: l'impronta cambia da PC a PC, il file d'accesso no.

    Le persone di -ChiDecide sono quelle del gestionale dell'app, col nome com'è lì («Francesco Lando») o col suo id.

.EXAMPLE
    .\ScriviDecisione.ps1 -Archivio lista -Sito <indirizzo del sito> -Lista DecisioniProva -Area 'SAL' -ScrittaDa 'SAL · Responsabile' `
        -Domanda 'Il fornitore di prova chiede un prezzo nuovo per i ponteggi: lo accettiamo?' `
        -Contesto "Il listino firmato dice 10,00 €/m².`nIl fornitore ora chiede 11,00 €/m² dal prossimo SAL." `
        -Opzioni 'Accetta il prezzo nuovo | Se scegli questa: il giro usa 11,00 dal prossimo SAL', 'Tieni il listino firmato | il giro segna rosse le righe a 11,00' `
        -Consigliata 2 -Perche 'Il listino è firmato e vale fino a fine lavori.' -ChiDecide 'Francesco Lando' -Riservata -Scadenza 2026-12-15

.EXAMPLE
    .\ScriviDecisione.ps1 -Archivio database -Configurazione <file d'accesso sul server> -ImprontaCertificato <impronta del certificato> `
        -Area 'Prova' -ScrittaDa 'Prova a mano' -Domanda 'La decisione di prova arriva dal database?' -Contesto 'Riga di prova.' `
        -Opzioni 'Sì, arriva', 'No, non arriva' -Consigliata 1 -Perche 'È una prova.' -ChiDecide 'Francesco Lando'
#>
[CmdletBinding()]
param(
    # Dalla 0.68.0: dove si scrive, sempre detto, senza valore predefinito (una casa sola: si scrive dove l'app legge,
    # cioè dove punta DECISIONI_ARCHIVIO; il momento del passaggio lo dice il Responsabile App).
    [Parameter(Mandatory)] [ValidateSet('database', 'lista')] [string] $Archivio,
    # Per la lista:
    [string] $Sito = '',
    [ValidateSet('Decisioni', 'DecisioniProva')] [string] $Lista = 'DecisioniProva',
    # Per il database: il file d'accesso (IdTenant, IdApplicazione, Server, Database) e l'impronta del certificato
    # dell'identità nel negozio dell'utente. Nessun segreto nei parametri né nel file.
    [string] $Configurazione = '', [string] $ImprontaCertificato = '',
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
    $mancano = @(@{ Configurazione = $Configurazione; ImprontaCertificato = $ImprontaCertificato }.GetEnumerator() |
            Where-Object { [string]::IsNullOrWhiteSpace($_.Value) } | ForEach-Object { "-$($_.Key)" } | Sort-Object)
    if ($mancano.Count -gt 0) { throw "per scrivere nel database mancano: $($mancano -join ', ')" }
    $accesso = Read-AccessoDecisioniDatabase -Percorso $Configurazione
    $certificato = Get-Item -LiteralPath "Cert:\CurrentUser\My\$ImprontaCertificato" -ErrorAction SilentlyContinue
    if ($null -eq $certificato) { throw "certificato non trovato nel negozio dell'utente: $ImprontaCertificato" }
    Import-Module (Join-Path $PSScriptRoot '..\..\funzioni\strumenti\GiriEsiti.psm1') -Force
    try { $token = Get-TokenDatabase -IdTenant $accesso.IdTenant -IdApplicazione $accesso.IdApplicazione -Certificato $certificato }
    catch {
        $motivo = $_.Exception.Message
        if ($motivo -match 'chiave privata') { throw "il certificato $ImprontaCertificato non ha la chiave privata su questo PC: con questo utente non si scrive ($motivo)" }
        throw "Entra non ha dato il token all'identità delle Decisioni: controlla che questo certificato sia caricato nell'app e che gli Id del file d'accesso siano giusti ($motivo)"
    }
    $chiaveUsata = if ($null -ne $Chiave) { [guid]$Chiave } else { [guid]::NewGuid() }
    $id = Add-DecisioneDatabase -Server $accesso.Server -Database $accesso.Database -Token $token -Campi $campi -Chiave $chiaveUsata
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
