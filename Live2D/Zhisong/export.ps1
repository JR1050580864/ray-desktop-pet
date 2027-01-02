[CmdletBinding()]
param(
    [ValidateSet('A1','A2','B1')]
    [string[]]$Outfit=@('A1','A2','B1'),
    [switch]$VerifyOnly
)
& (Join-Path $PSScriptRoot '../export-illustrated.ps1') -Operator Zhisong -Outfit $Outfit -VerifyOnly:$VerifyOnly
