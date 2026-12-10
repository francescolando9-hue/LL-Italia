#requires -Version 7
<#
.SYNOPSIS
  La prova dopo una distribuzione delle funzioni: le serrature ci sono e le
  funzioni rispondono. Solo letture; nessuna scrittura nelle liste.

.DESCRIPTION
  Come la prova dello script dei rilasci del PC 24/7 (senza codice 401, col
  codice 200 su `segnalazioni-elenco`), più due prove sulla funzione del SAL:

    1. segnalazioni-elenco senza chiave della funzione        → 401
    2. segnalazioni-elenco con la chiave, codice sbagliato    → 401
    3. segnalazioni-elenco con la chiave e il codice          → 200
    4. sal con la chiave, codice sbagliato, azione emessi     → 401 token_non_valido
    5. sal con la chiave e il codice, senza firma             → 400 payload_incompleto
       (campo impronta): la funzione del SAL è caricata e il codice passa;
       la lettura vera di `emessi` vuole la firma di un dispositivo
       registrato e si fa dall'app (Documentazione/Distribuzione0650Funzioni.md).

  La chiave della funzione e il codice di accesso si leggono con Azure CLI e
  restano in memoria: non si scrivono a video né in un file. Delle risposte
  si mostrano lo stato e i primi 120 caratteri.

.PARAMETER App
  Il nome della Function App (sta nella conoscenza del progetto, non qui).

.PARAMETER Gruppo
  Il gruppo di risorse della Function App.

.EXAMPLE
  pwsh -NoProfile -File funzioni\strumenti\ProvaFunzioni.ps1 -App <app> -Gruppo <gruppo>
#>
param(
  [Parameter(Mandatory)] [string] $App,
  [Parameter(Mandatory)] [string] $Gruppo
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$chiave = (& az functionapp keys list -g $Gruppo -n $App --query functionKeys.default -o tsv | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or -not $chiave) { throw 'Chiave della funzione non leggibile con Azure CLI.' }
$codice = (& az functionapp config appsettings list -g $Gruppo -n $App --query "[?name=='TOKEN_SEGNALAZIONI'].value | [0]" -o tsv | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or -not $codice) { throw 'Codice di accesso non leggibile con Azure CLI.' }
$base = "https://$App.azurewebsites.net/api"

function Invoke-Prova([string] $Funzione, [bool] $ConChiave, [hashtable] $Corpo) {
  $indirizzo = "$base/$Funzione" + $(if ($ConChiave) { "?code=$([uri]::EscapeDataString($chiave))" } else { '' })
  try {
    $r = Invoke-WebRequest -Method Post -Uri $indirizzo -ContentType 'application/json' -Body ($Corpo | ConvertTo-Json) -SkipHttpErrorCheck -TimeoutSec 120
    $c = [string]$r.Content
    return [pscustomobject]@{ Stato = [int]$r.StatusCode; Testo = $c.Substring(0, [Math]::Min(120, $c.Length)) }
  } catch { return [pscustomobject]@{ Stato = 0; Testo = "nessuna risposta: $($_.Exception.Message)" } }
}

$prove = @(
  @{ Nome = '1. elenco senza chiave'; Funzione = 'segnalazioni-elenco'; Chiave = $false; Corpo = @{ token = 'sbagliato' }; Atteso = 401; Esito = '' }
  @{ Nome = '2. elenco, codice sbagliato'; Funzione = 'segnalazioni-elenco'; Chiave = $true; Corpo = @{ token = 'sbagliato' }; Atteso = 401; Esito = '' }
  @{ Nome = '3. elenco col codice'; Funzione = 'segnalazioni-elenco'; Chiave = $true; Corpo = @{ token = $codice; operatore = 'Prova rilascio' }; Atteso = 200; Esito = '' }
  @{ Nome = '4. sal, codice sbagliato'; Funzione = 'sal'; Chiave = $true; Corpo = @{ token = 'sbagliato'; azione = 'emessi' }; Atteso = 401; Esito = 'token_non_valido' }
  @{ Nome = '5. sal col codice, senza firma'; Funzione = 'sal'; Chiave = $true; Corpo = @{ token = $codice; azione = 'emessi' }; Atteso = 400; Esito = 'payload_incompleto' }
)
$falliti = 0
foreach ($p in $prove) {
  $r = Invoke-Prova $p.Funzione $p.Chiave $p.Corpo
  $ok = $r.Stato -eq $p.Atteso -and (-not $p.Esito -or $r.Testo.Contains("`"$($p.Esito)`""))
  if (-not $ok) { $falliti += 1 }
  Write-Host ("{0,-34} atteso {1}, risposto {2} {3}  {4}" -f $p.Nome, $p.Atteso, $r.Stato, $r.Testo, $(if ($ok) { 'ok' } else { 'DIVERSO' })) -ForegroundColor $(if ($ok) { 'Green' } else { 'Red' })
}
if ($falliti -gt 0) { Write-Host "$falliti prove diverse dall'atteso." -ForegroundColor Red; exit 1 }
Write-Host 'Tutte le prove come attese. Manca la lettura vera di emessi, dall''app.' -ForegroundColor Green
