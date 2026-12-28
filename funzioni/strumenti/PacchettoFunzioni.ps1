#requires -Version 7
<#
.SYNOPSIS
  Prepara il pacchetto delle funzioni da un commit dichiarato. NON carica niente.

.DESCRIPTION
  Rifà lo stesso pacchetto dello script dei rilasci del PC 24/7 (copia di
  `host.json`, `package.json` e `src` da `funzioni\`, `npm install --omit=dev
  --no-audit --no-fund`, `Compress-Archive` del contenuto), ma da un checkout
  pulito del commit dichiarato e non dalla copia di lavoro (CLAUDE.md, «Si
  distribuisce un commit, non la copia di lavoro»):

  1. risolve il commit e lo estrae in un worktree temporaneo, staccato;
  2. copia i tre elementi in una cartella di lavoro nella cartella temporanea
     di sistema e controlla che ogni file copiato abbia la stessa impronta
     SHA-256 del checkout;
  3. `npm install --omit=dev --ignore-scripts --no-audit --no-fund` nella
     cartella di lavoro (dalla 0.67.0 nessuno script dei pacchetti parte:
     sì di Francesco del 16/12/2026 su `tedious`); poi scrive accanto allo zip
     l'elenco delle versioni installate (`.versioni.txt`) e confronta l'albero
     di `tedious` con `AlberoTediousLetto.json`, l'albero letto prima
     dell'installazione: se cambia anche una versione si ferma prima dello zip,
     e la lettura si rifà prima di aggiornare l'elenco;
  4. comprime il contenuto della cartella di lavoro nello zip;
  5. scrive accanto allo zip un file `.json` con commit, data, dimensione e
     impronta dello zip, versioni di node, npm e `@azure/functions`, cartelle di
     primo livello dello zip e impronta di ogni file sorgente;
  6. toglie il worktree temporaneo con `git worktree remove` (senza `--force`),
     anche dopo un errore.

  La cartella di lavoro resta nella cartella temporanea di sistema, come nello
  script del PC 24/7: questo script non cancella niente.

  Il caricamento è un passo a parte (CaricaFunzioni.ps1), che si lancia solo
  col sì di Francesco. Niente parametri per forzare un pacchetto «sporco».

  Nota: nel repository non c'è `package-lock.json` per le funzioni; la versione
  di `@azure/functions` la sceglie `npm install` al momento (`^4.5.0`), come sul
  PC 24/7. Il file `.json` la registra.

.PARAMETER Commit
  Il commit da impacchettare (hash, ramo o etichetta: si risolve all'hash).

.PARAMETER Repository
  La copia del repository da cui prendere il commit. Senza, quella che
  contiene questo script.

.PARAMETER Destinazione
  La cartella dello zip, fuori dal repository. Senza, `pacchetti-funzioni`
  accanto alla cartella del repository.

  Dalla 0.70.0 (funzioni sul Flex, che gira su Linux): dopo lo zip legge le
  voci GREZZE, prima di ogni normalizzazione, e si ferma se anche una ha la
  barra rovesciata `\` (Linux non la legge come separatore di cartella). Lo
  stesso controllo si lancia da solo con `-ControllaZip <zip>`: lo usa il
  flusso di GitHub `funzioni-linux.yml` sullo zip fatto su Linux.

.PARAMETER ControllaZip
  Solo il controllo delle voci grezze di uno zip già fatto: esce con 0 se
  nessuna voce ha `\`, con 1 altrimenti. Non prepara niente.

.EXAMPLE
  pwsh -NoProfile -File funzioni\strumenti\PacchettoFunzioni.ps1 -Commit c6d25e1

.EXAMPLE
  pwsh -NoProfile -File funzioni\strumenti\PacchettoFunzioni.ps1 -ControllaZip <zip>
#>
[CmdletBinding(DefaultParameterSetName = 'Pacchetto')]
param(
  [Parameter(Mandatory, ParameterSetName = 'Pacchetto')] [string] $Commit,
  [Parameter(ParameterSetName = 'Pacchetto')] [string] $Repository = '',
  [Parameter(ParameterSetName = 'Pacchetto')] [string] $Destinazione = '',
  [Parameter(Mandatory, ParameterSetName = 'Controllo')] [string] $ControllaZip
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# Le voci di uno zip come sono scritte dentro (FullName grezzo), e quelle con `\`.
function Get-VociGrezze([string] $PercorsoZip) {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $archivio = [IO.Compression.ZipFile]::OpenRead($PercorsoZip)
  try {
    $tutte = @($archivio.Entries | ForEach-Object { [string]$_.FullName })
  } finally { $archivio.Dispose() }
  return [pscustomobject]@{ Tutte = $tutte; ConBarraRovesciata = @($tutte | Where-Object { $_.Contains('\') }) }
}

if ($PSCmdlet.ParameterSetName -eq 'Controllo') {
  if (-not (Test-Path -LiteralPath $ControllaZip -PathType Leaf)) { Write-Host "Lo zip non c'è: $ControllaZip" -ForegroundColor Red; exit 1 }
  $grezze = Get-VociGrezze (Resolve-Path -LiteralPath $ControllaZip).ProviderPath
  if ($grezze.ConBarraRovesciata.Count -gt 0) {
    Write-Host ("{0} voci su {1} con la barra rovesciata (Linux non le legge come cartelle): {2}" -f $grezze.ConBarraRovesciata.Count, $grezze.Tutte.Count, (($grezze.ConBarraRovesciata | Select-Object -First 10) -join ', ')) -ForegroundColor Red
    exit 1
  }
  Write-Host ("Zip: {0} voci, 0 con la barra rovesciata." -f $grezze.Tutte.Count) -ForegroundColor Green
  exit 0
}

# Funzione semplice (senza blocco param): `-C` arriva a git com'è.
function Invoke-Git {
  $Argomenti = @($args)
  $uscita = & git @Argomenti 2>&1
  if ($LASTEXITCODE -ne 0) { throw "git $($Argomenti -join ' '): uscita $LASTEXITCODE`n$($uscita -join "`n")" }
  return @($uscita | ForEach-Object { [string]$_ })
}

function Get-Impronta([string] $Percorso) {
  return (Get-FileHash -LiteralPath $Percorso -Algorithm SHA256).Hash.ToLowerInvariant()
}

# I file sotto una cartella, coi percorsi relativi in barre normali, in ordine.
function Get-FileRelativi([string] $Radice) {
  $base = (Resolve-Path -LiteralPath $Radice).ProviderPath.TrimEnd('\') + '\'
  return @(Get-ChildItem -LiteralPath $Radice -Recurse -File -Force |
    ForEach-Object { $_.FullName.Substring($base.Length).Replace('\', '/') } |
    Sort-Object -CaseSensitive)
}

# Una chiave di un dizionario, o $null se manca (con Set-StrictMode la lettura con il
# punto di una chiave assente è un errore).
function Get-Chiave($Dizionario, [string] $Nome) {
  if ($null -ne $Dizionario -and $Dizionario.Contains($Nome)) { return $Dizionario[$Nome] }
  return $null
}

# Da `npm ls --json`: «nome@versione» di ogni pacchetto sotto un nodo, senza doppioni.
function Get-PacchettiAlbero($Dipendenze) {
  $visti = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
  $daVedere = [System.Collections.Generic.Stack[object]]::new()
  if ($Dipendenze) { $daVedere.Push($Dipendenze) }
  while ($daVedere.Count -gt 0) {
    $livello = $daVedere.Pop()
    foreach ($voce in $livello.GetEnumerator()) {
      $versione = Get-Chiave $voce.Value 'version'
      if (-not $versione) { throw "Il pacchetto $($voce.Key) non ha una versione installata." }
      [void]$visti.Add("$($voce.Key)@$versione")
      $sotto = Get-Chiave $voce.Value 'dependencies'
      if ($sotto) { $daVedere.Push($sotto) }
    }
  }
  return @($visti | Sort-Object -CaseSensitive)
}

# Le chiamate a Invoke-Git stanno dentro @(…): un risultato di una riga sola
# arriverebbe come stringa, e [0] darebbe il primo carattere.
if (-not $Repository) { $Repository = @(Invoke-Git -C $PSScriptRoot rev-parse --show-toplevel)[0] }
$Repository = (Resolve-Path -LiteralPath $Repository).ProviderPath
if (-not $Destinazione) { $Destinazione = Join-Path (Split-Path $Repository -Parent) 'pacchetti-funzioni' }
New-Item -ItemType Directory -Path $Destinazione -Force | Out-Null
$Destinazione = (Resolve-Path -LiteralPath $Destinazione).ProviderPath
if ($Destinazione.StartsWith($Repository.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) {
  throw "La destinazione sta dentro il repository ($Destinazione): sceglila fuori."
}

$hash = @(Invoke-Git -C $Repository rev-parse --verify "$Commit^{commit}")[0].Trim()
$breve = $hash.Substring(0, 7)
$istante = Get-Date -Format 'yyyyMMddHHmm'
$nome = "PacchettoFunzioni$breve$istante"
$zip = Join-Path $Destinazione "$nome.zip"
$manifesto = Join-Path $Destinazione "$nome.json"
$versioni = Join-Path $Destinazione "$nome.versioni.txt"
if (Test-Path -LiteralPath $zip) { throw "Lo zip c'è già: $zip" }

$temporanea = [IO.Path]::GetTempPath()
$checkout = Join-Path $temporanea "PacchettoFunzioniCheckout$breve$(Get-Date -Format 'yyyyMMddHHmmss')"
$lavoro = Join-Path $temporanea "SegnalazioniPacchetto$(Get-Date -Format 'yyyyMMddHHmmss')"

Write-Host "Commit: $hash"
Invoke-Git -C $Repository worktree add --detach $checkout $hash | Out-Host
try {
  # --- 1. Checkout pulito ------------------------------------------------------------
  $sporco = @(Invoke-Git -C $checkout status --porcelain --untracked-files=all | Where-Object { $_ })
  if ($sporco.Count -gt 0) { throw "Il checkout del commit non è pulito:`n$($sporco -join "`n")" }
  $testa = @(Invoke-Git -C $checkout rev-parse HEAD)[0].Trim()
  if ($testa -ne $hash) { throw "Il checkout è su $testa, non su $hash." }
  $sorgente = Join-Path $checkout 'funzioni'

  # --- 2. Copia, come lo script del PC 24/7, e controllo delle impronte ---------------
  New-Item -ItemType Directory -Path $lavoro | Out-Null
  foreach ($voce in 'host.json', 'package.json', 'src') { Copy-Item -LiteralPath (Join-Path $sorgente $voce) -Destination $lavoro -Recurse }
  $impronte = [ordered]@{}
  $diversi = @()
  foreach ($voce in 'host.json', 'package.json') {
    $a = Get-Impronta (Join-Path $sorgente $voce)
    $b = Get-Impronta (Join-Path $lavoro $voce)
    if ($a -ne $b) { $diversi += $voce }
    $impronte["funzioni/$voce"] = $a
  }
  $nelCheckout = Get-FileRelativi (Join-Path $sorgente 'src')
  $copiati = Get-FileRelativi (Join-Path $lavoro 'src')
  if (($nelCheckout -join "`n") -cne ($copiati -join "`n")) { throw 'I file copiati di src non sono quelli del checkout.' }
  foreach ($f in $nelCheckout) {
    $a = Get-Impronta (Join-Path $sorgente "src/$f")
    $b = Get-Impronta (Join-Path $lavoro "src/$f")
    if ($a -ne $b) { $diversi += "src/$f" }
    $impronte["funzioni/src/$f"] = $a
  }
  if ($diversi.Count -gt 0) { throw "Impronte diverse fra checkout e copia: $($diversi -join ', ')" }
  Write-Host "Copiati e controllati: $($impronte.Count) file."

  # --- 3. Dipendenze, come lo script del PC 24/7 ---------------------------------------
  Push-Location $lavoro
  try {
    & npm install --omit=dev --ignore-scripts --no-audit --no-fund | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "npm install: uscita $LASTEXITCODE" }
    $albero = ((& npm ls --all --omit=dev --json) | Out-String) | ConvertFrom-Json -AsHashtable
    if ($LASTEXITCODE -ne 0) { throw "npm ls: uscita $LASTEXITCODE (albero incompleto o non valido)" }
  } finally { Pop-Location }

  # --- 3 bis. Versioni installate e confronto con l'albero letto di tedious ------------
  $installati = @(Get-PacchettiAlbero (Get-Chiave $albero 'dependencies'))
  $installati | Set-Content -LiteralPath $versioni -Encoding utf8NoBOM
  Write-Host "Versioni installate: $($installati.Count) pacchetti, in $versioni"
  $letto = Get-Content -LiteralPath (Join-Path $sorgente 'strumenti/AlberoTediousLetto.json') -Raw | ConvertFrom-Json
  $radice = Get-Chiave (Get-Chiave $albero 'dependencies') $letto.radice
  if ($null -eq $radice) { throw "$($letto.radice) non è nell'albero installato: il pacchetto non è quello letto." }
  $alberoRadice = @(@("$($letto.radice)@$(Get-Chiave $radice 'version')") + @(Get-PacchettiAlbero (Get-Chiave $radice 'dependencies')) | Sort-Object -Unique -CaseSensitive)
  $attesi = @($letto.pacchetti | Sort-Object -Unique -CaseSensitive)
  $nuovi = @($alberoRadice | Where-Object { $attesi -cnotcontains $_ })
  $mancanti = @($attesi | Where-Object { $alberoRadice -cnotcontains $_ })
  if ($nuovi.Count -gt 0 -or $mancanti.Count -gt 0) {
    throw ("L'albero di $($letto.radice) non è quello letto: in più $($nuovi -join ', '); mancano $($mancanti -join ', '). " +
      'Si rifà la lettura prima di aggiornare AlberoTediousLetto.json: nessuno zip preparato.')
  }
  Write-Host "Albero di $($letto.radice): $($alberoRadice.Count) pacchetti, uguali a quelli letti."

  # --- 4. Zip, come lo script del PC 24/7 -----------------------------------------------
  Compress-Archive -Path (Join-Path $lavoro '*') -DestinationPath $zip
  $byte = (Get-Item -LiteralPath $zip).Length

  # --- 4 bis. Le voci grezze: nessuna con la barra rovesciata (dalla 0.70.0) -----------
  # Si leggono PRIMA di ogni normalizzazione: l'elenco qui sotto cambia `\` in `/`
  # e un difetto di barre non si vedrebbe. Lo zip guasto resta, col suo nome, e
  # senza il file accanto: CaricaFunzioni.ps1 non lo carica.
  $grezze = Get-VociGrezze $zip
  if ($grezze.ConBarraRovesciata.Count -gt 0) {
    throw ("{0} voci su {1} dello zip hanno la barra rovesciata (Linux non le legge come cartelle): {2}. Nessun file con commit e impronte scritto." -f
      $grezze.ConBarraRovesciata.Count, $grezze.Tutte.Count, (($grezze.ConBarraRovesciata | Select-Object -First 10) -join ', '))
  }
  Write-Host "Voci dello zip: $($grezze.Tutte.Count), 0 con la barra rovesciata."

  # --- 5. Commit e impronte accanto allo zip --------------------------------------------
  $voci = @($grezze.Tutte | ForEach-Object { $_.Replace('\', '/') })
  $primoLivello = @($voci | ForEach-Object { ($_ -split '/')[0] } | Sort-Object -Unique -CaseSensitive)
  $azure = Join-Path $lavoro 'node_modules/@azure/functions/package.json'
  $versioneAzure = if (Test-Path -LiteralPath $azure) { (Get-Content -LiteralPath $azure -Raw | ConvertFrom-Json).version } else { '' }
  $dati = [ordered]@{
    commit = $hash
    creato = (Get-Date).ToString('yyyy-MM-ddTHH\:mm\:sszzz')
    zip = Split-Path $zip -Leaf
    byte = $byte
    sha256 = Get-Impronta $zip
    vociNelloZip = $voci.Count
    vociConBarraRovesciata = 0
    primoLivello = $primoLivello
    node = ((& node --version) | Out-String).Trim()
    npm = ((& npm --version) | Out-String).Trim()
    azureFunctions = $versioneAzure
    pacchettiInstallati = $installati.Count
    versioni = Split-Path $versioni -Leaf
    alberoTedious = $alberoRadice.Count
    comandi = @('Copy-Item host.json, package.json, src', 'npm install --omit=dev --ignore-scripts --no-audit --no-fund', 'npm ls --all --omit=dev --json', 'Compress-Archive -Path <lavoro>\* -DestinationPath <zip>')
    sorgenti = $impronte
  }
  $dati | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $manifesto -Encoding utf8NoBOM
  Write-Host ("Pacchetto: {0} ({1:N0} byte), {2} voci; primo livello: {3}" -f $zip, $byte, $voci.Count, ($primoLivello -join ', '))
  Write-Host "Commit e impronte: $manifesto"
  Write-Host "Cartella di lavoro (resta nella cartella temporanea): $lavoro"
}
finally {
  # Il worktree si toglie anche dopo un errore; senza --force: se fosse sporco,
  # git rifiuta e lo dice, e il worktree resta da guardare.
  & git -C $Repository worktree remove $checkout 2>&1 | Out-Host
  if ($LASTEXITCODE -ne 0) { Write-Warning "Worktree temporaneo non tolto: $checkout" }
}
