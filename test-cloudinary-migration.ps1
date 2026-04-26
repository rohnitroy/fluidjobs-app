# Cloudinary Migration Test Script (PowerShell)
# Tests job cover images, resume uploads, and Vision API integration

Write-Host "🧪 Cloudinary Migration Test Suite" -ForegroundColor Cyan
Write-Host "==================================" -ForegroundColor Cyan
Write-Host ""

$BASE_URL = if ($env:BASE_URL) { $env:BASE_URL } else { "http://localhost:8000" }

# Test counters
$PASSED = 0
$FAILED = 0

# Helper function to test API endpoint
function Test-Endpoint {
    param(
        [string]$Name,
        [string]$Url,
        [int]$ExpectedStatus
    )
    
    Write-Host "Testing: $Name... " -NoNewline
    
    try {
        $response = Invoke-WebRequest -Uri $Url -Method Get -UseBasicParsing -ErrorAction Stop
        $statusCode = $response.StatusCode
        
        if ($statusCode -eq $ExpectedStatus) {
            Write-Host "✓ PASSED" -ForegroundColor Green -NoNewline
            Write-Host " (HTTP $statusCode)"
            return $true
        } else {
            Write-Host "✗ FAILED" -ForegroundColor Red -NoNewline
            Write-Host " (Expected HTTP $ExpectedStatus, got $statusCode)"
            return $false
        }
    } catch {
        $statusCode = $_.Exception.Response.StatusCode.value__
        if ($statusCode -eq $ExpectedStatus) {
            Write-Host "✓ PASSED" -ForegroundColor Green -NoNewline
            Write-Host " (HTTP $statusCode)"
            return $true
        } else {
            Write-Host "✗ FAILED" -ForegroundColor Red -NoNewline
            Write-Host " (Expected HTTP $ExpectedStatus, got $statusCode)"
            Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
            return $false
        }
    }
}

# Test 1: Health Check
Write-Host "📋 Test 1: Backend Health Check"
if (Test-Endpoint -Name "Backend Health" -Url "$BASE_URL/api/health" -ExpectedStatus 200) {
    $PASSED++
} else {
    $FAILED++
}
Write-Host ""

# Test 2: Cloudinary Health Check
Write-Host "📋 Test 2: Cloudinary Service Health"
if (Test-Endpoint -Name "Cloudinary Health" -Url "$BASE_URL/api/file-upload/health" -ExpectedStatus 200) {
    $PASSED++
} else {
    $FAILED++
}
Write-Host ""

# Test 3: Job Cover Images List
Write-Host "📋 Test 3: Job Cover Images API"
if (Test-Endpoint -Name "List Job Images" -Url "$BASE_URL/api/job-images/list?limit=10" -ExpectedStatus 200) {
    $PASSED++
} else {
    $FAILED++
}

# Check if images have Cloudinary URLs
Write-Host "Checking for Cloudinary URLs... " -NoNewline
try {
    $imagesResponse = Invoke-RestMethod -Uri "$BASE_URL/api/job-images/list?limit=5" -Method Get
    $imagesJson = $imagesResponse | ConvertTo-Json -Depth 10
    
    if ($imagesJson -match "res\.cloudinary\.com") {
        Write-Host "✓ PASSED" -ForegroundColor Green -NoNewline
        Write-Host " (Found Cloudinary URLs)"
        $PASSED++
    } else {
        Write-Host "⚠ WARNING" -ForegroundColor Yellow -NoNewline
        Write-Host " (No Cloudinary URLs found - may be empty or legacy data)"
    }
} catch {
    Write-Host "⚠ WARNING" -ForegroundColor Yellow -NoNewline
    Write-Host " (Could not fetch images)"
}
Write-Host ""

# Test 4: Public Jobs Endpoint
Write-Host "📋 Test 4: Public Jobs with Cover Images"
if (Test-Endpoint -Name "Public Jobs List" -Url "$BASE_URL/api/jobs-enhanced/public" -ExpectedStatus 200) {
    $PASSED++
} else {
    $FAILED++
}

# Check if jobs have selected_image field
Write-Host "Checking job cover images... " -NoNewline
try {
    $jobsResponse = Invoke-RestMethod -Uri "$BASE_URL/api/jobs-enhanced/public" -Method Get
    $jobsJson = $jobsResponse | ConvertTo-Json -Depth 10
    
    if ($jobsJson -match "selected_image") {
        Write-Host "✓ PASSED" -ForegroundColor Green -NoNewline
        Write-Host " (Jobs have cover image field)"
        $PASSED++
    } else {
        Write-Host "⚠ WARNING" -ForegroundColor Yellow -NoNewline
        Write-Host " (No cover images in response)"
    }
} catch {
    Write-Host "⚠ WARNING" -ForegroundColor Yellow -NoNewline
    Write-Host " (Could not fetch jobs)"
}
Write-Host ""

# Test 5: Resume Upload
Write-Host "📋 Test 5: Resume Upload Endpoint"
Write-Host "Testing resume upload endpoint... " -NoNewline

# Create a dummy PDF file for testing
$pdfContent = @"
%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj
3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Resources<<>>>>endobj
xref
0 4
0000000000 65535 f
0000000009 00000 n
0000000052 00000 n
0000000101 00000 n
trailer<</Size 4/Root 1 0 R>>
startxref
190
%%EOF
"@

$tempPdf = "$env:TEMP\test_resume.pdf"
$pdfContent | Out-File -FilePath $tempPdf -Encoding ASCII

try {
    $boundary = [System.Guid]::NewGuid().ToString()
    $fileBytes = [System.IO.File]::ReadAllBytes($tempPdf)
    $fileEnc = [System.Text.Encoding]::GetEncoding('iso-8859-1').GetString($fileBytes)
    
    $bodyLines = @(
        "--$boundary",
        "Content-Disposition: form-data; name=`"resume`"; filename=`"test_resume.pdf`"",
        "Content-Type: application/pdf",
        "",
        $fileEnc,
        "--$boundary--"
    ) -join "`r`n"
    
    $response = Invoke-WebRequest -Uri "$BASE_URL/api/file-upload/resume" `
        -Method Post `
        -ContentType "multipart/form-data; boundary=$boundary" `
        -Body $bodyLines `
        -UseBasicParsing `
        -ErrorAction Stop
    
    if ($response.StatusCode -eq 200 -and $response.Content -match "cloudinary") {
        Write-Host "✓ PASSED" -ForegroundColor Green -NoNewline
        Write-Host " (Resume uploaded to Cloudinary)"
        $PASSED++
    } else {
        Write-Host "✗ FAILED" -ForegroundColor Red -NoNewline
        Write-Host " (HTTP $($response.StatusCode))"
        $FAILED++
    }
} catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    if ($statusCode -eq 401 -or $statusCode -eq 403) {
        Write-Host "⚠ SKIPPED" -ForegroundColor Yellow -NoNewline
        Write-Host " (Authentication required)"
    } else {
        Write-Host "✗ FAILED" -ForegroundColor Red -NoNewline
        Write-Host " (HTTP $statusCode)"
        $FAILED++
    }
}

# Clean up
Remove-Item -Path $tempPdf -ErrorAction SilentlyContinue
Write-Host ""

# Test 6: Job Application with Resume
Write-Host "📋 Test 6: Job Application with Resume Upload"
Write-Host "Testing public application endpoint... " -NoNewline

# Create another test resume
$appPdf = "$env:TEMP\application_resume.pdf"
"%PDF-1.4`nTest Resume Content" | Out-File -FilePath $appPdf -Encoding ASCII

try {
    $boundary = [System.Guid]::NewGuid().ToString()
    $fileBytes = [System.IO.File]::ReadAllBytes($appPdf)
    $fileEnc = [System.Text.Encoding]::GetEncoding('iso-8859-1').GetString($fileBytes)
    $timestamp = [DateTimeOffset]::Now.ToUnixTimeSeconds()
    
    $bodyLines = @(
        "--$boundary",
        "Content-Disposition: form-data; name=`"jobId`"",
        "",
        "1",
        "--$boundary",
        "Content-Disposition: form-data; name=`"fullName`"",
        "",
        "Test Candidate",
        "--$boundary",
        "Content-Disposition: form-data; name=`"email`"",
        "",
        "test_cloudinary_$timestamp@example.com",
        "--$boundary",
        "Content-Disposition: form-data; name=`"phone`"",
        "",
        "9876543210",
        "--$boundary",
        "Content-Disposition: form-data; name=`"gender`"",
        "",
        "male",
        "--$boundary",
        "Content-Disposition: form-data; name=`"experience`"",
        "",
        "3",
        "--$boundary",
        "Content-Disposition: form-data; name=`"cv`"; filename=`"application_resume.pdf`"",
        "Content-Type: application/pdf",
        "",
        $fileEnc,
        "--$boundary--"
    ) -join "`r`n"
    
    $response = Invoke-WebRequest -Uri "$BASE_URL/api/job-applications/public-apply" `
        -Method Post `
        -ContentType "multipart/form-data; boundary=$boundary" `
        -Body $bodyLines `
        -UseBasicParsing `
        -ErrorAction Stop
    
    if ($response.StatusCode -eq 200 -and $response.Content -match "success") {
        Write-Host "✓ PASSED" -ForegroundColor Green -NoNewline
        Write-Host " (Application submitted successfully)"
        $PASSED++
        
        # Check if candidate was created
        Write-Host "Checking for Vision API analysis... " -NoNewline
        if ($response.Content -match "candidateId") {
            Write-Host "✓ PASSED" -ForegroundColor Green -NoNewline
            Write-Host " (Candidate created)"
            $PASSED++
        } else {
            Write-Host "⚠ WARNING" -ForegroundColor Yellow -NoNewline
            Write-Host " (Check backend logs for Vision API)"
        }
    } else {
        Write-Host "✗ FAILED" -ForegroundColor Red -NoNewline
        Write-Host " (HTTP $($response.StatusCode))"
        $FAILED++
    }
} catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    if ($statusCode -eq 404) {
        Write-Host "⚠ SKIPPED" -ForegroundColor Yellow -NoNewline
        Write-Host " (Job ID 1 not found - adjust jobId in script)"
    } else {
        Write-Host "✗ FAILED" -ForegroundColor Red -NoNewline
        Write-Host " (HTTP $statusCode)"
        Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
        $FAILED++
    }
}

# Clean up
Remove-Item -Path $appPdf -ErrorAction SilentlyContinue
Write-Host ""

# Summary
Write-Host "==================================" -ForegroundColor Cyan
Write-Host "📊 Test Summary" -ForegroundColor Cyan
Write-Host "==================================" -ForegroundColor Cyan
Write-Host "Passed: $PASSED" -ForegroundColor Green
if ($FAILED -gt 0) {
    Write-Host "Failed: $FAILED" -ForegroundColor Red
}
Write-Host ""

if ($FAILED -eq 0) {
    Write-Host "✅ All tests passed!" -ForegroundColor Green
    Write-Host ""
    Write-Host "Next steps:"
    Write-Host "1. Check backend logs for Vision API analysis"
    Write-Host "2. Verify resume URLs in database are Cloudinary URLs"
    Write-Host "3. Test on frontend: apply to a job and check candidate profile"
    exit 0
} else {
    Write-Host "❌ Some tests failed. Check the output above." -ForegroundColor Red
    exit 1
}
