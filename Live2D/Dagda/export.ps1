# Compile only the selected Dagda skins in temporary PSD2Live workspaces.
# Usage: .\Live2D\Dagda\export.ps1 -Outfit A1,A2 [-VerifyOnly]
[CmdletBinding()]
param(
    [ValidateSet('A1','A2')]
    [string[]]$Outfit=@('A1','A2'),
    [switch]$VerifyOnly
)
& (Join-Path $PSScriptRoot '../export-illustrated.ps1') -Operator Dagda -Outfit $Outfit -VerifyOnly:$VerifyOnly
