# Per i collaudi: una Get-Acl che, per le sole cartelle SOPRA $global:CartellaFinta, risponde con
# permessi scelti dal collaudo ($global:SopraFinta, in SDDL; vuoto = come C:\Program Files) e per
# quella cartella dice che il proprietario sono gli amministratori. Tutto il resto e' vero.
# Serve perche' le cartelle temporanee sono di chi lancia i collaudi e il controllo vero le rifiuta.
# Una funzione vince su un comando con lo stesso nome: gli script veri non ne sanno niente.
$global:BuonaFinta = 'O:S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464G:SYD:PAI(A;;FA;;;S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464)(A;;0x1301bf;;;SY)(A;OICIIO;GA;;;SY)(A;;0x1301bf;;;BA)(A;OICIIO;GA;;;BA)(A;;0x1200a9;;;BU)(A;OICIIO;GXGR;;;BU)(A;OICIIO;GA;;;CO)'

function global:Get-Acl {
  param([string] $LiteralPath)
  $finta = [System.IO.Path]::GetFullPath($global:CartellaFinta).TrimEnd('\')
  $questa = [System.IO.Path]::GetFullPath($LiteralPath).TrimEnd('\')
  if ($questa.Length -gt 2 -and $finta.StartsWith("${questa}\", [System.StringComparison]::OrdinalIgnoreCase)) {
    $sicurezza = New-Object System.Security.AccessControl.DirectorySecurity
    # I permessi scelti valgono per la cartella subito sopra; le altre sono buone.
    $scelta = $global:BuonaFinta
    if ($global:SopraFinta -and $questa -ieq (Split-Path -Parent $finta)) { $scelta = $global:SopraFinta }
    $sicurezza.SetSecurityDescriptorSddlForm($scelta)
    return $sicurezza
  }
  $vera = Microsoft.PowerShell.Security\Get-Acl -LiteralPath $LiteralPath
  if ($questa -ieq $finta) { $vera.SetOwner((New-Object System.Security.Principal.SecurityIdentifier('S-1-5-32-544'))) }
  return $vera
}
