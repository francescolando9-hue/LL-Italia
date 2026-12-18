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
    3. segnalazioni-elenco con la chiave e il codice, senza firma
                                                              → 200 (interruttore
       «Solo dispositivi registrati» spento) oppure 401 solo_registrati
       (interruttore acceso): tutti e due giusti, e la riga dice quale dei due
       (dalla 0.66.2; fino alla 0.66.1 si aspettava solo 200)
    4. sal con la chiave, codice sbagliato, azione emessi     → 401 token_non_valido
    5. sal con la chiave e il codice, senza firma             → 400 payload_incompleto
       (campo impronta): la funzione del SAL è caricata e il codice passa;
       la lettura vera di `emessi` vuole la firma di un dispositivo
       registrato e si fa dall'app (Documentazione/Distribuzione0650Funzioni.md).

  La chiave della funzione e il codice di accesso si leggono con Azure CLI e
  restano in memoria: non si scrivono a video né in un file. Delle risposte
  si mostrano lo stato e i primi 120 caratteri.

  Dalla 0.70.0 (funzioni sul Flex) l'indirizzo base si legge dall'app,
  `properties.defaultHostName` di `az resource show` (sul Flex il nome host può
  avere un suffisso dopo il nome dell'app), e Azure CLI si usa senza `--query`:
  `-o json`, letto con ConvertFrom-Json. Vale uguale per l'app di prima.

.PARAMETER App
  Il nome della Function App (sta nella conoscenza del progetto, non qui).

.PARAMETER Gruppo
  Il gruppo di risorse della Function App.

.PARAMETER Base
  Solo per il collaudo (funzioni/collaudi/prova-funzioni.test.js): l'indirizzo
  delle funzioni al posto di https://<defaultHostName>/api.

.EXAMPLE
  pwsh -NoProfile -File funzioni\strumenti\ProvaFunzioni.ps1 -App <app> -Gruppo <gruppo>
#>
param(
  [Parameter(Mandatory)] [string] $App,
  [Parameter(Mandatory)] [string] $Gruppo,
  [string] $Base = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# Una proprietà di un oggetto letto da JSON, o $null se manca (con
# Set-StrictMode la lettura col punto di una proprietà assente è un errore).
function Get-Proprieta($Oggetto, [string] $Nome) {
  if ($null -ne $Oggetto -and $Oggetto.PSObject.Properties[$Nome]) { return $Oggetto.$Nome }
  return $null
}

$sito = (& az resource show -g $Gruppo -n $App --resource-type Microsoft.Web/sites -o json | Out-String)
if ($LASTEXITCODE -ne 0) { throw 'App di funzioni non leggibile con Azure CLI (az resource show).' }
$nomeHost = [string](Get-Proprieta (Get-Proprieta ($sito | ConvertFrom-Json) 'properties') 'defaultHostName')
if (-not $nomeHost) { throw "L'app non dice il suo nome host (properties.defaultHostName): nessuna prova fatta." }
$chiavi = (& az functionapp keys list -g $Gruppo -n $App -o json | Out-String)
if ($LASTEXITCODE -ne 0) { throw 'Chiave della funzione non leggibile con Azure CLI.' }
$chiave = [string](Get-Proprieta (Get-Proprieta ($chiavi | ConvertFrom-Json) 'functionKeys') 'default')
if (-not $chiave) { throw 'Chiave della funzione non leggibile con Azure CLI.' }
$impostazioni = (& az functionapp config appsettings list -g $Gruppo -n $App -o json | Out-String)
if ($LASTEXITCODE -ne 0) { throw 'Codice di accesso non leggibile con Azure CLI.' }
$codice = [string](@($impostazioni | ConvertFrom-Json) | Where-Object { $_.name -ceq 'TOKEN_SEGNALAZIONI' } | Select-Object -First 1 -ExpandProperty value)
if (-not $codice) { throw 'Codice di accesso non leggibile con Azure CLI.' }
$chiavi = $null; $impostazioni = $null  # i testi con i segreti non restano in giro
$indirizzoBase = if ($Base) { $Base.TrimEnd('/') } else { "https://$nomeHost/api" }
Write-Host ("Funzioni: https://$nomeHost/api" + $(if ($Base) { " (collaudo: le prove vanno a -Base)" } else { '' }))

function Invoke-Prova([string] $Funzione, [bool] $ConChiave, [hashtable] $Corpo) {
  $indirizzo = "$indirizzoBase/$Funzione" + $(if ($ConChiave) { "?code=$([uri]::EscapeDataString($chiave))" } else { '' })
  try {
    $r = Invoke-WebRequest -Method Post -Uri $indirizzo -ContentType 'application/json' -Body ($Corpo | ConvertTo-Json) -SkipHttpErrorCheck -TimeoutSec 120
    $c = [string]$r.Content
    return [pscustomobject]@{ Stato = [int]$r.StatusCode; Testo = $c.Substring(0, [Math]::Min(120, $c.Length)) }
  } catch {
    # Il messaggio può riportare l'indirizzo, con la chiave: la si toglie.
    $messaggio = ([string]$_.Exception.Message).Replace($chiave, '…').Replace([uri]::EscapeDataString($chiave), '…')
    return [pscustomobject]@{ Stato = 0; Testo = "nessuna risposta: $messaggio" }
  }
}

# Ogni prova ha uno o più esiti giusti; `Dice` è ciò che la riga scrive quando
# risponde quello (la prova 3 ne ha due: l'interruttore spento o acceso).
$prove = @(
  @{ Nome = '1. elenco senza chiave'; Funzione = 'segnalazioni-elenco'; Chiave = $false; Corpo = @{ token = 'sbagliato' }; Esiti = @(@{ Stato = 401; Esito = ''; Dice = '' }) }
  @{ Nome = '2. elenco, codice sbagliato'; Funzione = 'segnalazioni-elenco'; Chiave = $true; Corpo = @{ token = 'sbagliato' }; Esiti = @(@{ Stato = 401; Esito = ''; Dice = '' }) }
  @{ Nome = '3. elenco col codice'; Funzione = 'segnalazioni-elenco'; Chiave = $true; Corpo = @{ token = $codice; operatore = 'Prova rilascio' }; Esiti = @(
      @{ Stato = 200; Esito = ''; Dice = 'interruttore «Solo dispositivi registrati» spento' }
      @{ Stato = 401; Esito = 'solo_registrati'; Dice = 'interruttore «Solo dispositivi registrati» acceso' }
    ) }
  @{ Nome = '4. sal, codice sbagliato'; Funzione = 'sal'; Chiave = $true; Corpo = @{ token = 'sbagliato'; azione = 'emessi' }; Esiti = @(@{ Stato = 401; Esito = 'token_non_valido'; Dice = '' }) }
  @{ Nome = '5. sal col codice, senza firma'; Funzione = 'sal'; Chiave = $true; Corpo = @{ token = $codice; azione = 'emessi' }; Esiti = @(@{ Stato = 400; Esito = 'payload_incompleto'; Dice = '' }) }
)
$falliti = 0
foreach ($p in $prove) {
  $r = Invoke-Prova $p.Funzione $p.Chiave $p.Corpo
  $giusto = @($p.Esiti | Where-Object { $r.Stato -eq $_.Stato -and (-not $_.Esito -or $r.Testo.Contains("`"$($_.Esito)`"")) }) | Select-Object -First 1
  $ok = $null -ne $giusto
  if (-not $ok) { $falliti += 1 }
  $attesi = (@($p.Esiti | ForEach-Object { if ($_.Esito) { "$($_.Stato) $($_.Esito)" } else { "$($_.Stato)" } }) -join ' o ')
  $nota = if ($ok -and $giusto.Dice) { "  ($($giusto.Dice))" } else { '' }
  Write-Host ("{0,-34} atteso {1}, risposto {2} {3}  {4}{5}" -f $p.Nome, $attesi, $r.Stato, $r.Testo, $(if ($ok) { 'ok' } else { 'DIVERSO' }), $nota) -ForegroundColor $(if ($ok) { 'Green' } else { 'Red' })
}
if ($falliti -gt 0) { Write-Host "$falliti prove diverse dall'atteso." -ForegroundColor Red; exit 1 }
Write-Host 'Tutte le prove come attese. Manca la lettura vera di emessi, dall''app.' -ForegroundColor Green
