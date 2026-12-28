#requires -Version 7
<#
.SYNOPSIS
  Carica sulla Function App uno zip preparato da PacchettoFunzioni.ps1.
  SI LANCIA SOLO COL SÌ DI FRANCESCO: è la distribuzione in esercizio.

.DESCRIPTION
  Lo stesso caricamento dello script dei rilasci del PC 24/7 (Kudu,
  `api/zipdeploy?isAsync=true`, token Azure AD; fino a 5 tentativi su 409 e
  5xx; poi lo stato finché Kudu non dice «finito», 4 = riuscito), con due
  differenze:
  - il token è quello di Azure CLI già autenticata (`az account
    get-access-token`), non l'identità dei rilasci del PC 24/7;
  - prima di caricare controlla che l'impronta SHA-256 dello zip sia quella
    scritta accanto da PacchettoFunzioni.ps1, e dice il commit.

  Non legge le chiavi, non scrive configurazioni e NON cambia impostazioni
  dell'app di funzioni. La prova dopo è ProvaFunzioni.ps1.

  Dalla 0.70.0, con `-Flex`, per un'app sul piano Flex Consumption (Linux):
  lì non ci sono né Kudu `zipdeploy` né WEBSITE_RUN_FROM_PACKAGE, e lo zip si
  carica con Azure CLI già autenticata:
    az functionapp deployment source config-zip -g <gruppo> -n <app>
      --src <zip> --build-remote false
  (il pacchetto ha già le dipendenze: niente costruzione sul server). Il
  controllo dell'impronta e il commit a video restano uguali. Senza `-Flex`
  resta il caricamento con Kudu dell'app di prima.

.PARAMETER Zip
  Lo zip di PacchettoFunzioni.ps1 (accanto deve esserci il suo `.json`).

.PARAMETER App
  Il nome della Function App (sta nella conoscenza del progetto, non qui).

.PARAMETER Flex
  L'app è sul piano Flex Consumption: caricamento con `config-zip`.

.PARAMETER Gruppo
  Il gruppo di risorse dell'app: serve con `-Flex`.

.EXAMPLE
  pwsh -NoProfile -File funzioni\strumenti\CaricaFunzioni.ps1 -Zip <zip> -App <app>

.EXAMPLE
  pwsh -NoProfile -File funzioni\strumenti\CaricaFunzioni.ps1 -Zip <zip> -App <app> -Gruppo <gruppo> -Flex
#>
param(
  [Parameter(Mandatory)] [string] $Zip,
  [Parameter(Mandatory)] [string] $App,
  [switch] $Flex,
  [string] $Gruppo = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ($Flex -and -not $Gruppo) { throw 'Con -Flex serve -Gruppo (il gruppo di risorse dell''app): niente caricato.' }
# ProviderPath e non Path: su una cartella di rete Path porta davanti
# «Microsoft.PowerShell.Core\FileSystem::», e az non trova il file.
$Zip = (Resolve-Path -LiteralPath $Zip).ProviderPath
$manifesto = [IO.Path]::ChangeExtension($Zip, '.json')
if (-not (Test-Path -LiteralPath $manifesto)) { throw "Manca il file con commit e impronte accanto allo zip: $manifesto" }
$dati = Get-Content -LiteralPath $manifesto -Raw | ConvertFrom-Json
$impronta = (Get-FileHash -LiteralPath $Zip -Algorithm SHA256).Hash.ToLowerInvariant()
if ($impronta -ne $dati.sha256) { throw "L'impronta dello zip ($impronta) non è quella scritta accanto ($($dati.sha256)): non lo carico." }
Write-Host ("Zip: {0}, {1:N0} byte, commit {2}" -f (Split-Path $Zip -Leaf), (Get-Item -LiteralPath $Zip).Length, $dati.commit)

if ($Flex) {
  # Sul Flex: config-zip di Azure CLI, che aspetta la fine del caricamento.
  $uscita = (& az functionapp deployment source config-zip -g $Gruppo -n $App --src $Zip --build-remote false -o json 2>&1 | Out-String)
  if ($LASTEXITCODE -ne 0) { throw "Caricamento sul Flex non riuscito (az, uscita $LASTEXITCODE):`n$($uscita.Trim())" }
  Write-Host "Caricato sul Flex il commit $($dati.commit) alle $(Get-Date -Format 'HH\:mm'). Ora la prova: ProvaFunzioni.ps1." -ForegroundColor Green
  exit 0
}

$tokenArm = (& az account get-access-token --resource https://management.azure.com/ --query accessToken -o tsv | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or -not $tokenArm) { throw 'Token di Azure CLI non disponibile: serve az login.' }
$arm = @{ Authorization = "Bearer $tokenArm" }

$kudu = "https://$App.scm.azurewebsites.net/api/zipdeploy?isAsync=true"
$avviato = $null
for ($i = 1; $i -le 5 -and -not $avviato; $i++) {
  $r = Invoke-WebRequest -Method Post -Uri $kudu -Headers $arm -ContentType 'application/zip' -InFile $Zip -SkipHttpErrorCheck -TimeoutSec 300
  if ($r.StatusCode -in 200, 202) { $avviato = $r }
  elseif ($r.StatusCode -eq 409 -or $r.StatusCode -ge 500) { Write-Host "  caricamento: $($r.StatusCode), riprovo"; Start-Sleep -Seconds 20 }
  else { throw "Caricamento rifiutato: $($r.StatusCode) $([string]$r.Content)" }
}
if (-not $avviato) { throw 'Caricamento non partito dopo 5 tentativi.' }
$stato = [string]($avviato.Headers.Location | Select-Object -First 1)
if (-not $stato) { $stato = "https://$App.scm.azurewebsites.net/api/deployments/latest" }
do {
  Start-Sleep -Seconds 10
  $d = Invoke-RestMethod -Uri $stato -Headers $arm
} while (-not $d.complete)
if ($d.status -ne 4) { throw "Rilascio fallito su Kudu: stato $($d.status) $($d.status_text)" }
Write-Host "Caricato il commit $($dati.commit) alle $(Get-Date -Format 'HH\:mm'). Ora la prova: ProvaFunzioni.ps1." -ForegroundColor Green
