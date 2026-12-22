# Un az finto per i collaudi di CreaSportelloAzure.ps1: tiene lo stato in un file JSON e
# conta le scritture. Non chiama Azure. Si lancia cosi':
#   powershell -File az-finto.ps1 <script> <file di stato> <cartella chiavi> <fase> [<nome del PC>] [<account>] [<conferma>]
# Codici come quelli veri: 3 = risorsa non trovata, 1 = ogni altro errore.
param([string] $Script, [string] $FileStato, [string] $Chiavi, [string] $Fase, [string] $Pc = '', [string] $Account = '', [string] $Conferma = '')
$ErrorActionPreference = 'Stop'
$global:FileStatoFinto = $FileStato
$global:ChiaviFinte = $Chiavi
$global:CartellaFinta = $Chiavi
$global:SopraFinta = ([System.IO.File]::ReadAllText($FileStato) | ConvertFrom-Json).sopra
. (Join-Path $PSScriptRoot 'acl-finta.ps1')

function global:az {
  $a = @($args | ForEach-Object { $_ })
  $s = [System.IO.File]::ReadAllText($global:FileStatoFinto) | ConvertFrom-Json
  $dopo = { param($nome) $i = [array]::IndexOf($a, $nome); if ($i -ge 0) { $a[$i + 1] } else { $null } }
  $comando = (@($a | Where-Object { $_ -notlike '-*' }) -join ' ')
  $global:LASTEXITCODE = 0
  $uscita = $null
  $scritta = $null
  if ($s.senzaAccesso) { $global:LASTEXITCODE = 1 }
  elseif ($comando -like 'account show*') { $uscita = @{ id = 's' } }
  elseif ($comando -like 'provider show*') { $uscita = @{ registrationState = 'Registered' } }
  elseif ($comando -like 'group show*') { if ($s.gruppoManca) { $global:LASTEXITCODE = 3 } else { $uscita = @{ name = 'g' } } }
  elseif ($comando -like 'functionapp show*') { $uscita = @{ name = 'f' } }
  elseif ($comando -like 'relay namespace delete*') { $s.spazio = $false; $scritta = 'spazio eliminato' }
  elseif ($comando -like 'relay namespace show*') { if ($s.guastoSpazio) { $global:LASTEXITCODE = 1 } elseif ($s.spazio) { $uscita = @{ name = 'spazio' } } else { $global:LASTEXITCODE = 3 } }
  elseif ($comando -like 'relay namespace create*') { $s.spazio = $true; $scritta = 'spazio' }
  elseif ($comando -like 'relay hyco list*') { if ($s.connessione) { $uscita = , @{ name = 'sportello'; requiresClientAuthorization = $true } } else { '[]' } }
  elseif ($comando -like 'relay hyco create*') { $s.connessione = $true; $scritta = 'connessione' }
  elseif ($comando -like 'relay hyco authorization-rule list*') {
    if (@($s.regole).Count -eq 0) { '[]' } else { $uscita = @(@($s.regole) | ForEach-Object { @{ name = $_.nome; rights = @($_.diritto) } }) }
  }
  elseif ($comando -like 'relay hyco authorization-rule create*') {
    $s.regole = @(@($s.regole) + @{ nome = (& $dopo '--name'); diritto = (& $dopo '--rights') })
    $scritta = 'regola ' + (& $dopo '--name')
  }
  elseif ($comando -like 'relay hyco authorization-rule keys list*') { $uscita = @{ primaryKey = 'chiave-finta-' + (& $dopo '--name') + '-0000000000000000000000000000=' } }
  elseif ($comando -like 'functionapp config appsettings list*') {
    $uscita = @($s.impostazioni.PSObject.Properties | ForEach-Object { @{ name = $_.Name; value = $_.Value; slotSetting = $false } })
  }
  elseif ($comando -like 'functionapp config appsettings set*') {
    $s.fileAllaScrittura = @(Get-ChildItem -LiteralPath $global:ChiaviFinte -Filter '*.chiave' -File).Count
    if ($s.guastaImpostazioni) { $global:LASTEXITCODE = 1 }
    else {
      $testo = [System.IO.File]::ReadAllText((& $dopo '--settings').Substring(1))
      $s.formato = if ($testo.StartsWith('{') -and $testo -notmatch 'slotSetting') { 'oggetto' } else { 'altro' }
      foreach ($p in ($testo | ConvertFrom-Json).PSObject.Properties) { $s.impostazioni | Add-Member -NotePropertyName $p.Name -NotePropertyValue $p.Value -Force }
      $scritta = 'impostazioni'
    }
  }
  else { throw "az finto: comando non previsto: $comando" }
  if ($scritta) { $s.scritture = @(@($s.scritture) + $scritta) }
  [System.IO.File]::WriteAllText($global:FileStatoFinto, (ConvertTo-Json -InputObject $s -Depth 6))
  if ($null -ne $uscita) { ConvertTo-Json -InputObject $uscita -Depth 6 }
}

try {
  & $Script -Sottoscrizione 's' -GruppoRisorse 'g' -NomeSpazio 'spazio-finto' -CartellaChiavi $Chiavi -AppFunzioni 'f' -PcSportello $Pc -AccountServizio $Account -ConfermaNome $Conferma -Fase $Fase 6>&1 | ForEach-Object { "$_" }
  exit 0
} catch {
  "FERMATO: $($_.Exception.Message)"
  exit 1
}
