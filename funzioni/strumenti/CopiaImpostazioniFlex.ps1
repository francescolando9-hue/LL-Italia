#requires -Version 7
<#
.SYNOPSIS
  Copia sull'app di funzioni nuova (Flex Consumption) impostazioni,
  configurazione e chiave dell'host dell'app vecchia. Rieseguibile.
  SI LANCIA SOLO COL SÌ DI FRANCESCO: scrive sull'app nuova.

.DESCRIPTION
  Disegno «Funzioni su Flex» §2 (dalla 0.70.0). Tutto passa dal REST di Azure
  Resource Manager con il token di Azure CLI già autenticata (`az account
  get-access-token`), IN MEMORIA: nessun valore a video, in un file o sulla
  riga di comando. A video vanno solo nomi e conteggi.

  1. Legge le impostazioni delle due app (POST …/config/appsettings/list).
  2. Prepara l'unione: tutte quelle che l'app nuova ha già (per esempio
     l'archiviazione del pacchetto del Flex) restano; da quelle della vecchia
     - NON si copiano le 6 della piattaforma Windows, che sul Flex non vanno:
       FUNCTIONS_EXTENSION_VERSION, FUNCTIONS_WORKER_RUNTIME,
       WEBSITE_CONTENTAZUREFILECONNECTIONSTRING, WEBSITE_CONTENTSHARE,
       WEBSITE_NODE_DEFAULT_VERSION, WEBSITE_RUN_FROM_PACKAGE;
     - NON si copia mai TRASFERITO_A (src/trasferito.js): quella si mette a
       mano, sull'app giusta, quando si decide;
     - AzureWebJobsStorage: resta quella dell'app nuova se è una stringa con
       `AccountKey` (la vuole src/tabelle.js); altrimenti si copia quella della
       vecchia, se lo è;
     - tutte le altre si copiano uguali.
  3. Se c'è almeno una differenza, scrive l'unione con UN solo PUT
     …/config/appsettings e la rilegge; se non ce n'è, non scrive niente.
  4. Configurazione: CORS uguale alla vecchia, TLS minimo 1.2, FTPS Disabled
     (PATCH …/config/web), httpsOnly (PATCH del sito), credenziali di base di
     scm e ftp spente (PUT …/basicPublishingCredentialsPolicies/scm e /ftp).
     Ognuna si scrive solo se è diversa.
  5. Chiave dell'host `default`: se quella della nuova è diversa da quella
     della vecchia, la scrive uguale (PUT …/host/default/functionkeys/default
     con { properties: { name, value } }) e la rilegge.

  La seconda volta trova 0 differenze e non scrive niente. Sull'app vecchia
  solo letture.

.PARAMETER AppVecchia
  Il nome dell'app di funzioni di oggi (sta nella conoscenza del progetto).

.PARAMETER AppNuova
  Il nome dell'app di funzioni nuova, sul Flex.

.PARAMETER Gruppo
  Il gruppo di risorse dell'app vecchia (e della nuova, se -GruppoNuova manca).

.PARAMETER GruppoNuova
  Il gruppo di risorse dell'app nuova, se è un altro.

.PARAMETER ArmBase
  Solo per il collaudo (funzioni/collaudi/copia-impostazioni-flex.test.js):
  l'indirizzo di un Resource Manager finto.

.PARAMETER ApiVersion
  La versione del REST di Microsoft.Web.

.EXAMPLE
  pwsh -NoProfile -File funzioni\strumenti\CopiaImpostazioniFlex.ps1 -AppVecchia <app> -AppNuova <app nuova> -Gruppo <gruppo>
#>
param(
  [Parameter(Mandatory)] [string] $AppVecchia,
  [Parameter(Mandatory)] [string] $AppNuova,
  [Parameter(Mandatory)] [string] $Gruppo,
  [string] $GruppoNuova = '',
  [string] $ArmBase = 'https://management.azure.com',
  [string] $ApiVersion = '2023-12-01'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$PIATTAFORMA_WINDOWS = @(
  'FUNCTIONS_EXTENSION_VERSION', 'FUNCTIONS_WORKER_RUNTIME', 'WEBSITE_CONTENTAZUREFILECONNECTIONSTRING',
  'WEBSITE_CONTENTSHARE', 'WEBSITE_NODE_DEFAULT_VERSION', 'WEBSITE_RUN_FROM_PACKAGE'
)
$MAI_COPIARE = @('TRASFERITO_A')
if (-not $GruppoNuova) { $GruppoNuova = $Gruppo }
if ($AppVecchia -ceq $AppNuova -and $Gruppo -ceq $GruppoNuova) { throw 'App vecchia e app nuova sono la stessa: niente da copiare.' }

# --- Token e sottoscrizione, da Azure CLI, in memoria ------------------------------
$testoToken = (& az account get-access-token --resource https://management.azure.com/ -o json 2>$null | Out-String)
if ($LASTEXITCODE -ne 0 -or -not $testoToken.Trim()) { throw 'Token di Azure CLI non disponibile: serve az login.' }
$datiToken = $testoToken | ConvertFrom-Json -AsHashtable
$testoToken = $null
$tokenArm = [string]$datiToken['accessToken']
$sottoscrizione = [string]$datiToken['subscription']
$datiToken = $null
if (-not $tokenArm) { throw 'Token di Azure CLI non disponibile: serve az login.' }
if (-not $sottoscrizione) {
  $conto = (& az account show -o json | Out-String)
  if ($LASTEXITCODE -ne 0) { throw 'Sottoscrizione non leggibile con Azure CLI (az account show).' }
  $sottoscrizione = [string](($conto | ConvertFrom-Json -AsHashtable)['id'])
}
if (-not $sottoscrizione) { throw 'Sottoscrizione non leggibile con Azure CLI.' }

# Una chiamata al Resource Manager. Il corpo passa da qui a Invoke-WebRequest,
# mai sulla riga di comando né in un file; un errore dice stato e codice
# d'errore di Azure, mai il corpo della risposta (potrebbe riportare valori).
function Invoke-Arm([string] $Metodo, [string] $Percorso, $Corpo = $null) {
  $parametri = @{
    Method = $Metodo
    Uri = "$($ArmBase.TrimEnd('/'))${Percorso}?api-version=$ApiVersion"
    Headers = @{ Authorization = "Bearer $tokenArm" }
    SkipHttpErrorCheck = $true
    TimeoutSec = 120
  }
  if ($null -ne $Corpo) {
    $parametri.Body = ($Corpo | ConvertTo-Json -Depth 10 -Compress)
    $parametri.ContentType = 'application/json'
  }
  $r = Invoke-WebRequest @parametri
  $parametri = $null
  if ($r.StatusCode -lt 200 -or $r.StatusCode -ge 300) {
    $codice = ''
    try { $codice = [string](([string]$r.Content | ConvertFrom-Json -AsHashtable)['error']['code']) } catch { $codice = '' }
    throw "Azure ha risposto $($r.StatusCode) $codice a $Metodo $Percorso (nessun valore mostrato)."
  }
  $testo = [string]$r.Content
  if (-not $testo.Trim()) { return @{} }
  return ($testo | ConvertFrom-Json -AsHashtable)
}

function Get-Voce($Dizionario, [string] $Nome) {
  if ($null -ne $Dizionario -and $Dizionario -is [System.Collections.IDictionary] -and $Dizionario.Contains($Nome)) { return $Dizionario[$Nome] }
  return $null
}
function Test-ConChiaveAccount($Valore) { return ($Valore -is [string]) -and $Valore.Contains('AccountKey=') }

$sitoVecchio = "/subscriptions/$sottoscrizione/resourceGroups/$Gruppo/providers/Microsoft.Web/sites/$AppVecchia"
$sitoNuovo = "/subscriptions/$sottoscrizione/resourceGroups/$GruppoNuova/providers/Microsoft.Web/sites/$AppNuova"
Write-Host "Da $AppVecchia a $AppNuova (solo nomi e conteggi; nessun valore)."

# --- 1-3. Impostazioni ----------------------------------------------------------------
$vecchie = Get-Voce (Invoke-Arm POST "$sitoVecchio/config/appsettings/list") 'properties'
$nuove = Get-Voce (Invoke-Arm POST "$sitoNuovo/config/appsettings/list") 'properties'
if ($null -eq $vecchie) { throw "Impostazioni dell'app vecchia non lette." }
if ($null -eq $nuove) { $nuove = @{} }
$unione = [ordered]@{}
foreach ($nome in @($nuove.Keys | Sort-Object -CaseSensitive)) { $unione[$nome] = $nuove[$nome] }
$copiate = 0; $giaUguali = 0; $tolte = 0; $escluse = 0
foreach ($nome in @($vecchie.Keys | Sort-Object -CaseSensitive)) {
  if ($PIATTAFORMA_WINDOWS -ccontains $nome) { $tolte += 1; continue }
  if ($MAI_COPIARE -ccontains $nome) { $escluse += 1; continue }
  if ($nome -ceq 'AzureWebJobsStorage') { continue }
  if ($nuove.Contains($nome) -and [string]$nuove[$nome] -ceq [string]$vecchie[$nome]) { $giaUguali += 1; continue }
  $unione[$nome] = $vecchie[$nome]
  $copiate += 1
}
$giaSulFlex = @($nuove.Keys | Where-Object { -not $vecchie.Contains($_) }).Count
$archiviazioneNuova = Get-Voce $nuove 'AzureWebJobsStorage'
$archiviazioneVecchia = Get-Voce $vecchie 'AzureWebJobsStorage'
if (Test-ConChiaveAccount $archiviazioneNuova) {
  $fraseArchiviazione = "resta quella dell'app nuova (stringa con AccountKey)"
} elseif (Test-ConChiaveAccount $archiviazioneVecchia) {
  $unione['AzureWebJobsStorage'] = $archiviazioneVecchia
  $fraseArchiviazione = 'copiata dalla vecchia (stringa con AccountKey)'
} else {
  $fraseArchiviazione = 'ATTENZIONE: né la nuova né la vecchia hanno una stringa con AccountKey; le tabelle non partirebbero. Non toccata'
}
$archiviazioneNuova = $null; $archiviazioneVecchia = $null

$differenze = @($unione.Keys | Where-Object { -not $nuove.Contains($_) -or [string]$nuove[$_] -cne [string]$unione[$_] })
Write-Host ("Impostazioni: copiate $copiate, già uguali $giaUguali, tolte $tolte (piattaforma Windows), escluse $escluse (TRASFERITO_A), già sul Flex $giaSulFlex.")
Write-Host "AzureWebJobsStorage: $fraseArchiviazione."
if ($differenze.Count -eq 0) {
  Write-Host 'Impostazioni: 0 differenze, niente da scrivere.'
} else {
  Write-Host "Impostazioni: $($differenze.Count) differenze ($(($differenze | Sort-Object -CaseSensitive) -join ', ')): le scrivo con un PUT."
  [void](Invoke-Arm PUT "$sitoNuovo/config/appsettings" @{ properties = $unione })
  $rilette = Get-Voce (Invoke-Arm POST "$sitoNuovo/config/appsettings/list") 'properties'
  $diverse = @($unione.Keys | Where-Object { $null -eq $rilette -or -not $rilette.Contains($_) -or [string]$rilette[$_] -cne [string]$unione[$_] })
  if ($diverse.Count -gt 0) { throw "Rilette, $($diverse.Count) impostazioni non sono quelle scritte: $($diverse -join ', ')." }
  Write-Host "Impostazioni rilette: $($unione.Count), tutte come scritte."
  $rilette = $null
}
$vecchie = $null; $nuove = $null; $unione = $null

# --- 4. Configurazione ----------------------------------------------------------------
$webVecchio = Get-Voce (Invoke-Arm GET "$sitoVecchio/config/web") 'properties'
$webNuovo = Get-Voce (Invoke-Arm GET "$sitoNuovo/config/web") 'properties'
$corsVecchio = Get-Voce $webVecchio 'cors'
$corsNuovo = Get-Voce $webNuovo 'cors'
$originiVecchie = @(Get-Voce $corsVecchio 'allowedOrigins' | Where-Object { $_ } | ForEach-Object { [string]$_ })
$originiNuove = @(Get-Voce $corsNuovo 'allowedOrigins' | Where-Object { $_ } | ForEach-Object { [string]$_ })
$credenzialiVecchie = [bool](Get-Voce $corsVecchio 'supportCredentials')
$credenzialiNuove = [bool](Get-Voce $corsNuovo 'supportCredentials')
$cambiWeb = [ordered]@{}
if ((($originiVecchie | Sort-Object -CaseSensitive) -join "`n") -cne (($originiNuove | Sort-Object -CaseSensitive) -join "`n") -or $credenzialiVecchie -ne $credenzialiNuove -or $null -eq $corsNuovo) {
  $cambiWeb['cors'] = @{ allowedOrigins = $originiVecchie; supportCredentials = $credenzialiVecchie }
}
if ([string](Get-Voce $webNuovo 'minTlsVersion') -cne '1.2') { $cambiWeb['minTlsVersion'] = '1.2' }
if ([string](Get-Voce $webNuovo 'ftpsState') -cne 'Disabled') { $cambiWeb['ftpsState'] = 'Disabled' }
if ($cambiWeb.Count -gt 0) {
  [void](Invoke-Arm PATCH "$sitoNuovo/config/web" @{ properties = $cambiWeb })
  Write-Host "Configurazione: scritte $($cambiWeb.Count) ($(@($cambiWeb.Keys) -join ', ')); CORS con $($originiVecchie.Count) origini."
} else {
  Write-Host "Configurazione: 0 differenze (CORS con $($originiVecchie.Count) origini, TLS 1.2, FTPS Disabled)."
}
$sito = Get-Voce (Invoke-Arm GET $sitoNuovo) 'properties'
if ((Get-Voce $sito 'httpsOnly') -ne $true) {
  [void](Invoke-Arm PATCH $sitoNuovo @{ properties = @{ httpsOnly = $true } })
  Write-Host 'Solo https: acceso.'
} else {
  Write-Host 'Solo https: già acceso.'
}
foreach ($tipo in 'scm', 'ftp') {
  $politica = Get-Voce (Invoke-Arm GET "$sitoNuovo/basicPublishingCredentialsPolicies/$tipo") 'properties'
  if ((Get-Voce $politica 'allow') -ne $false) {
    [void](Invoke-Arm PUT "$sitoNuovo/basicPublishingCredentialsPolicies/$tipo" @{ properties = @{ allow = $false } })
    Write-Host "Credenziali di base ${tipo}: spente."
  } else {
    Write-Host "Credenziali di base ${tipo}: già spente."
  }
}

# --- 5. Chiave dell'host `default` ------------------------------------------------------
$chiaveVecchia = [string](Get-Voce (Get-Voce (Invoke-Arm POST "$sitoVecchio/host/default/listkeys") 'functionKeys') 'default')
if (-not $chiaveVecchia) { throw "La chiave default dell'host dell'app vecchia non si legge." }
$chiaveNuova = [string](Get-Voce (Get-Voce (Invoke-Arm POST "$sitoNuovo/host/default/listkeys") 'functionKeys') 'default')
if ($chiaveNuova -ceq $chiaveVecchia) {
  Write-Host "Chiave dell'host default: chiave uguale: sì (c'era già)."
} else {
  [void](Invoke-Arm PUT "$sitoNuovo/host/default/functionkeys/default" @{ properties = @{ name = 'default'; value = $chiaveVecchia } })
  $chiaveNuova = [string](Get-Voce (Get-Voce (Invoke-Arm POST "$sitoNuovo/host/default/listkeys") 'functionKeys') 'default')
  if ($chiaveNuova -cne $chiaveVecchia) { throw "Chiave dell'host default: chiave uguale: no, anche dopo la scrittura." }
  Write-Host "Chiave dell'host default: chiave uguale: sì (scritta e riletta)."
}
$chiaveVecchia = $null; $chiaveNuova = $null
Write-Host 'Fatto. Rilanciato, deve dire 0 differenze dappertutto.' -ForegroundColor Green
