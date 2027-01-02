# Compile selected Phantom portraits in isolated PSD2Live workspaces.
[CmdletBinding()]
param(
    [ValidateSet('A1','A2','B1','C1','D1','D2','E1')]
    [string[]]$Outfit=@('A1','A2','B1','C1','D1','D2','E1'),
    [switch]$VerifyOnly
)
& (Join-Path $PSScriptRoot '../export-illustrated.ps1') -Operator Phantom -Outfit $Outfit -VerifyOnly:$VerifyOnly
