<#
.SYNOPSIS
  Prepara in Azure il relay dello sportello dei file. NON E' STATO LANCIATO.

.DESCRIPTION
  Quattro fasi, una per volta, ognuna col suo ok di Francesco Lando:

    Piano     (predefinita) Solo lettura. Dice cosa esiste gia', cosa verrebbe
              creato, quanto costa, come si spegne. Non cambia niente.
    Provider  Registra il provider Microsoft.Relay sulla sottoscrizione.
              Passo SEPARATO: serve il suo ok. Non si annulla in un momento
              (si puo' de-registrare, ma solo se non ci sono risorse).
    Crea      Crea lo spazio dei nomi del relay (Standard), la connessione
              ibrida e due regole: "ascolta" (solo Listen, per il PC) e
              "chiedi" (solo Send, per la funzione). Scrive le chiavi in file
              nella cartella indicata: NON le stampa, NON le manda in chat.
              Genera anche la chiave del sigillo (32 byte casuali).
    Spegni    Elimina lo spazio dei nomi (e con lui connessione e regole).
              Cancella: serve l'ok di Francesco e -ConfermaNome col nome esatto.

  COSTO (listino letto il 19/12/2026 sulla pagina dei prezzi di Azure Relay):
  circa 0,0122 euro l'ora per lo spazio dei nomi Standard, cioe' circa 8,9 euro
  al mese, IVA esclusa, finche' esiste (anche se nessuno lo usa); 5 GB al mese
  inclusi, poi circa 0,91 euro per GB. Un file di SAL pesa pochi MB: il
  traffico previsto sta dentro i 5 GB. Il listino va riletto prima di creare.

  COME SI SPEGNE (dal piu' rapido): file di fermo sul server; impostazione
  SPORTELLO_ATTIVO delle funzioni diversa da "si"; rigenerare la chiave
  "ascolta" in Azure; Disable-ScheduledTask sul PC; fase Spegni (smette il costo).

  CHIAVI: finiscono SOLO nei file della cartella -CartellaChiavi
  (RelayAscolta.chiave, RelayChiedi.chiave, Sigillo.chiave). Dopo, la cartella va
  resa leggibile solo dall'account del servizio e dagli amministratori (cambio di
  permessi: ok di Francesco, comando a parte, mai con /T insieme a
  /inheritance:r). La chiave "chiedi" e quella del sigillo vanno poi messe nelle
  impostazioni delle funzioni (SPORTELLO_RELAY_CHIAVE, SPORTELLO_SIGILLO) da chi ha
  il permesso, leggendole dai file e senza incollarle in chat.

  Richiede Azure CLI (az) gia' collegata con l'account giusto
  (az login) e la sottoscrizione giusta passata in -Sottoscrizione.
  Il repository e' pubblico: qui non c'e' nessun identificativo.

.EXAMPLE
  # Solo il piano (non cambia niente):
  .\CreaSportelloAzure.ps1 -Sottoscrizione <ID> -GruppoRisorse <GRUPPO> -NomeSpazio <NOME> -CartellaChiavi <CARTELLA>
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)] [string] $Sottoscrizione,
  [Parameter(Mandatory = $true)] [string] $GruppoRisorse,
  [Parameter(Mandatory = $true)] [ValidatePattern('^[A-Za-z][A-Za-z0-9-]{4,48}[A-Za-z0-9]$')] [string] $NomeSpazio,
  [Parameter(Mandatory = $true)] [string] $CartellaChiavi,
  [ValidateSet('Piano', 'Provider', 'Crea', 'Spegni')] [string] $Fase = 'Piano',
  [string] $Regione = 'italynorth',
  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$')] [string] $NomeConnessione = 'sportello',
  [string] $ConfermaNome = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# --- Funzioni di servizio ------------------------------------------------------------
# Lancia az e si ferma se il codice di uscita non e' 0. Restituisce l'oggetto JSON (o $null).
function Invoke-Az {
  param([Parameter(Mandatory = $true)] [string[]] $Argomenti, [switch] $SenzaJson)
  $ErrorActionPreference = 'Continue' # az scrive avvisi su stderr: non devono fermare lo script
  $uscita = & az @Argomenti '--subscription' $Sottoscrizione '-o' 'json' 2>&1
  if ($LASTEXITCODE -ne 0) { throw "az ha fallito (codice ${LASTEXITCODE}): $($Argomenti[0..3] -join ' ')`n$($uscita -join "`n")" }
  if ($SenzaJson) { return $null }
  $testo = ($uscita | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] }) -join "`n"
  if ([string]::IsNullOrWhiteSpace($testo)) { return $null }
  return ($testo | ConvertFrom-Json)
}

# Come sopra ma restituisce $null se la risorsa non c'e' (per i controlli di esistenza).
function Get-AzSeEsiste {
  param([Parameter(Mandatory = $true)] [string[]] $Argomenti)
  $ErrorActionPreference = 'Continue' # az scrive avvisi su stderr: non devono fermare lo script
  $uscita = & az @Argomenti '--subscription' $Sottoscrizione '-o' 'json' 2>&1
  if ($LASTEXITCODE -ne 0) { return $null }
  $testo = ($uscita | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] }) -join "`n"
  if ([string]::IsNullOrWhiteSpace($testo)) { return $null }
  return ($testo | ConvertFrom-Json)
}

# Scrive un segreto in un file di testo senza a capo, solo ASCII. Non lo stampa.
function Write-Segreto {
  param([string] $Percorso, [string] $Valore)
  if (Test-Path -LiteralPath $Percorso) { throw "Il file esiste gia': ${Percorso}. Non lo sovrascrivo (spostalo in archivio se va rifatto)." }
  [System.IO.File]::WriteAllText($Percorso, $Valore, (New-Object System.Text.ASCIIEncoding))
}

if (-not (Get-Command az -ErrorAction SilentlyContinue)) { throw 'Azure CLI (az) non trovata nel PATH.' }

# --- Stato attuale (sola lettura, comune a tutte le fasi) --------------------------------
$stato = Get-AzSeEsiste -Argomenti @('provider', 'show', '--namespace', 'Microsoft.Relay')
$registrazione = if ($null -eq $stato) { 'sconosciuto' } else { [string] $stato.registrationState }
$spazio = Get-AzSeEsiste -Argomenti @('relay', 'namespace', 'show', '--resource-group', $GruppoRisorse, '--name', $NomeSpazio)
$gruppo = Get-AzSeEsiste -Argomenti @('group', 'show', '--name', $GruppoRisorse)

Write-Host ''
Write-Host "Provider Microsoft.Relay : $registrazione"
Write-Host "Gruppo di risorse        : $(if ($null -ne $gruppo) { 'esiste' } else { 'NON esiste (lo script non lo crea)' })"
Write-Host "Spazio dei nomi del relay: $(if ($null -ne $spazio) { 'esiste gia' } else { 'non esiste' })"

switch ($Fase) {

  'Piano' {
    Write-Host ''
    Write-Host 'PIANO (nessuna modifica fatta). Con la fase Crea verrebbe creato:'
    Write-Host "  - spazio dei nomi del relay '$NomeSpazio', SKU Standard, regione $Regione"
    Write-Host "  - connessione ibrida '$NomeConnessione', con autorizzazione del client obbligatoria"
    Write-Host "  - regola 'ascolta' (solo Listen) e regola 'chiedi' (solo Send)"
    Write-Host "  - tre file di chiave in '$CartellaChiavi' (RelayAscolta, RelayChiedi, Sigillo)"
    Write-Host 'Costo: circa 0,0122 euro/ora = circa 8,9 euro/mese IVA esclusa, finche'' esiste; 5 GB/mese inclusi.'
    Write-Host 'Si spegne: file di fermo; SPORTELLO_ATTIVO; chiave "ascolta" rigenerata; Disable-ScheduledTask; fase Spegni.'
    if ($registrazione -ne 'Registered') { Write-Host 'Prima serve la fase Provider (passo separato, con il suo ok).' }
  }

  'Provider' {
    if ($registrazione -eq 'Registered') { Write-Host 'Provider gia'' registrato: niente da fare.'; break }
    Invoke-Az -Argomenti @('provider', 'register', '--namespace', 'Microsoft.Relay') -SenzaJson | Out-Null
    Write-Host 'Registrazione avviata. Si completa in qualche minuto: rilancia il Piano per vedere "Registered".'
  }

  'Crea' {
    if ($registrazione -ne 'Registered') { throw 'Microsoft.Relay non e'' registrato: serve prima la fase Provider.' }
    if ($null -eq $gruppo) { throw "Il gruppo di risorse '$GruppoRisorse' non esiste: lo script non lo crea." }
    if ($null -ne $spazio) { throw "Lo spazio dei nomi '$NomeSpazio' esiste gia': non lo tocco." }
    if (-not (Test-Path -LiteralPath $CartellaChiavi -PathType Container)) { throw "La cartella delle chiavi non esiste: ${CartellaChiavi}" }
    foreach ($n in 'RelayAscolta.chiave', 'RelayChiedi.chiave', 'Sigillo.chiave') {
      if (Test-Path -LiteralPath (Join-Path $CartellaChiavi $n)) { throw "Esiste gia' ${n} in ${CartellaChiavi}: non lo sovrascrivo." }
    }

    Write-Host 'Creo lo spazio dei nomi...'
    Invoke-Az -Argomenti @('relay', 'namespace', 'create', '--resource-group', $GruppoRisorse, '--name', $NomeSpazio, '--location', $Regione, '--sku', 'Standard') -SenzaJson | Out-Null
    Write-Host 'Creo la connessione ibrida...'
    Invoke-Az -Argomenti @('relay', 'hyco', 'create', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio, '--name', $NomeConnessione, '--requires-client-authorization', 'true') -SenzaJson | Out-Null
    Write-Host 'Creo le due regole...'
    Invoke-Az -Argomenti @('relay', 'hyco', 'authorization-rule', 'create', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio, '--hybrid-connection-name', $NomeConnessione, '--name', 'ascolta', '--rights', 'Listen') -SenzaJson | Out-Null
    Invoke-Az -Argomenti @('relay', 'hyco', 'authorization-rule', 'create', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio, '--hybrid-connection-name', $NomeConnessione, '--name', 'chiedi', '--rights', 'Send') -SenzaJson | Out-Null

    # Le chiavi vanno direttamente nei file: nessuna stampa.
    foreach ($regola in @(@('ascolta', 'RelayAscolta.chiave'), @('chiedi', 'RelayChiedi.chiave'))) {
      $k = Invoke-Az -Argomenti @('relay', 'hyco', 'authorization-rule', 'keys', 'list', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio, '--hybrid-connection-name', $NomeConnessione, '--name', $regola[0])
      if ($null -eq $k -or [string]::IsNullOrWhiteSpace([string] $k.primaryKey)) { throw "Chiave della regola $($regola[0]) non letta." }
      Write-Segreto -Percorso (Join-Path $CartellaChiavi $regola[1]) -Valore ([string] $k.primaryKey)
    }
    $casuale = New-Object byte[] 32
    $generatore = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $generatore.GetBytes($casuale)
    $generatore.Dispose()
    $sigillo = [Convert]::ToBase64String($casuale).TrimEnd('=').Replace('+', '-').Replace('/', '_')
    Write-Segreto -Percorso (Join-Path $CartellaChiavi 'Sigillo.chiave') -Valore $sigillo

    Write-Host ''
    Write-Host 'Fatto. Scritti RelayAscolta.chiave, RelayChiedi.chiave, Sigillo.chiave (non stampati).'
    Write-Host 'Prossimi passi, ognuno con l''ok di Francesco: permessi della cartella delle chiavi; impostazioni delle funzioni; installazione sul PC.'
    foreach ($n in 'RelayAscolta.chiave', 'RelayChiedi.chiave', 'Sigillo.chiave') {
      $a = Get-Acl -LiteralPath (Join-Path $CartellaChiavi $n)
      Write-Host "Permessi di ${n}: $(($a.Access | ForEach-Object { $_.IdentityReference.ToString() }) -join ', ')"
    }
  }

  'Spegni' {
    if ($null -eq $spazio) { Write-Host 'Lo spazio dei nomi non esiste: niente da spegnere.'; break }
    if ($ConfermaNome -ne $NomeSpazio) { throw "Per eliminare scrivi -ConfermaNome $NomeSpazio (serve l'ok di Francesco: l'eliminazione non si annulla)." }
    Invoke-Az -Argomenti @('relay', 'namespace', 'delete', '--resource-group', $GruppoRisorse, '--name', $NomeSpazio) -SenzaJson | Out-Null
    Write-Host 'Spazio dei nomi eliminato: il costo si ferma. Le chiavi nei file non servono piu'': vanno spostate in archivio.'
  }
}
