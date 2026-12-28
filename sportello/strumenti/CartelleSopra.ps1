# Il controllo delle cartelle SOPRA quella dello sportello, usato da InstallaSportello.ps1 e da
# CreaSportelloAzure.ps1. Solo lettura.
#
# Una cartella protetta vale quanto quella che la contiene: il proprietario di una cartella sopra
# puo' darsi il controllo completo, rinominare quella protetta e metterne un'altra al suo posto.
# Percio' da qui fino alla radice del disco proprietario e permessi di scrittura devono essere
# solo di SYSTEM, degli amministratori del PC o di TrustedInstaller. C:\Program Files va bene.
#
# Le regole "solo per i figli" non valgono sulla cartella che le porta, ma passano a cio' che ci
# nasce dentro: contano sulla cartella subito sopra (<Radice>), dove darebbero la scrittura su
# Programma e node. Piu' in alto si saltano: Windows ne mette di serie sulla radice del disco e su
# Program Files, e <Radice> non eredita. Percio' una cartella direttamente in Program Files si rifiuta.

# SYSTEM, Administrators, TrustedInstaller: per SID, che non cambia con la lingua di Windows.
$SidFidati = @('S-1-5-18', 'S-1-5-32-544', 'S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464')

# I diritti con cui si cambia o si sostituisce qualcosa: creare file (2) e cartelle (4), attributi
# estesi (16), cancellare i figli (64), attributi (256), cancellare o rinominare (0x10000), cambiare
# permessi (0x40000) e proprietario (0x80000), e i generici "scrivi" e "tutto".
$DirittiDiScrittura = 0x2 -bor 0x4 -bor 0x10 -bor 0x40 -bor 0x100 -bor 0x10000 -bor 0x40000 -bor 0x80000 -bor 0x10000000 -bor 0x40000000

function Get-NomeSid {
  param([System.Security.Principal.SecurityIdentifier] $Sid)
  try { return $Sid.Translate([System.Security.Principal.NTAccount]).Value } catch { return $Sid.Value }
}

# Restituisce l'elenco dei problemi (vuoto = a posto). Della cartella data guarda solo il
# proprietario, e solo se esiste gia'; di quelle sopra proprietario, permessi e collegamenti.
function Get-ProblemiSopra {
  param([Parameter(Mandatory = $true)] [string] $Cartella)
  if ($Cartella -notmatch '^[A-Za-z]:\\') { return @("${Cartella} non e' un percorso completo di un disco del PC") }
  $trovati = @()
  $questa = New-Object System.IO.DirectoryInfo([System.IO.Path]::GetFullPath($Cartella))
  $livello = -1
  for ($c = $questa; $null -ne $c; $c = $c.Parent) {
    $livello++   # 0 = la cartella data, 1 = quella subito sopra
    $sopra = $livello -gt 0
    if (-not $c.Exists) {
      if ($sopra) { $trovati += "$($c.FullName): non esiste" }
      continue
    }
    try {
      if ($null -ne $c.Parent -and ($c.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) { $trovati += "$($c.FullName): e' un collegamento a un'altra cartella" }
      $acl = Get-Acl -LiteralPath $c.FullName
      $padrone = $acl.GetOwner([System.Security.Principal.SecurityIdentifier])
      if ($SidFidati -notcontains $padrone.Value) { $trovati += "$($c.FullName): il proprietario e' $(Get-NomeSid -Sid $padrone)" }
      if (-not $sopra) { continue }
      # Windows lascia a tutti gli utenti di creare cartelle nuove nella radice del disco: non
      # permette di toccare quelle che ci sono, quindi li' (e solo li') si accetta.
      $vietati = $DirittiDiScrittura
      if ($null -eq $c.Parent) { $vietati = $vietati -band (-bnot 0x4) }
      foreach ($regola in $acl.GetAccessRules($true, $true, [System.Security.Principal.SecurityIdentifier])) {
        if ($regola.AccessControlType -ne [System.Security.AccessControl.AccessControlType]::Allow) { continue }
        $soloFigli = [bool] ($regola.PropagationFlags -band [System.Security.AccessControl.PropagationFlags]::InheritOnly)
        if ($soloFigli -and $livello -gt 1) { continue }
        if ($SidFidati -contains $regola.IdentityReference.Value) { continue }
        if (-not (([int] $regola.FileSystemRights) -band $vietati)) { continue }
        $cosa = if ($soloFigli) { 'fa ereditare la scrittura a' } else { "puo' modificarla" }
        $trovati += "$($c.FullName): ${cosa} $(Get-NomeSid -Sid $regola.IdentityReference)"
      }
    } catch { $trovati += "$($c.FullName): permessi non leggibili ($($_.Exception.Message))" }
  }
  return @($trovati | Select-Object -Unique)
}
