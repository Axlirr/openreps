param(
  [int]$Port = 4173
)

$Root = Split-Path -Parent $PSScriptRoot
$Listener = New-Object System.Net.HttpListener
$Prefix = "http://127.0.0.1:$Port/"
$Listener.Prefixes.Add($Prefix)
$Listener.Start()

Write-Host "OpenReps dev server running at $Prefix" -ForegroundColor Cyan
Write-Host "Serving directory: $Root" -ForegroundColor DarkGray
Write-Host "Press Ctrl+C to stop." -ForegroundColor DarkGray

$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".mjs"  = "application/javascript; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".svg"  = "image/svg+xml"
  ".json" = "application/json; charset=utf-8"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
  ".ico"  = "image/x-icon"
  ".pgn"  = "text/plain; charset=utf-8"
  ".md"   = "text/markdown; charset=utf-8"
}

try {
  while ($Listener.IsListening) {
    $Context = $Listener.GetContext()
    $ReqPath = [Uri]::UnescapeDataString($Context.Request.Url.AbsolutePath)
    if ($ReqPath -eq "/" -or [string]::IsNullOrEmpty($ReqPath)) { $ReqPath = "/index.html" }

    $Relative = $ReqPath.TrimStart('/').Replace('/', [IO.Path]::DirectorySeparatorChar)
    $FullPath = [IO.Path]::GetFullPath((Join-Path $Root $Relative))

    if (-not $FullPath.StartsWith($Root, [StringComparison]::OrdinalIgnoreCase)) {
      $Context.Response.StatusCode = 403
      $Context.Response.Close()
      continue
    }

    if (-not (Test-Path $FullPath -PathType Leaf)) {
      $FullPath = Join-Path $Root "index.html"
    }

    $Ext = [IO.Path]::GetExtension($FullPath).ToLowerInvariant()
    $ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }

    $Bytes = [IO.File]::ReadAllBytes($FullPath)
    $Context.Response.ContentType = $ContentType
    $Context.Response.Headers.Add("Cache-Control", "no-cache")
    $Context.Response.ContentLength64 = $Bytes.Length
    $Context.Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
    $Context.Response.Close()
  }
} finally {
  $Listener.Stop()
  $Listener.Close()
}
