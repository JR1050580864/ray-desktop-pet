[CmdletBinding()]
param(
    [ValidateSet('A1','A2','B1','C1','C2','D1')]
    [string[]]$Outfit=@('A1','A2','B1','C1','C2','D1'),
    [switch]$VerifyOnly
)
& (Join-Path $PSScriptRoot '../export-illustrated.ps1') -Operator Lappland -Outfit $Outfit -VerifyOnly:$VerifyOnly
