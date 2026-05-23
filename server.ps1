$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
[System.IO.Directory]::SetCurrentDirectory($ScriptDir)

$port = 3000
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")

try {
    $listener.Start()
    Write-Host "=========================================================" -ForegroundColor Cyan
    Write-Host " K-WaveCare Local HTTP Server is running." -ForegroundColor Green
    Write-Host " Address: http://localhost:$port/" -ForegroundColor Cyan
    Write-Host " Close this window to stop the server." -ForegroundColor Yellow
    Write-Host "=========================================================" -ForegroundColor Cyan
    Start-Process "http://localhost:$port/"
} catch {
    Write-Error "서버 시작 실패: $_"
    Exit
}

function Get-MimeType($filePath) {
    $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
    switch ($ext) {
        ".html" { return "text/html; charset=utf-8" }
        ".css"  { return "text/css; charset=utf-8" }
        ".js"   { return "application/javascript; charset=utf-8" }
        ".png"  { return "image/png" }
        ".jpg"  { return "image/jpeg" }
        ".jpeg" { return "image/jpeg" }
        ".gif"  { return "image/gif" }
        ".svg"  { return "image/svg+xml" }
        ".ico"  { return "image/x-icon" }
        ".mp4"  { return "video/mp4" }
        default { return "application/octet-stream" }
    }
}

while ($listener.IsListening) {
    try {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response
        
        $urlPath = $request.Url.LocalPath
        if ($urlPath -eq "/") { $urlPath = "/index.html" }
        
        $decodedPath = [System.Net.WebUtility]::UrlDecode($urlPath).TrimStart('/')
        
        if (Test-Path $decodedPath -PathType Leaf) {
            $fileStream = [System.IO.File]::OpenRead($decodedPath)
            try {
                $fileLength = $fileStream.Length
                $response.ContentType = Get-MimeType($decodedPath)
                
                if ($request.HttpMethod -eq "HEAD") {
                    $response.ContentLength64 = $fileLength
                } else {
                    # Check for range request
                    if ($request.Headers["Range"]) {
                        $range = $request.Headers["Range"] -replace "bytes=",""
                        $parts = $range.Split("-")
                        
                        if ($parts[0] -eq "") {
                            # Suffix-byte-range: e.g. "-1000" means last 1000 bytes
                            $suffixLength = [int64]$parts[1]
                            $start = $fileLength - $suffixLength
                            if ($start -lt 0) { $start = 0 }
                            $end = $fileLength - 1
                        } else {
                            $start = [int64]$parts[0]
                            $end = $fileLength - 1
                            if ($parts.Length -gt 1 -and $parts[1] -ne "") {
                                $end = [int64]$parts[1]
                            }
                        }
                        
                        # Ensure boundaries are valid
                        if ($start -ge $fileLength) {
                            $response.StatusCode = 416 # Range Not Satisfiable
                            $response.AddHeader("Content-Range", "bytes */$fileLength")
                        } else {
                            if ($end -ge $fileLength) {
                                $end = $fileLength - 1
                            }
                            $length = $end - $start + 1
                            $response.StatusCode = 206 # Partial Content
                            $response.AddHeader("Content-Range", "bytes $start-$end/$fileLength")
                            $response.ContentLength64 = $length
                            
                            $fileStream.Seek($start, [System.IO.SeekOrigin]::Begin) | Out-Null
                            
                            # Chunked response stream writing (64KB buffer)
                            $bufferSize = 65536
                            $buffer = New-Object byte[] $bufferSize
                            $bytesRemaining = $length
                            while ($bytesRemaining -gt 0) {
                                $chunkSize = [System.Math]::Min([int64]$bufferSize, $bytesRemaining)
                                $bytesRead = $fileStream.Read($buffer, 0, [int]$chunkSize)
                                if ($bytesRead -le 0) { break }
                                $response.OutputStream.Write($buffer, 0, $bytesRead)
                                $bytesRemaining -= $bytesRead
                            }
                        }
                    } else {
                        $response.ContentLength64 = $fileLength
                        $fileStream.CopyTo($response.OutputStream)
                    }
                }
            } finally {
                $fileStream.Close()
                $fileStream.Dispose()
            }
        } else {
            $response.StatusCode = 404
        }
        $response.Close()
    } catch {
        if ($listener.IsListening) {
            Write-Host "Error processing request: $ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
[System.IO.Directory]::SetCurrentDirectory($ScriptDir)

$port = 3000
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")

try {
    $listener.Start()
    Write-Host "=========================================================" -ForegroundColor Cyan
    Write-Host " K-WaveCare Local HTTP Server is running." -ForegroundColor Green
    Write-Host " Address: http://localhost:$port/" -ForegroundColor Cyan
    Write-Host " Close this window to stop the server." -ForegroundColor Yellow
    Write-Host "=========================================================" -ForegroundColor Cyan
    Start-Process "http://localhost:$port/"
} catch {
    Write-Error "서버 시작 실패: $_"
    Exit
}

function Get-MimeType($filePath) {
    $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
    switch ($ext) {
        ".html" { return "text/html; charset=utf-8" }
        ".css"  { return "text/css; charset=utf-8" }
        ".js"   { return "application/javascript; charset=utf-8" }
        ".png"  { return "image/png" }
        ".jpg"  { return "image/jpeg" }
        ".jpeg" { return "image/jpeg" }
        ".gif"  { return "image/gif" }
        ".svg"  { return "image/svg+xml" }
        ".ico"  { return "image/x-icon" }
        ".mp4"  { return "video/mp4" }
        default { return "application/octet-stream" }
    }
}

while ($listener.IsListening) {
    try {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response
        
        $urlPath = $request.Url.LocalPath
        if ($urlPath -eq "/") { $urlPath = "/index.html" }
        
        $decodedPath = [System.Net.WebUtility]::UrlDecode($urlPath).TrimStart('/')
        
        if (Test-Path $decodedPath -PathType Leaf) {
            $fileStream = [System.IO.File]::OpenRead($decodedPath)
            try {
                $fileLength = $fileStream.Length
                $response.ContentType = Get-MimeType($decodedPath)
                
                if ($request.HttpMethod -eq "HEAD") {
                    $response.ContentLength64 = $fileLength
                } else {
                    # Check for range request
                    if ($request.Headers["Range"]) {
                        $range = $request.Headers["Range"] -replace "bytes=",""
                        $parts = $range.Split("-")
                        
                        if ($parts[0] -eq "") {
                            # Suffix-byte-range: e.g. "-1000" means last 1000 bytes
                            $suffixLength = [int64]$parts[1]
                            $start = $fileLength - $suffixLength
                            if ($start -lt 0) { $start = 0 }
                            $end = $fileLength - 1
                        } else {
                            $start = [int64]$parts[0]
                            $end = $fileLength - 1
                            if ($parts.Length -gt 1 -and $parts[1] -ne "") {
                                $end = [int64]$parts[1]
                            }
                        }
                        
                        # Ensure boundaries are valid
                        if ($start -ge $fileLength) {
                            $response.StatusCode = 416 # Range Not Satisfiable
                            $response.AddHeader("Content-Range", "bytes */$fileLength")
                        } else {
                            if ($end -ge $fileLength) {
                                $end = $fileLength - 1
                            }
                            $length = $end - $start + 1
                            $response.StatusCode = 206 # Partial Content
                            $response.AddHeader("Content-Range", "bytes $start-$end/$fileLength")
                            $response.ContentLength64 = $length
                            
                            $fileStream.Seek($start, [System.IO.SeekOrigin]::Begin) | Out-Null
                            
                            # Chunked response stream writing (64KB buffer)
                            $bufferSize = 65536
                            $buffer = New-Object byte[] $bufferSize
                            $bytesRemaining = $length
                            while ($bytesRemaining -gt 0) {
                                $chunkSize = [System.Math]::Min([int64]$bufferSize, $bytesRemaining)
                                $bytesRead = $fileStream.Read($buffer, 0, [int]$chunkSize)
                                if ($bytesRead -le 0) { break }
                                $response.OutputStream.Write($buffer, 0, $bytesRead)
                                $bytesRemaining -= $bytesRead
                            }
                        }
                    } else {
                        $response.ContentLength64 = $fileLength
                        $fileStream.CopyTo($response.OutputStream)
                    }
                }
            } finally {
                $fileStream.Close()
                $fileStream.Dispose()
            }
        } else {
            $response.StatusCode = 404
        }
        $response.Close()
    } catch {
        if ($listener.IsListening) {
            Write-Host "요청 처리 중 오류 발생: $_"
        }
    }
}

"
        }
    }
}


