$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
if (Test-Path .git) { throw "Use only in a fresh standalone export." }
foreach ($exe in @("git","gh","node","npm")) { Get-Command $exe -ErrorAction Stop | Out-Null }
function Invoke-CheckedCommand([string] $program, [string[]] $arguments) {
  & $program @arguments
  if ($LASTEXITCODE -ne 0) { throw "Failed: $program" }
}
gh auth status
if ($LASTEXITCODE -ne 0) { Invoke-CheckedCommand "gh" @("auth","login","--web","--git-protocol","https") }
Invoke-CheckedCommand "gh" @("auth","setup-git")
Invoke-CheckedCommand "npm.cmd" @("ci")
Invoke-CheckedCommand "npm.cmd" @("test")
Invoke-CheckedCommand "npm.cmd" @("run","build")
Invoke-CheckedCommand "npm.cmd" @("run","test:worker")
Invoke-CheckedCommand "git" @("init","-b","main")
Invoke-CheckedCommand "git" @("add","--",".")
Invoke-CheckedCommand "git" @("commit","-m","BLICK staging baseline")
Invoke-CheckedCommand "gh" @("repo","create","blick-commerce","--private","--source=.","--remote=origin","--push")
