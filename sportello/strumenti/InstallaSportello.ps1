<#
.SYNOPSIS
  Installa lo sportello dei file sul PC sempre acceso, da un commit dichiarato.

.DESCRIPTION
  Si lancia sul PC dello sportello, nella sessione di Francesco Lando, da PowerShell 7
  come amministratore, dalla cartella del commit scaricata da GitHub (archivio zip di
  quel commit), non da una copia di lavoro. Tre fasi, ognuna col suo ok:

    Piano      (predefinita) Solo lettura: dice cosa c'e' e cosa verrebbe fatto.
    Programma  Copia in <Radice>\Programma i soli file che servono, confronta le impronte,
               scarica Node portatile (versione fissata, impronta controllata) in
               <Radice>\node, installa la dipendenza unica con npm ci e scrive
               CommitInEsercizio.txt. Una copia di prima finisce in <Radice>\Superati.
    Attivita   Registra l'attivita' pianificata SPENTA: parte all'avvio del PC e, se il
               programma si e' fermato, riparte entro 5 minuti; senza limite di durata,
               una sola copia per volta. Si accende a parte, con Enable-ScheduledTask.

  La cartella <Radice> deve esistere coi permessi gia' dati (ereditarieta' tolta): chi
  lavora con Claude su quel PC la legge e non la scrive. Anche le cartelle sopra devono
  essere degli amministratori (va bene sotto C:\Program Files): se no chi le possiede
  potrebbe sostituire il programma, e lo script si ferma. Lo script non cambia permessi,
  non tocca le chiavi, non cancella niente.
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)] [ValidatePattern('^[0-9a-f]{40}$')] [string] $Commit,
  [Parameter(Mandatory = $true)] [string] $PcSportello,
  [Parameter(Mandatory = $true)] [string] $Radice,
  [ValidateSet('Piano', 'Programma', 'Attivita')] [string] $Fase = 'Piano',
  [string] $FileConfigurazione = '',
  [string] $AccountServizio = '',
  [string] $NomeAttivita = 'SportelloFile'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$VersioneNode = '24.19.0'
# Da nodejs.org, SHASUMS256.txt di quella versione, letto il 22/12/2026.
$ImprontaNode = '57f71ab3652e797d84acddc79c81cc9ff1c6ddb2a1974cdb83f00fee9bff4c73'
$NomeNode = "node-v${VersioneNode}-win-x64"

$origine = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$programma = Join-Path $Radice 'Programma'
$cartellaNode = Join-Path $Radice 'node'
$eseguibile = Join-Path $cartellaNode 'node.exe'
$avvio = Join-Path $programma 'sportello\src\avvio.js'

# --- Controlli comuni ------------------------------------------------------------------
if ($PcSportello.Trim() -ine [System.Environment]::MachineName) { throw "Questo PC si chiama $([System.Environment]::MachineName), lo sportello sta su ${PcSportello}: non tocco niente." }
if ((Split-Path -Leaf $origine) -notlike "*$Commit") { throw "Lo script non sta nella cartella del commit dichiarato (LL-Italia-${Commit}): si installa da l'archivio di quel commit. Non tocco niente." }
if (-not (Test-Path -LiteralPath $Radice -PathType Container)) { throw "Manca ${Radice}: prima si crea coi suoi permessi." }
if (-not (Get-Acl -LiteralPath $Radice).AreAccessRulesProtected) { throw "${Radice} eredita i permessi dalla cartella sopra: prima si danno i suoi. Non tocco niente." }
. (Join-Path $PSScriptRoot 'CartelleSopra.ps1')
# Dalla cartella del programma in su: comprende <Radice>.
$sopra = @(Get-ProblemiSopra -Cartella $programma)
if ($sopra.Count -gt 0) { throw "Il programma si potrebbe sostituire, non tocco niente:`n  - $($sopra -join "`n  - ")" }

# I soli file che servono sul PC: niente collaudi, niente app.
function Get-FileDaInstallare {
  $voci = @()
  foreach ($c in @('sportello\src', 'sportello\strumenti', 'sportello\azure')) {
    $voci += @(Get-ChildItem -LiteralPath (Join-Path $origine $c) -File | ForEach-Object { Join-Path $c $_.Name })
  }
  $voci += @('sportello\package.json', 'sportello\package-lock.json', 'sportello\README.md', 'funzioni\package.json', 'funzioni\src\sportello.js')
  return $voci
}
$file = @(Get-FileDaInstallare)

function Get-Impronta {
  param([string] $Percorso)
  return (Get-FileHash -LiteralPath $Percorso -Algorithm SHA256).Hash.ToLowerInvariant()
}

switch ($Fase) {

  'Piano' {
    Write-Host 'PIANO (nessuna modifica fatta).'
    Write-Host "  Commit dichiarato : ${Commit}"
    Write-Host "  File da copiare   : $($file.Count) in ${programma} $(if (Test-Path -LiteralPath $programma) { '(c''e'' gia'' una copia: andrebbe in Superati)' } else { '(cartella nuova)' })"
    Write-Host "  Node ${VersioneNode}      : $(if (Test-Path -LiteralPath $eseguibile) { "c'e' gia': $(& $eseguibile --version)" } else { "da scaricare in ${cartellaNode}" })"
    Write-Host "  Attivita          : ${NomeAttivita} $(if (Get-ScheduledTask -TaskName $NomeAttivita -ErrorAction SilentlyContinue) { 'esiste gia''' } else { 'non esiste' })"
  }

  'Programma' {
    $attivita = Get-ScheduledTask -TaskName $NomeAttivita -ErrorAction SilentlyContinue
    # Non basta che sia ferma: ha un innesco ogni 5 minuti e ripartirebbe a meta' copia.
    if ($null -ne $attivita -and $attivita.State -ne 'Disabled') { throw "L'attivita' ${NomeAttivita} e' $($attivita.State): prima si disabilita e si ferma (Disable-ScheduledTask, Stop-ScheduledTask). Non tocco niente." }

    # Node prima di tutto: se lo scarico non torna, il programma di prima resta al suo posto.
    if (-not (Test-Path -LiteralPath $eseguibile)) {
      $lavoro = Join-Path $env:TEMP ('SportelloNode' + [guid]::NewGuid().ToString('N'))
      New-Item -ItemType Directory -Path $lavoro | Out-Null
      $zip = Join-Path $lavoro "${NomeNode}.zip"
      Write-Host "Scarico Node ${VersioneNode} da nodejs.org..."
      Invoke-WebRequest -Uri "https://nodejs.org/dist/v${VersioneNode}/${NomeNode}.zip" -OutFile $zip -UseBasicParsing
      if ((Get-Impronta -Percorso $zip) -cne $ImprontaNode) { throw 'L''impronta dello zip di Node non e'' quella attesa: non lo installo.' }
      Expand-Archive -LiteralPath $zip -DestinationPath $lavoro
      if (Test-Path -LiteralPath $cartellaNode) { throw "${cartellaNode} c'e' ma e' incompleta: spostala e rilancia." }
      # Si copia accanto e si rinomina per ultimo: una copia interrotta non sembra mai buona.
      $nuovoNode = Join-Path $Radice ('node_nuovo' + [guid]::NewGuid().ToString('N').Substring(0, 8))
      Copy-Item -LiteralPath (Join-Path $lavoro $NomeNode) -Destination $nuovoNode -Recurse
      Move-Item -LiteralPath $nuovoNode -Destination $cartellaNode
    }
    $trovata = & $eseguibile --version
    if ($trovata -ne "v${VersioneNode}") { throw "In ${cartellaNode} c'e' Node ${trovata}, serve v${VersioneNode}: sposta la cartella e rilancia." }

    # Il programma nuovo si prepara accanto e prende il posto di quello di prima solo quando e'
    # completo: se la copia o npm falliscono, in Programma resta la versione di prima.
    $preparato = Join-Path $Radice ('Programma_nuovo' + [guid]::NewGuid().ToString('N').Substring(0, 8))
    $righe = @("commit ${Commit}")
    foreach ($f in $file) {
      $da = Join-Path $origine $f
      $a = Join-Path $preparato $f
      $cartella = Split-Path -Parent $a
      if (-not (Test-Path -LiteralPath $cartella)) { New-Item -ItemType Directory -Path $cartella | Out-Null }
      Copy-Item -LiteralPath $da -Destination $a
      $impronta = Get-Impronta -Percorso $a
      if ($impronta -cne (Get-Impronta -Percorso $da)) { throw "Impronta diversa dopo la copia: ${f}" }
      $righe += "${impronta}  ${f}"
    }
    # La dipendenza unica (ws), alla versione e con l'impronta di package-lock.json.
    Push-Location (Join-Path $preparato 'sportello')
    try {
      & $eseguibile (Join-Path $cartellaNode 'node_modules\npm\bin\npm-cli.js') ci --omit=dev --ignore-scripts --no-audit --no-fund
      if ($LASTEXITCODE -ne 0) { throw "npm ci ha fallito (codice ${LASTEXITCODE})." }
    } finally { Pop-Location }
    [System.IO.File]::WriteAllLines((Join-Path $preparato 'CommitInEsercizio.txt'), [string[]] $righe)
    if (Test-Path -LiteralPath $programma) {
      $superati = Join-Path $Radice 'Superati'
      if (-not (Test-Path -LiteralPath $superati)) { New-Item -ItemType Directory -Path $superati | Out-Null }
      Move-Item -LiteralPath $programma -Destination (Join-Path $superati ('Programma_fino' + (Get-Date -Format 'yyyyMMddHHmmss')))
    }
    Move-Item -LiteralPath $preparato -Destination $programma
    Write-Host "Fatto: $($file.Count) file con le impronte uguali, Node ${trovata}, commit ${Commit}."
  }

  'Attivita' {
    if ([string]::IsNullOrWhiteSpace($AccountServizio) -or [string]::IsNullOrWhiteSpace($FileConfigurazione)) { throw 'Servono -AccountServizio e -FileConfigurazione.' }
    if ($FileConfigurazione -notmatch '^[A-Za-z]:\\') { throw '-FileConfigurazione vuole il percorso completo su un disco del PC.' }
    foreach ($p in @($eseguibile, $avvio, $FileConfigurazione)) { if (-not (Test-Path -LiteralPath $p -PathType Leaf)) { throw "Manca ${p}: non registro niente." } }
    if (Get-ScheduledTask -TaskName $NomeAttivita -ErrorAction SilentlyContinue) { throw "L'attivita' ${NomeAttivita} esiste gia': non la tocco." }
    $azione = New-ScheduledTaskAction -Execute $eseguibile -Argument "`"${avvio}`" --configurazione `"${FileConfigurazione}`"" -WorkingDirectory (Join-Path $programma 'sportello')
    # All'avvio del PC; e ogni 5 minuti, che con IgnoreNew vuol dire "riparti se ti sei fermato".
    $inneschi = @(
      (New-ScheduledTaskTrigger -AtStartup),
      (New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 5))
    )
    $chi = New-ScheduledTaskPrincipal -UserId $AccountServizio -LogonType Password -RunLevel Limited
    $regole = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -Disable
    Register-ScheduledTask -TaskName $NomeAttivita -Action $azione -Trigger $inneschi -Principal $chi -Settings $regole -Description 'Sportello dei file: legge un file del server quando l''app lo chiede. Sola lettura.' | Out-Null
    $letta = Get-ScheduledTask -TaskName $NomeAttivita
    Write-Host "Registrata ${NomeAttivita}: stato $($letta.State), utente $($letta.Principal.UserId), limite di durata $($letta.Settings.ExecutionTimeLimit), copie $($letta.Settings.MultipleInstances)."
  }
}
