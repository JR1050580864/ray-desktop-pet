# Compile only the selected Marcille skins in temporary PSD2Live workspaces.
# Usage: .\Live2D\Marcille\export.ps1 -Outfit A1,A2,B [-VerifyOnly]
[CmdletBinding()]
param(
    [ValidateSet('A1','A2','B')]
    [string[]]$Outfit=@('A1','A2','B'),
    [switch]$VerifyOnly
)
& (Join-Path $PSScriptRoot '../export-illustrated.ps1') -Operator Marcille -Outfit $Outfit -VerifyOnly:$VerifyOnly
