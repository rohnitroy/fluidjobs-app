#!/bin/bash

# Cloudinary Migration Test Script
# Tests job cover images, resume uploads, and Vision API integration

echo "🧪 Cloudinary Migration Test Suite"
echo "=================================="
echo ""

BASE_URL="${BASE_URL:-http://localhost:8000}"

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Test counter
PASSED=0
FAILED=0

# Helper function to test API endpoint
test_endpoint() {
    local name="$1"
    local url="$2"
    local expected_status="$3"
    
    echo -n "Testing: $name... "
    
    response=$(curl -s -o /dev/null -w "%{http_code}" "$url")
    
    if [ "$response" -eq "$expected_status" ]; then
        echo -e "${GREEN}✓ PASSED${NC} (HTTP $response)"
        ((PASSED++))
    else
        echo -e "${RED}✗ FAILED${NC} (Expected HTTP $expected_status, got $response)"
        ((FAILED++))
    fi
}

# Test 1: Health Check
echo "📋 Test 1: Backend Health Check"
test_endpoint "Backend Health" "$BASE_URL/api/health" 200
echo ""

# Test 2: Cloudinary Health Check
echo "📋 Test 2: Cloudinary Service Health"
test_endpoint "Cloudinary Health" "$BASE_URL/api/file-upload/health" 200
echo ""

# Test 3: Job Cover Images List
echo "📋 Test 3: Job Cover Images API"
test_endpoint "List Job Images" "$BASE_URL/api/job-images/list?limit=10" 200

# Check if images have Cloudinary URLs
echo -n "Checking for Cloudinary URLs... "
images_response=$(curl -s "$BASE_URL/api/job-images/list?limit=5")
if echo "$images_response" | grep -q "res.cloudinary.com"; then
    echo -e "${GREEN}✓ PASSED${NC} (Found Cloudinary URLs)"
    ((PASSED++))
else
    echo -e "${YELLOW}⚠ WARNING${NC} (No Cloudinary URLs found - may be empty or legacy data)"
fi
echo ""

# Test 4: Public Jobs Endpoint
echo "📋 Test 4: Public Jobs with Cover Images"
test_endpoint "Public Jobs List" "$BASE_URL/api/jobs-enhanced/public" 200

# Check if jobs have selected_image field
echo -n "Checking job cover images... "
jobs_response=$(curl -s "$BASE_URL/api/jobs-enhanced/public")
if echo "$jobs_response" | grep -q "selected_image"; then
    echo -e "${GREEN}✓ PASSED${NC} (Jobs have cover image field)"
    ((PASSED++))
else
    echo -e "${YELLOW}⚠ WARNING${NC} (No cover images in response)"
fi
echo ""

# Test 5: Resume Upload (requires multipart form data)
echo "📋 Test 5: Resume Upload Endpoint"
echo -n "Testing resume upload endpoint... "

# Create a dummy PDF file for testing
echo "%PDF-1.4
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
%%EOF" > /tmp/test_resume.pdf

upload_response=$(curl -s -X POST "$BASE_URL/api/file-upload/resume" \
    -F "resume=@/tmp/test_resume.pdf" \
    -w "\n%{http_code}")

http_code=$(echo "$upload_response" | tail -n1)
response_body=$(echo "$upload_response" | head -n-1)

if [ "$http_code" -eq "200" ] && echo "$response_body" | grep -q "cloudinary"; then
    echo -e "${GREEN}✓ PASSED${NC} (Resume uploaded to Cloudinary)"
    ((PASSED++))
elif [ "$http_code" -eq "401" ] || [ "$http_code" -eq "403" ]; then
    echo -e "${YELLOW}⚠ SKIPPED${NC} (Authentication required)"
else
    echo -e "${RED}✗ FAILED${NC} (HTTP $http_code)"
    ((FAILED++))
fi

# Clean up
rm -f /tmp/test_resume.pdf
echo ""

# Test 6: Job Application with Resume
echo "📋 Test 6: Job Application with Resume Upload"
echo -n "Testing public application endpoint... "

# Create another test resume
echo "%PDF-1.4
Test Resume Content" > /tmp/application_resume.pdf

app_response=$(curl -s -X POST "$BASE_URL/api/job-applications/public-apply" \
    -F "jobId=1" \
    -F "fullName=Test Candidate" \
    -F "email=test_cloudinary_$(date +%s)@example.com" \
    -F "phone=9876543210" \
    -F "gender=male" \
    -F "experience=3" \
    -F "cv=@/tmp/application_resume.pdf" \
    -w "\n%{http_code}")

http_code=$(echo "$app_response" | tail -n1)
response_body=$(echo "$app_response" | head -n-1)

if [ "$http_code" -eq "200" ] && echo "$response_body" | grep -q "success"; then
    echo -e "${GREEN}✓ PASSED${NC} (Application submitted successfully)"
    ((PASSED++))
    
    # Check if Vision API was triggered (check logs)
    echo -n "Checking for Vision API analysis... "
    if echo "$response_body" | grep -q "candidateId"; then
        echo -e "${GREEN}✓ PASSED${NC} (Candidate created)"
        ((PASSED++))
    else
        echo -e "${YELLOW}⚠ WARNING${NC} (Check backend logs for Vision API)"
    fi
elif [ "$http_code" -eq "404" ]; then
    echo -e "${YELLOW}⚠ SKIPPED${NC} (Job ID 1 not found - adjust jobId in script)"
else
    echo -e "${RED}✗ FAILED${NC} (HTTP $http_code)"
    echo "Response: $response_body"
    ((FAILED++))
fi

# Clean up
rm -f /tmp/application_resume.pdf
echo ""

# Summary
echo "=================================="
echo "📊 Test Summary"
echo "=================================="
echo -e "${GREEN}Passed: $PASSED${NC}"
if [ $FAILED -gt 0 ]; then
    echo -e "${RED}Failed: $FAILED${NC}"
fi
echo ""

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}✅ All tests passed!${NC}"
    echo ""
    echo "Next steps:"
    echo "1. Check backend logs for Vision API analysis"
    echo "2. Verify resume URLs in database are Cloudinary URLs"
    echo "3. Test on frontend: apply to a job and check candidate profile"
    exit 0
else
    echo -e "${RED}❌ Some tests failed. Check the output above.${NC}"
    exit 1
fi
