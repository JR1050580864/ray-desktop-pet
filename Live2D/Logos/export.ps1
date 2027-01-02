[CmdletBinding()]
param(
    [ValidateSet('A1','A2','B1','C1')]
    [string[]]$Outfit=@('A1','A2','B1','C1'),
    [switch]$VerifyOnly
)
& (Join-Path $PSScriptRoot '../export-illustrated.ps1') -Operator Logos -Outfit $Outfit -VerifyOnly:$VerifyOnly
