[CmdletBinding()]
param([string[]]$Outfit=@('A1','A2','B1','C1','D1','F1','F2','G1','G2'), [switch]$VerifyOnly)
$ErrorActionPreference='Stop'
& (Join-Path $PSScriptRoot '../export-illustrated.ps1') -Operator Exusiai -Outfit $Outfit -VerifyOnly:$VerifyOnly
