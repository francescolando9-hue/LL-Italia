# Per i collaudi: una Get-Acl che, per le sole cartelle SOPRA $global:CartellaFinta, risponde con
# permessi scelti dal collaudo (in SDDL): $global:SopraFinta per quella subito sopra (vuoto = come
# <Radice>), $global:DueSopraFinta per quella ancora sopra (vuoto = come C:\Program Files); e per
# quella cartella dice che il proprietario sono gli amministratori. Tutto il resto e' vero.
# Serve perche' le cartelle temporanee sono di chi lancia i collaudi e il controllo vero le rifiuta.
# Una funzione vince su un comando con lo stesso nome: gli script veri non ne sanno niente.
$global:BuonaFinta = 'O:S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464G:SYD:PAI(A;;FA;;;S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464)(A;;0x1301bf;;;SY)(A;OICIIO;GA;;;SY)(A;;0x1301bf;;;BA)(A;OICIIO;GA;;;BA)(A;;0x1200a9;;;BU)(A;OICIIO;GXGR;;;BU)(A;OICIIO;GA;;;CO)'
$global:RadiceFinta = 'O:BAG:SYD:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;S-1-5-21-1111111111-2222222222-3333333333-1234)'

function global:Get-Acl {
  param([string] $LiteralPath)
  $finta = [System.IO.Path]::GetFullPath($global:CartellaFinta).TrimEnd('\')
  $questa = [System.IO.Path]::GetFullPath($LiteralPath).TrimEnd('\')
  if ($questa.Length -gt 2 -and $finta.StartsWith("${questa}\", [System.StringComparison]::OrdinalIgnoreCase)) {
    $sicurezza = New-Object System.Security.AccessControl.DirectorySecurity
    $scelta = $global:BuonaFinta
    $radice = Split-Path -Parent $finta
    if ($questa -ieq $radice) { $scelta = if ($global:SopraFinta) { $global:SopraFinta } else { $global:RadiceFinta } }
    elseif ((Test-Path variable:global:DueSopraFinta) -and $global:DueSopraFinta -and $questa -ieq (Split-Path -Parent $radice)) { $scelta = $global:DueSopraFinta }
    $sicurezza.SetSecurityDescriptorSddlForm($scelta)
    return $sicurezza
  }
  $vera = Microsoft.PowerShell.Security\Get-Acl -LiteralPath $LiteralPath
  if ($questa -ieq $finta) { $vera.SetOwner((New-Object System.Security.Principal.SecurityIdentifier('S-1-5-32-544'))) }
  return $vera
}
