$ErrorActionPreference = 'Stop'

$manifestPath = Join-Path $PSScriptRoot '..\backend\tests\AgriVision.ApiTests\Contracts\api_manifest.json'
$outputPath = Join-Path $PSScriptRoot 'AgriVision-API.postman_collection.json'
$manifest = Get-Content $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json

function U([string]$s) {
    return [System.Text.RegularExpressions.Regex]::Unescape($s)
}

$collectionVariables = @(
    @{ key = 'base_url'; value = 'http://localhost:5080' },
    @{ key = 'login_email'; value = 'postman_user@example.com' },
    @{ key = 'login_password'; value = '' },
    @{ key = 'new_password'; value = '' },
    @{ key = 'admin_email'; value = 'admin@agrivision.ai' },
    @{ key = 'admin_password'; value = '' },
    @{ key = 'auth_token'; value = '' },
    @{ key = 'admin_auth_token'; value = '' },
    @{ key = 'userId'; value = '' },
    @{ key = 'adminUserId'; value = '' },
    @{ key = 'targetUserId'; value = '' },
    @{ key = 'plantId'; value = '' },
    @{ key = 'diseaseId'; value = '' },
    @{ key = 'plantDiseaseId'; value = '' },
    @{ key = 'agriculturalProfileId'; value = '' },
    @{ key = 'predictionId'; value = '' },
    @{ key = 'predictionImageId'; value = '' },
    @{ key = 'adminImageId'; value = '' },
    @{ key = 'notificationId'; value = '' },
    @{ key = 'medicineId'; value = '' },
    @{ key = 'knowledgeDocumentId'; value = '' },
    @{ key = 'catalogKind'; value = 'plants' },
    @{ key = 'catalogItemId'; value = '' },
    @{ key = 'twoFactorChallengeId'; value = '' },
    @{ key = 'passwordChangeChallengeId'; value = '' },
    @{ key = 'verificationCode'; value = '00000000' },
    @{ key = 'guestToken'; value = '' },
    @{ key = 'avatarKey'; value = '' },
    @{ key = 'sampleImagePath'; value = 'frontend/src/assets/diagnosis/ca_chua_chay_la_som.jpg' }
)

function Convert-Route([string]$route) {
    # Explicit semantic ID mapping per route - never emit generic {{id}}.
    $r = $route
    switch -Regex ($route) {
        '^/api/plants/\{id:guid\}$' {
            $r = '/api/plants/{{plantId}}'
        }
        '^/api/diseases/\{id:guid\}$' {
            $r = '/api/diseases/{{diseaseId}}'
        }
        '^/api/admin/diseases/\{id:guid\}/approval$' {
            $r = '/api/admin/diseases/{{diseaseId}}/approval'
        }
        '^/api/admin/plant-diseases/\{id:guid\}/availability$' {
            $r = '/api/admin/plant-diseases/{{plantDiseaseId}}/availability'
        }
        '^/api/catalog/\{kind\}/\{id:guid\}/image$' {
            $r = '/api/catalog/{{catalogKind}}/{{catalogItemId}}/image'
        }
        '^/api/admin/catalog/\{kind\}/\{id:guid\}$' {
            $r = '/api/admin/catalog/{{catalogKind}}/{{catalogItemId}}'
        }
        '^/api/agricultural-profiles/\{id:guid\}$' {
            $r = '/api/agricultural-profiles/{{agriculturalProfileId}}'
        }
        '^/api/predictions/\{id:guid\}$' {
            $r = '/api/predictions/{{predictionId}}'
        }
        '^/api/predictions/\{id:guid\}/images/\{imageid:guid\}$' {
            $r = '/api/predictions/{{predictionId}}/images/{{predictionImageId}}'
        }
        '^/api/predictions/\{id:guid\}/agricultural-profile$' {
            $r = '/api/predictions/{{predictionId}}/agricultural-profile'
        }
        '^/api/predictions/\{id:guid\}/agricultural-profile/\{profileId:guid\}$' {
            $r = '/api/predictions/{{predictionId}}/agricultural-profile/{{agriculturalProfileId}}'
        }
        '^/api/users/notifications/\{id:guid\}/read$' {
            $r = '/api/users/notifications/{{notificationId}}/read'
        }
        '^/api/users/notifications/\{id:guid\}$' {
            $r = '/api/users/notifications/{{notificationId}}'
        }
        '^/api/users/avatar/\{\*key\}$' {
            $r = '/api/users/avatar/{{avatarKey}}'
        }
        '^/api/admin/users/\{id:guid\}$' {
            $r = '/api/admin/users/{{targetUserId}}'
        }
        '^/api/admin/users/\{id:guid\}/(status|role|warnings|logout-all)$' {
            $suffix = $Matches[1]
            $r = "/api/admin/users/{{targetUserId}}/$suffix"
        }
        '^/api/admin/images/\{id:guid\}$' {
            $r = '/api/admin/images/{{adminImageId}}'
        }
        '^/api/admin/images/\{id:guid\}/(content|warnings)$' {
            $suffix = $Matches[1]
            $r = "/api/admin/images/{{adminImageId}}/$suffix"
        }
        '^/api/medicines/\{id:guid\}$' {
            $r = '/api/medicines/{{medicineId}}'
        }
        '^/api/admin/medicines/\{id:guid\}$' {
            $r = '/api/admin/medicines/{{medicineId}}'
        }
        '^/api/admin/medicines/\{id:guid\}/publication$' {
            $r = '/api/admin/medicines/{{medicineId}}/publication'
        }
        '^/api/admin/medicines/\{id:guid\}/uses/\{plantDiseaseId:guid\}$' {
            $r = '/api/admin/medicines/{{medicineId}}/uses/{{plantDiseaseId}}'
        }
        '^/api/knowledge-documents/\{id:guid\}$' {
            $r = '/api/knowledge-documents/{{knowledgeDocumentId}}'
        }
        '^/api/admin/knowledge-documents/\{id:guid\}$' {
            $r = '/api/admin/knowledge-documents/{{knowledgeDocumentId}}'
        }
        '^/api/admin/knowledge-documents/\{id:guid\}/publication$' {
            $r = '/api/admin/knowledge-documents/{{knowledgeDocumentId}}/publication'
        }
    }

    if ($r -match '(?<!\{)\{[^\{\}]+\}(?!\})' -or $r -match '\{\{id\}\}') {
        throw "Unmapped or generic route parameter in '$route' -> '$r'"
    }
    return $r
}

function Get-AuthMode([string]$method, [string]$route, [string]$variant = '') {
    if ($variant -eq 'guest') { return 'noauth' }
    if ($variant -eq 'auth') { return 'user' }

    # Admin-only endpoints
    if ($route -match '^/api/admin/') { return 'admin' }
    if ($method -in @('POST', 'PUT', 'DELETE') -and $route -match '^/api/(plants|diseases)(/|$)') { return 'admin' }
    if ($method -in @('PUT', 'DELETE') -and $route -eq '/api/catalog/{kind}/{id:guid}/image') { return 'admin' }

    # Public endpoints
    if ($route -in @(
        '/api/health',
        '/api/health/deps',
        '/api/auth/register',
        '/api/auth/login',
        '/api/auth/google',
        '/api/auth/forgot-password',
        '/api/auth/reset-password',
        '/api/auth/reset-password/verify',
        '/api/auth/two-factor/login',
        '/api/auth/two-factor/login/resend',
        '/api/predictions/guest/image'
    )) { return 'noauth' }

    if ($method -eq 'GET' -and (
        $route -match '^/api/(plants|diseases|plant-diseases|medicines|knowledge-documents)(/|$)' -or
        $route -eq '/api/catalog/{kind}/{id:guid}/image'
    )) { return 'noauth' }

    # Everything else requires authenticated user bearer token
    return 'user'
}

function Get-QueryParams([string]$method, [string]$route) {
    $q = @()
    if ($method -eq 'GET' -and $route -in @('/api/plants', '/api/diseases')) {
        $q += @{ key = 'includeInactive'; value = 'false'; disabled = $true; description = 'Admin only: include soft-deleted/inactive items' }
    }
    elseif ($method -eq 'GET' -and $route -in @(
        '/api/plant-diseases',
        '/api/admin/plant-diseases',
        '/api/medicines',
        '/api/admin/medicines',
        '/api/knowledge-documents',
        '/api/admin/knowledge-documents'
    )) {
        $q += @{ key = 'pageNumber'; value = '1'; disabled = $false }
        $q += @{ key = 'pageSize'; value = '20'; disabled = $false }
        $q += @{ key = 'plantId'; value = '{{plantId}}'; disabled = $true }
        $q += @{ key = 'diseaseId'; value = '{{diseaseId}}'; disabled = $true }
        $q += @{ key = 'search'; value = ''; disabled = $true }
    }
    elseif ($method -eq 'GET' -and $route -eq '/api/predictions') {
        $q += @{ key = 'pageNumber'; value = '1'; disabled = $false }
        $q += @{ key = 'pageSize'; value = '10'; disabled = $false }
        $q += @{ key = 'agriculturalProfileId'; value = '{{agriculturalProfileId}}'; disabled = $true }
        $q += @{ key = 'plantId'; value = '{{plantId}}'; disabled = $true }
        $q += @{ key = 'diseaseId'; value = '{{diseaseId}}'; disabled = $true }
        $q += @{ key = 'fromDate'; value = '2026-01-01'; disabled = $true }
        $q += @{ key = 'toDate'; value = '2026-12-31'; disabled = $true }
    }
    elseif ($method -eq 'GET' -and $route -eq '/api/admin/users') {
        $q += @{ key = 'pageNumber'; value = '1'; disabled = $false }
        $q += @{ key = 'pageSize'; value = '10'; disabled = $false }
        $q += @{ key = 'search'; value = ''; disabled = $true }
        $q += @{ key = 'role'; value = 'User'; disabled = $true; description = 'User or Admin' }
        $q += @{ key = 'isActive'; value = 'true'; disabled = $true }
    }
    elseif ($method -eq 'GET' -and $route -in @('/api/admin/users/audit-logs', '/api/admin/audit-logs')) {
        $q += @{ key = 'pageNumber'; value = '1'; disabled = $false }
        $q += @{ key = 'pageSize'; value = '20'; disabled = $false }
    }
    elseif ($method -eq 'GET' -and $route -in @('/api/users/notifications', '/api/admin/images', '/api/admin/sessions')) {
        $q += @{ key = 'pageNumber'; value = '1'; disabled = $false }
        $q += @{ key = 'pageSize'; value = '10'; disabled = $false }
        $q += @{ key = 'search'; value = ''; disabled = $true }
    }
    elseif ($method -eq 'POST' -and $route -in @(
        '/api/auth/two-factor/setup',
        '/api/auth/two-factor/setup/verify',
        '/api/auth/two-factor/setup/resend'
    )) {
        $q += @{ key = 'enabled'; value = 'true'; disabled = $false; description = 'true to enable 2FA, false to disable 2FA' }
    }
    return $q
}

function Get-Body([string]$method, [string]$route, [string]$variant = '') {
    if ($method -eq 'GET' -or $method -eq 'DELETE') { return $null }

    # Endpoints with no request body
    if ($route -in @(
        '/api/auth/logout',
        '/api/auth/two-factor/setup',
        '/api/users/change-password/code',
        '/api/users/notifications/{id:guid}/read',
        '/api/users/notifications/read',
        '/api/admin/users/{id:guid}/logout-all'
    )) { return $null }

    # Multipart endpoints handled separately
    if ($route -in @('/api/predictions', '/api/users/avatar', '/api/catalog/{kind}/{id:guid}/image')) {
        return $null
    }

    if ($route -eq '/api/auth/register') {
        return [ordered]@{ fullName = 'Postman User'; email = '{{login_email}}'; password = '{{login_password}}' }
    }
    if ($route -eq '/api/auth/login' -and $variant -eq 'admin') {
        return [ordered]@{ email = '{{admin_email}}'; password = '{{admin_password}}' }
    }
    if ($route -eq '/api/auth/login') {
        return [ordered]@{ email = '{{login_email}}'; password = '{{login_password}}' }
    }
    if ($route -eq '/api/auth/google') {
        return [ordered]@{ credential = 'replace-with-google-id-token' }
    }
    if ($route -eq '/api/auth/forgot-password') {
        return [ordered]@{ email = '{{login_email}}' }
    }
    if ($route -eq '/api/auth/reset-password/verify') {
        return [ordered]@{ code = '{{verificationCode}}' }
    }
    if ($route -eq '/api/auth/reset-password') {
        return [ordered]@{ code = '{{verificationCode}}'; password = '{{new_password}}' }
    }
    if ($route -in @('/api/auth/two-factor/setup/verify', '/api/auth/two-factor/login')) {
        return [ordered]@{ challengeId = '{{twoFactorChallengeId}}'; code = '{{verificationCode}}' }
    }
    if ($route -in @('/api/auth/two-factor/setup/resend', '/api/auth/two-factor/login/resend')) {
        return [ordered]@{ challengeId = '{{twoFactorChallengeId}}' }
    }
    if ($route -eq '/api/users/profile') {
        return [ordered]@{ fullName = 'Postman Updated User' }
    }
    if ($route -eq '/api/users/change-password/code/resend') {
        return [ordered]@{ challengeId = '{{passwordChangeChallengeId}}' }
    }
    if ($route -eq '/api/users/change-password') {
        return [ordered]@{
            currentPassword = '{{login_password}}'
            newPassword = '{{new_password}}'
            confirmPassword = '{{new_password}}'
            verificationChallengeId = '{{passwordChangeChallengeId}}'
            verificationCode = '{{verificationCode}}'
        }
    }
    if ($route -eq '/api/plants' -and $method -eq 'POST') {
        return [ordered]@{
            name = 'Ca_chua_postman'
            vietnameseName = (U 'C\u00e0 chua m\u1eabu Postman')
            scientificName = 'Solanum lycopersicum'
            description = 'Postman local test plant (Tomato-only catalog)'
            category = (U 'C\u00e2y \u0103n tr\u00e1i')
        }
    }
    if ($route -eq '/api/plants/{id:guid}' -and $method -eq 'PUT') {
        return [ordered]@{
            name = 'Ca_chua_postman_updated'
            vietnameseName = (U 'C\u00e0 chua m\u1eabu Postman (Updated)')
            scientificName = 'Solanum lycopersicum'
            description = 'Updated from Postman local test'
            isActive = $true
            category = (U 'Kh\u00e1c')
        }
    }
    if ($route -eq '/api/diseases' -and $method -eq 'POST') {
        return [ordered]@{
            name = 'Benh_mau_postman'
            vietnameseName = (U 'B\u1ec7nh m\u1eabu Postman')
            description = 'Postman local test disease'
            symptoms = 'Leaf spots observed in local test'
            treatment = 'Apply recommended treatment'
            prevention = 'Maintain good field sanitation'
            conditionType = 'Disease'
        }
    }
    if ($route -eq '/api/diseases/{id:guid}' -and $method -eq 'PUT') {
        return [ordered]@{
            name = 'Benh_mau_postman_updated'
            vietnameseName = (U 'B\u1ec7nh m\u1eabu Postman (Updated)')
            description = 'Updated from Postman local test'
            symptoms = 'Updated symptoms'
            treatment = 'Updated treatment'
            prevention = 'Updated prevention'
            isActive = $true
            conditionType = 'Disease'
        }
    }
    if ($route -eq '/api/admin/diseases/{id:guid}/approval') {
        return [ordered]@{ isContentApproved = $true }
    }
    if ($route -eq '/api/admin/plant-diseases' -and $method -eq 'POST') {
        return [ordered]@{ plantId = '{{plantId}}'; diseaseId = '{{diseaseId}}' }
    }
    if ($route -eq '/api/admin/plant-diseases/{id:guid}/availability') {
        return [ordered]@{ isActive = $true }
    }
    if ($route -in @('/api/agricultural-profiles', '/api/agricultural-profiles/{id:guid}')) {
        return [ordered]@{ name = 'Vuon Ca Chua Postman'; description = 'Agricultural profile created for local Postman testing' }
    }
    if ($route -eq '/api/predictions/guest/save') {
        return [ordered]@{ guestToken = '{{guestToken}}' }
    }
    if ($route -eq '/api/predictions/{id:guid}/agricultural-profile') {
        return [ordered]@{ agriculturalProfileId = '{{agriculturalProfileId}}' }
    }
    if ($route -eq '/api/admin/users/{id:guid}/status') {
        return [ordered]@{ isActive = $false; reason = 'Postman local status test' }
    }
    if ($route -eq '/api/admin/users/{id:guid}/role') {
        return [ordered]@{ role = 'User' }
    }
    if ($route -in @('/api/admin/users/{id:guid}/warnings', '/api/admin/images/{id:guid}/warnings')) {
        return [ordered]@{ message = 'Postman local warning notification' }
    }
    if ($route -in @('/api/admin/medicines/{id:guid}/publication', '/api/admin/knowledge-documents/{id:guid}/publication')) {
        return [ordered]@{ isApproved = $true; isPublic = $true; isActive = $true }
    }
    if ($route -eq '/api/admin/medicines/{id:guid}/uses/{plantDiseaseId:guid}') {
        return [ordered]@{ labelDirections = 'Follow label dosage and safety interval'; isApproved = $true }
    }
    if ($route -in @('/api/admin/medicines', '/api/admin/medicines/{id:guid}')) {
        return [ordered]@{
            productName = 'Postman Medicine'
            activeIngredient = 'Mancozeb 80%'
            targetUse = 'Tomato fungal leaf spot'
            sourceUrl = 'https://example.com/medicine-source'
            safetyWarning = 'Wear protective gear when spraying'
            labelReference = 'Label ref #001'
        }
    }
    if ($route -in @('/api/admin/knowledge-documents', '/api/admin/knowledge-documents/{id:guid}')) {
        return [ordered]@{
            title = 'Postman Tomato Care Guide'
            content = 'Detailed tomato disease management guide for local testing.'
            sourceUrl = 'https://example.com/knowledge-source'
            plantDiseaseIds = @('{{plantDiseaseId}}')
        }
    }

    throw "No body definition for $method $route"
}

function Get-PreRequestScript([string]$method, [string]$route) {
    $guidCheck = 'const guidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;'
    $helper = @(
        $guidCheck,
        "function requireGuid(varName, hint) {",
        "  const raw = String(pm.variables.get(varName) || '').trim();",
        "  if (!guidRe.test(raw)) {",
        "    if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
        "    throw new Error('Blocked unsafe request: ' + varName + ' must be set to a valid fixture GUID (' + hint + ').');",
        "  }",
        "  return raw;",
        "}"
    )

    # Guard mutating Admin user requests: require explicit non-self targetUserId.
    if ($route -in @(
        '/api/admin/users/{id:guid}/status',
        '/api/admin/users/{id:guid}/role',
        '/api/admin/users/{id:guid}/warnings',
        '/api/admin/users/{id:guid}/logout-all'
    )) {
        return @($helper + @(
            "const targetUserId = requireGuid('targetUserId', 'run POST /api/auth/register for a dedicated test user or set targetUserId explicitly');",
            "const adminUserId = String(pm.variables.get('adminUserId') || '').trim();",
            "if (adminUserId && targetUserId.toLowerCase() === adminUserId.toLowerCase()) {",
            "  if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
            "  throw new Error('Blocked unsafe request: targetUserId must not match adminUserId.');",
            "}"
        ))
    }

    # Guard mutating Admin image requests: require explicit fixture adminImageId.
    if (($method -eq 'POST' -and $route -eq '/api/admin/images/{id:guid}/warnings') -or
        ($method -eq 'DELETE' -and $route -eq '/api/admin/images/{id:guid}')) {
        return @($helper + @(
            "requireGuid('adminImageId', 'create a fixture prediction image via POST /api/predictions or set adminImageId explicitly');"
        ))
    }

    # Guard destructive & mutating fixture endpoints so no write runs with missing/invalid target IDs.
    if ($method -in @('PUT', 'DELETE') -and $route -eq '/api/plants/{id:guid}') {
        return @($helper + @("requireGuid('plantId', 'create a fixture plant via POST /api/plants or set plantId explicitly');"))
    }
    if ($method -in @('PUT', 'DELETE') -and $route -in @('/api/diseases/{id:guid}', '/api/admin/diseases/{id:guid}/approval')) {
        return @($helper + @("requireGuid('diseaseId', 'create a fixture disease via POST /api/diseases or set diseaseId explicitly');"))
    }
    if ($method -eq 'POST' -and $route -eq '/api/admin/plant-diseases') {
        return @($helper + @(
            "requireGuid('plantId', 'create an active fixture plant via POST /api/plants or set plantId explicitly');",
            "requireGuid('diseaseId', 'create an active fixture disease via POST /api/diseases or set diseaseId explicitly');"
        ))
    }
    if ($method -eq 'PUT' -and $route -eq '/api/admin/plant-diseases/{id:guid}/availability') {
        return @($helper + @("requireGuid('plantDiseaseId', 'create a fixture plant-disease link via POST /api/admin/plant-diseases or set plantDiseaseId explicitly');"))
    }
    if ($method -in @('PUT', 'DELETE') -and $route -in @('/api/catalog/{kind}/{id:guid}/image', '/api/admin/catalog/{kind}/{id:guid}')) {
        return @($helper + @("requireGuid('catalogItemId', 'create a fixture catalog item or set catalogItemId explicitly');"))
    }
    if ($method -in @('PUT', 'DELETE') -and $route -eq '/api/agricultural-profiles/{id:guid}') {
        return @($helper + @("requireGuid('agriculturalProfileId', 'create a fixture profile via POST /api/agricultural-profiles or set agriculturalProfileId explicitly');"))
    }
    if ($method -eq 'PUT' -and $route -eq '/api/predictions/{id:guid}/agricultural-profile') {
        return @($helper + @(
            "requireGuid('predictionId', 'create a fixture prediction via POST /api/predictions or set predictionId explicitly');",
            "requireGuid('agriculturalProfileId', 'create an active fixture profile via POST /api/agricultural-profiles or set agriculturalProfileId explicitly');"
        ))
    }
    if ($method -eq 'DELETE' -and $route -eq '/api/predictions/{id:guid}/agricultural-profile/{profileId:guid}') {
        return @($helper + @(
            "requireGuid('predictionId', 'create a fixture prediction via POST /api/predictions or set predictionId explicitly');",
            "requireGuid('agriculturalProfileId', 'create an active fixture profile via POST /api/agricultural-profiles or set agriculturalProfileId explicitly');"
        ))
    }
    if ($method -eq 'DELETE' -and $route -eq '/api/predictions/{id:guid}') {
        return @($helper + @("requireGuid('predictionId', 'create a fixture prediction via POST /api/predictions or set predictionId explicitly');"))
    }
    if ($method -in @('PUT', 'DELETE') -and $route -in @('/api/admin/medicines/{id:guid}', '/api/admin/medicines/{id:guid}/publication')) {
        return @($helper + @("requireGuid('medicineId', 'create a fixture medicine via POST /api/admin/medicines or set medicineId explicitly');"))
    }
    if ($method -in @('PUT', 'DELETE') -and $route -eq '/api/admin/medicines/{id:guid}/uses/{plantDiseaseId:guid}') {
        return @($helper + @(
            "requireGuid('medicineId', 'create a fixture medicine via POST /api/admin/medicines or set medicineId explicitly');",
            "requireGuid('plantDiseaseId', 'create a fixture plant-disease link via POST /api/admin/plant-diseases or set plantDiseaseId explicitly');"
        ))
    }
    if ($method -eq 'POST' -and $route -eq '/api/admin/knowledge-documents') {
        return @($helper + @("requireGuid('plantDiseaseId', 'create a fixture plant-disease link via POST /api/admin/plant-diseases or set plantDiseaseId explicitly');"))
    }
    if ($method -eq 'PUT' -and $route -eq '/api/admin/knowledge-documents/{id:guid}') {
        return @($helper + @(
            "requireGuid('knowledgeDocumentId', 'create a fixture document via POST /api/admin/knowledge-documents or set knowledgeDocumentId explicitly');",
            "requireGuid('plantDiseaseId', 'create a fixture plant-disease link via POST /api/admin/plant-diseases or set plantDiseaseId explicitly');"
        ))
    }
    if (($method -eq 'PUT' -and $route -eq '/api/admin/knowledge-documents/{id:guid}/publication') -or
        ($method -eq 'DELETE' -and $route -eq '/api/admin/knowledge-documents/{id:guid}')) {
        return @($helper + @("requireGuid('knowledgeDocumentId', 'create a fixture document via POST /api/admin/knowledge-documents or set knowledgeDocumentId explicitly');"))
    }
    if ($method -in @('PUT', 'DELETE') -and $route -in @('/api/users/notifications/{id:guid}/read', '/api/users/notifications/{id:guid}')) {
        return @($helper + @("requireGuid('notificationId', 'fetch your notifications via GET /api/users/notifications or set notificationId explicitly');"))
    }

    return $null
}

function Get-TestScript([string]$method, [string]$route, [string]$variant = '') {
    $lines = [System.Collections.Generic.List[string]]::new()
    $lines.Add("function saveVar(key, value) {")
    $lines.Add("  if (value === undefined || value === null || value === '') return;")
    $lines.Add("  if (pm.environment && pm.environment.name) { pm.environment.set(key, String(value)); }")
    $lines.Add("  else { pm.collectionVariables.set(key, String(value)); }")
    $lines.Add("}")
    $lines.Add("function clearVar(key) {")
    $lines.Add("  if (pm.environment && pm.environment.name) { pm.environment.set(key, ''); }")
    $lines.Add("  else { pm.collectionVariables.set(key, ''); }")
    $lines.Add("}")
    $lines.Add("function safeJson() { try { return pm.response.json(); } catch (e) { return null; } }")

    if ($route -eq '/api/health') {
        $lines.Add("pm.test('Health returns 200 OK', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("pm.test('Database is Healthy', function () {")
        $lines.Add("  pm.expect(json).to.have.property('status');")
        $lines.Add("  pm.expect(json.status).to.eql('Healthy');")
        $lines.Add("  pm.expect(json.checks && json.checks.database).to.eql('Healthy');")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/health/deps') {
        $lines.Add("pm.test('Deps health returns 200 OK', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("pm.test('AI service is Healthy', function () {")
        $lines.Add("  pm.expect(json).to.have.property('status');")
        $lines.Add("  pm.expect(json.status).to.eql('Healthy');")
        $lines.Add("  pm.expect(json.checks && json.checks.aiService).to.eql('Healthy');")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/auth/register') {
        $lines.Add("pm.test('Register returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json) {")
        $lines.Add("  saveVar('auth_token', json.token);")
        $lines.Add("  if (json.user && json.user.id) {")
        $lines.Add("    saveVar('userId', json.user.id);")
        $lines.Add("    saveVar('targetUserId', json.user.id);")
        $lines.Add("  }")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/auth/login' -and $variant -eq 'admin') {
        $lines.Add("pm.test('Admin login returns 200 or 202 (2FA)', function () { pm.expect(pm.response.code).to.be.oneOf([200, 202]); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json) {")
        $lines.Add("  pm.test('Logged-in account has Admin role', function () { pm.expect(json.user && json.user.role).to.eql('Admin'); });")
        $lines.Add("  if (json.user && json.user.role === 'Admin') {")
        $lines.Add("    saveVar('admin_auth_token', json.token);")
        $lines.Add("    if (json.user.id) saveVar('adminUserId', json.user.id);")
        $lines.Add("  }")
        $lines.Add("} else if (pm.response.code === 202 && json && json.challengeId) {")
        $lines.Add("  saveVar('twoFactorChallengeId', json.challengeId);")
        $lines.Add("}")
    }
    elseif ($route -in @('/api/auth/login', '/api/auth/google', '/api/auth/two-factor/login')) {
        # Strictly branch by role so Admin login/2FA never overwrites User token/ID and vice versa.
        $lines.Add("pm.test('Login returns 200 or 202 (2FA)', function () { pm.expect(pm.response.code).to.be.oneOf([200, 202]); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json) {")
        $lines.Add("  const role = json.user && json.user.role;")
        $lines.Add("  if (role === 'Admin') {")
        $lines.Add("    saveVar('admin_auth_token', json.token);")
        $lines.Add("    if (json.user && json.user.id) saveVar('adminUserId', json.user.id);")
        $lines.Add("  } else {")
        $lines.Add("    saveVar('auth_token', json.token);")
        $lines.Add("    if (json.user && json.user.id) saveVar('userId', json.user.id);")
        $lines.Add("  }")
        $lines.Add("} else if (pm.response.code === 202 && json && json.challengeId) {")
        $lines.Add("  saveVar('twoFactorChallengeId', json.challengeId);")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/auth/logout') {
        $lines.Add("pm.test('Logout returns 204', function () { pm.expect(pm.response.code).to.eql(204); });")
        $lines.Add("if (pm.response.code === 204) { clearVar('auth_token'); }")
    }
    elseif ($route -in @('/api/auth/two-factor/setup', '/api/auth/two-factor/setup/resend', '/api/auth/two-factor/login/resend')) {
        $lines.Add("pm.test('Two-factor challenge returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json && json.challengeId) saveVar('twoFactorChallengeId', json.challengeId);")
    }
    elseif ($route -in @('/api/users/change-password/code', '/api/users/change-password/code/resend')) {
        $lines.Add("pm.test('Password change code returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json && json.challengeId) saveVar('passwordChangeChallengeId', json.challengeId);")
    }
    elseif ($route -eq '/api/users/avatar' -and $method -eq 'POST') {
        $lines.Add("pm.test('Upload avatar returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json && json.avatarUrl) {")
        $lines.Add("  saveVar('avatarKey', json.avatarUrl.replace(/^\/api\/users\/avatar\//, ''));")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/users/notifications' -and $method -eq 'GET') {
        $lines.Add("pm.test('Notifications list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json && Array.isArray(json.items) && json.items.length > 0) {")
        $lines.Add("  saveVar('notificationId', json.items[0].id);")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/plants' -and $method -eq 'GET') {
        # Read-only check: do not overwrite fixture plantId/catalogItemId with pre-existing catalog records.
        $lines.Add("pm.test('Plants list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200) { pm.test('Plants response is an array', function () { pm.expect(Array.isArray(json)).to.eql(true); }); }")
    }
    elseif ($route -eq '/api/plants' -and $method -eq 'POST') {
        $lines.Add("pm.test('Create plant returns 201', function () { pm.expect(pm.response.code).to.eql(201); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 201 && json && json.id) {")
        $lines.Add("  saveVar('plantId', json.id);")
        $lines.Add("  saveVar('catalogKind', 'plants');")
        $lines.Add("  saveVar('catalogItemId', json.id);")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/diseases' -and $method -eq 'GET') {
        # Read-only check: do not overwrite fixture diseaseId with pre-existing catalog records.
        $lines.Add("pm.test('Diseases list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200) { pm.test('Diseases response is an array', function () { pm.expect(Array.isArray(json)).to.eql(true); }); }")
    }
    elseif ($route -eq '/api/diseases' -and $method -eq 'POST') {
        $lines.Add("pm.test('Create disease returns 201', function () { pm.expect(pm.response.code).to.eql(201); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 201 && json && json.id) { saveVar('diseaseId', json.id); }")
    }
    elseif ($route -in @('/api/plant-diseases', '/api/admin/plant-diseases') -and $method -eq 'GET') {
        # Read-only check: preserve fixture plantDiseaseId created by POST /api/admin/plant-diseases.
        $lines.Add("pm.test('Plant-diseases list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json) { pm.test('Has items array', function () { pm.expect(Array.isArray(json.items)).to.eql(true); }); }")
    }
    elseif ($route -eq '/api/admin/plant-diseases' -and $method -eq 'POST') {
        $lines.Add("pm.test('Link plant-disease returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json && json.id) { saveVar('plantDiseaseId', json.id); }")
    }
    elseif ($route -eq '/api/agricultural-profiles' -and $method -eq 'GET') {
        # Read-only check: preserve fixture agriculturalProfileId created by POST /api/agricultural-profiles.
        $lines.Add("pm.test('Agricultural profiles list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200) { pm.test('Profiles response is an array', function () { pm.expect(Array.isArray(json)).to.eql(true); }); }")
    }
    elseif ($route -eq '/api/agricultural-profiles' -and $method -eq 'POST') {
        $lines.Add("pm.test('Create agricultural profile returns 201', function () { pm.expect(pm.response.code).to.eql(201); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 201 && json && json.id) { saveVar('agriculturalProfileId', json.id); }")
    }
    elseif ($route -eq '/api/predictions' -and $method -eq 'POST' -and $variant -eq 'guest') {
        $lines.Add("pm.test('Guest prediction returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json && json.guestToken) { saveVar('guestToken', json.guestToken); }")
    }
    elseif (($route -eq '/api/predictions' -and $method -eq 'POST') -or $route -eq '/api/predictions/guest/save') {
        $lines.Add("pm.test('Saved prediction returns 201', function () { pm.expect(pm.response.code).to.eql(201); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 201 && json) {")
        $lines.Add("  saveVar('predictionId', json.id);")
        $lines.Add("  if (Array.isArray(json.images) && json.images.length > 0) {")
        $lines.Add("    saveVar('predictionImageId', json.images[0].id);")
        $lines.Add("    saveVar('adminImageId', json.images[0].id);")
        $lines.Add("  }")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/predictions' -and $method -eq 'GET') {
        # Read-only check: preserve fixture predictionId/predictionImageId from POST /api/predictions.
        $lines.Add("pm.test('Prediction history returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json) { pm.test('Has items array', function () { pm.expect(Array.isArray(json.items)).to.eql(true); }); }")
    }
    elseif ($route -eq '/api/admin/users' -and $method -eq 'GET') {
        # Never auto-pick an arbitrary account from the database into targetUserId.
        $lines.Add("pm.test('Admin users list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json) { pm.test('Has items array', function () { pm.expect(Array.isArray(json.items)).to.eql(true); }); }")
    }
    elseif ($route -eq '/api/admin/images' -and $method -eq 'GET') {
        # Never auto-pick an arbitrary existing image from the database into adminImageId.
        $lines.Add("pm.test('Admin images list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json) { pm.test('Has items array', function () { pm.expect(Array.isArray(json.items)).to.eql(true); }); }")
    }
    elseif ($route -in @('/api/medicines', '/api/admin/medicines') -and $method -eq 'GET') {
        # Read-only check: preserve fixture medicineId created by POST /api/admin/medicines.
        $lines.Add("pm.test('Medicines list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json) { pm.test('Has items array', function () { pm.expect(Array.isArray(json.items)).to.eql(true); }); }")
    }
    elseif ($route -eq '/api/admin/medicines' -and $method -eq 'POST') {
        $lines.Add("pm.test('Create medicine returns 201', function () { pm.expect(pm.response.code).to.eql(201); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 201 && json && json.id) { saveVar('medicineId', json.id); }")
    }
    elseif ($route -in @('/api/knowledge-documents', '/api/admin/knowledge-documents') -and $method -eq 'GET') {
        # Read-only check: preserve fixture knowledgeDocumentId created by POST /api/admin/knowledge-documents.
        $lines.Add("pm.test('Knowledge documents list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json) { pm.test('Has items array', function () { pm.expect(Array.isArray(json.items)).to.eql(true); }); }")
    }
    elseif ($route -eq '/api/admin/knowledge-documents' -and $method -eq 'POST') {
        $lines.Add("pm.test('Create knowledge document returns 201', function () { pm.expect(pm.response.code).to.eql(201); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 201 && json && json.id) { saveVar('knowledgeDocumentId', json.id); }")
    }
    elseif ($route -eq '/api/auth/forgot-password') {
        $lines.Add("pm.test('Forgot password returns 202 Accepted', function () { pm.expect(pm.response.code).to.eql(202); });")
    }
    elseif ($method -eq 'DELETE' -or $route -in @(
        '/api/auth/reset-password',
        '/api/auth/reset-password/verify',
        '/api/auth/two-factor/setup/verify',
        '/api/users/change-password',
        '/api/users/notifications/{id:guid}/read',
        '/api/users/notifications/read',
        '/api/predictions/{id:guid}/agricultural-profile',
        '/api/admin/users/{id:guid}/warnings',
        '/api/admin/users/{id:guid}/logout-all',
        '/api/admin/images/{id:guid}/warnings'
    )) {
        $lines.Add("pm.test('Request returns 204 No Content', function () { pm.expect(pm.response.code).to.eql(204); });")
    }
    else {
        $lines.Add("pm.test('Request returns 200 OK', function () { pm.expect(pm.response.code).to.eql(200); });")
    }

    return @($lines)
}

function New-RequestItem([string]$method, [string]$route, [string[]]$cases, [string]$customName = '', [string]$variant = '') {
    $converted = Convert-Route $route
    $queryParams = Get-QueryParams $method $route
    $rawQuery = ''
    $enabledQuery = @($queryParams | Where-Object { -not $_.disabled })
    if ($enabledQuery.Count -gt 0) {
        $rawQuery = '?' + (($enabledQuery | ForEach-Object { "$($_.key)=$($_.value)" }) -join '&')
    }

    $headers = [System.Collections.Generic.List[object]]::new()
    if ($route -eq '/api/predictions/guest/image') {
        $headers.Add([ordered]@{ key = 'X-Guest-Prediction'; value = '{{guestToken}}'; type = 'text' })
    }

    $urlObj = [ordered]@{
        raw = "{{base_url}}$converted$rawQuery"
        host = @('{{base_url}}')
        path = @(($converted.TrimStart('/') -split '/'))
    }
    if ($queryParams.Count -gt 0) {
        $urlObj.query = @($queryParams)
    }

    $authMode = Get-AuthMode $method $route $variant
    $authObj = switch ($authMode) {
        'noauth' { [ordered]@{ type = 'noauth' } }
        'admin'  { [ordered]@{ type = 'bearer'; bearer = @([ordered]@{ key = 'token'; value = '{{admin_auth_token}}'; type = 'string' }) } }
        default  { [ordered]@{ type = 'bearer'; bearer = @([ordered]@{ key = 'token'; value = '{{auth_token}}'; type = 'string' }) } }
    }

    $request = [ordered]@{
        auth = $authObj
        method = $method
        header = @()
        url = $urlObj
    }

    $isMultipart = ($route -eq '/api/predictions' -and $method -eq 'POST') -or
                   ($route -eq '/api/users/avatar' -and $method -eq 'POST') -or
                   ($route -eq '/api/catalog/{kind}/{id:guid}/image' -and $method -eq 'PUT')

    if ($isMultipart) {
        $form = [System.Collections.Generic.List[object]]::new()
        $form.Add([ordered]@{ key = 'file'; type = 'file'; src = 'frontend/src/assets/diagnosis/ca_chua_chay_la_som.jpg' })
        if ($route -eq '/api/predictions' -and $variant -ne 'guest') {
            $form.Add([ordered]@{ key = 'agriculturalProfileId'; value = '{{agriculturalProfileId}}'; type = 'text'; disabled = $true; description = 'Optional: enable to attach an agricultural profile' })
        }
        $request.body = [ordered]@{ mode = 'formdata'; formdata = @($form) }
    }
    else {
        $body = Get-Body $method $route $variant
        if ($null -ne $body) {
            $headers.Add([ordered]@{ key = 'Content-Type'; value = 'application/json' })
            $request.body = [ordered]@{
                mode = 'raw'
                raw = ($body | ConvertTo-Json -Depth 5)
                options = [ordered]@{ raw = [ordered]@{ language = 'json' } }
            }
        }
    }

    $request.header = @($headers)

    $authNote = switch ($authMode) {
        'noauth' { 'Auth: None (Public / Guest)' }
        'admin'  { 'Auth: Bearer {{admin_auth_token}} (Admin role required)' }
        default  { 'Auth: Bearer {{auth_token}} (Authenticated user)' }
    }
    $caseText = if ($cases.Count -gt 0) { (($cases | ForEach-Object { "- $_" }) -join "`n") } else { '- Helper request' }
    $request.description = "$authNote`n`nMapped API test cases (api_manifest.json):`n$caseText"

    $name = if ($customName) { $customName } else { "$method $converted" }
    $events = [System.Collections.Generic.List[object]]::new()

    $preScript = Get-PreRequestScript $method $route
    if ($null -ne $preScript) {
        $events.Add([ordered]@{
            listen = 'prerequest'
            script = [ordered]@{
                type = 'text/javascript'
                exec = $preScript
            }
        })
    }

    $testScript = Get-TestScript $method $route $variant
    $events.Add([ordered]@{
        listen = 'test'
        script = [ordered]@{
            type = 'text/javascript'
            exec = $testScript
        }
    })

    return [ordered]@{
        name = $name
        event = @($events)
        request = $request
    }
}

# Build lookup from api_manifest.json
$manifestLookup = @{}
foreach ($entry in $manifest) {
    $key = "$($entry.method) $($entry.route)"
    $manifestLookup[$key] = @($entry.cases)
}

# Dependency-ordered workflow covering all 92 manifest endpoints + 2 helper variants:
# - Sessions remain active until Cleanup & Teardown (logout happens after all authenticated user requests).
# - Fixtures (plant, disease, profile, prediction, image, medicine, document) remain active until dependent
#   requests finish, and are cleaned up in reverse dependency order in "09 - Cleanup & Teardown".
$orderedSpecs = @(
    # 00 - Health
    @{ folder='00 - Health'; method='GET';  route='/api/health' },
    @{ folder='00 - Health'; method='GET';  route='/api/health/deps' },

    # 01 - Auth & Recovery (session stays active; logout is in 09 - Cleanup & Teardown)
    @{ folder='01 - Auth & Recovery'; method='POST'; route='/api/auth/register' },
    @{ folder='01 - Auth & Recovery'; method='POST'; route='/api/auth/login'; name='POST /api/auth/login (User)' },
    @{ folder='01 - Auth & Recovery'; method='POST'; route='/api/auth/login'; name='POST /api/auth/login (Admin)'; variant='admin'; helper=$true },
    @{ folder='01 - Auth & Recovery'; method='POST'; route='/api/auth/google' },
    @{ folder='01 - Auth & Recovery'; method='GET';  route='/api/auth/me' },
    @{ folder='01 - Auth & Recovery'; method='GET';  route='/api/auth/two-factor' },
    @{ folder='01 - Auth & Recovery'; method='POST'; route='/api/auth/two-factor/setup' },
    @{ folder='01 - Auth & Recovery'; method='POST'; route='/api/auth/two-factor/setup/resend' },
    @{ folder='01 - Auth & Recovery'; method='POST'; route='/api/auth/two-factor/setup/verify' },
    @{ folder='01 - Auth & Recovery'; method='POST'; route='/api/auth/two-factor/login/resend' },
    @{ folder='01 - Auth & Recovery'; method='POST'; route='/api/auth/two-factor/login' },
    @{ folder='01 - Auth & Recovery'; method='POST'; route='/api/auth/forgot-password' },
    @{ folder='01 - Auth & Recovery'; method='POST'; route='/api/auth/reset-password/verify' },
    @{ folder='01 - Auth & Recovery'; method='POST'; route='/api/auth/reset-password' },

    # 02 - Users (Profile, Password & Avatar)
    @{ folder='02 - Users (Profile, Password & Avatar)'; method='GET';  route='/api/users/profile' },
    @{ folder='02 - Users (Profile, Password & Avatar)'; method='PUT';  route='/api/users/profile' },
    @{ folder='02 - Users (Profile, Password & Avatar)'; method='POST'; route='/api/users/change-password/code' },
    @{ folder='02 - Users (Profile, Password & Avatar)'; method='POST'; route='/api/users/change-password/code/resend' },
    @{ folder='02 - Users (Profile, Password & Avatar)'; method='POST'; route='/api/users/change-password' },
    @{ folder='02 - Users (Profile, Password & Avatar)'; method='POST'; route='/api/users/avatar' },
    @{ folder='02 - Users (Profile, Password & Avatar)'; method='GET';  route='/api/users/avatar/{*key}' },

    # 03 - Catalog Setup & Read (plant & disease stay active for linking in folder 04)
    @{ folder='03 - Catalog Setup & Read'; method='POST'; route='/api/plants' },
    @{ folder='03 - Catalog Setup & Read'; method='GET';  route='/api/plants' },
    @{ folder='03 - Catalog Setup & Read'; method='GET';  route='/api/plants/{id:guid}' },
    @{ folder='03 - Catalog Setup & Read'; method='PUT';  route='/api/plants/{id:guid}' },
    @{ folder='03 - Catalog Setup & Read'; method='POST'; route='/api/diseases' },
    @{ folder='03 - Catalog Setup & Read'; method='GET';  route='/api/diseases' },
    @{ folder='03 - Catalog Setup & Read'; method='GET';  route='/api/diseases/{id:guid}' },
    @{ folder='03 - Catalog Setup & Read'; method='PUT';  route='/api/diseases/{id:guid}' },
    @{ folder='03 - Catalog Setup & Read'; method='PUT';  route='/api/admin/diseases/{id:guid}/approval' },
    @{ folder='03 - Catalog Setup & Read'; method='PUT';  route='/api/catalog/{kind}/{id:guid}/image' },
    @{ folder='03 - Catalog Setup & Read'; method='GET';  route='/api/catalog/{kind}/{id:guid}/image' },

    # 04 - Admin Catalog Links, Medicines & Knowledge (fixtures active & published for folder 05)
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='POST'; route='/api/admin/plant-diseases' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/admin/plant-diseases' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/plant-diseases' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='PUT';  route='/api/admin/plant-diseases/{id:guid}/availability' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='POST'; route='/api/admin/medicines' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/admin/medicines' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/admin/medicines/{id:guid}' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='PUT';  route='/api/admin/medicines/{id:guid}' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='PUT';  route='/api/admin/medicines/{id:guid}/publication' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='PUT';  route='/api/admin/medicines/{id:guid}/uses/{plantDiseaseId:guid}' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='POST'; route='/api/admin/knowledge-documents' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/admin/knowledge-documents' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/admin/knowledge-documents/{id:guid}' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='PUT';  route='/api/admin/knowledge-documents/{id:guid}' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='PUT';  route='/api/admin/knowledge-documents/{id:guid}/publication' },

    # 05 - Knowledge & Medicines (Public)
    @{ folder='05 - Knowledge & Medicines (Public)'; method='GET'; route='/api/medicines' },
    @{ folder='05 - Knowledge & Medicines (Public)'; method='GET'; route='/api/medicines/{id:guid}' },
    @{ folder='05 - Knowledge & Medicines (Public)'; method='GET'; route='/api/knowledge-documents' },
    @{ folder='05 - Knowledge & Medicines (Public)'; method='GET'; route='/api/knowledge-documents/{id:guid}' },

    # 06 - Agricultural Profiles (profile stays active for Predictions attachment in folder 07)
    @{ folder='06 - Agricultural Profiles'; method='POST'; route='/api/agricultural-profiles' },
    @{ folder='06 - Agricultural Profiles'; method='GET';  route='/api/agricultural-profiles' },
    @{ folder='06 - Agricultural Profiles'; method='GET';  route='/api/agricultural-profiles/{id:guid}' },
    @{ folder='06 - Agricultural Profiles'; method='PUT';  route='/api/agricultural-profiles/{id:guid}' },

    # 07 - Predictions (profile is active; prediction & image stay active for Admin inspection in folder 08)
    @{ folder='07 - Predictions'; method='POST';   route='/api/predictions'; name='POST /api/predictions (Guest - No Auth)'; variant='guest'; helper=$true },
    @{ folder='07 - Predictions'; method='GET';    route='/api/predictions/guest/image' },
    @{ folder='07 - Predictions'; method='POST';   route='/api/predictions/guest/save' },
    @{ folder='07 - Predictions'; method='POST';   route='/api/predictions'; name='POST /api/predictions (Authenticated)'; variant='auth' },
    @{ folder='07 - Predictions'; method='GET';    route='/api/predictions' },
    @{ folder='07 - Predictions'; method='GET';    route='/api/predictions/{id:guid}' },
    @{ folder='07 - Predictions'; method='GET';    route='/api/predictions/{id:guid}/images/{imageid:guid}' },
    @{ folder='07 - Predictions'; method='PUT';    route='/api/predictions/{id:guid}/agricultural-profile' },
    @{ folder='07 - Predictions'; method='DELETE'; route='/api/predictions/{id:guid}/agricultural-profile/{profileId:guid}' },

    # 08 - Admin Workspace & User Notifications (non-destructive admin reads/warnings + user notifications while session is active)
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/admin/users' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/admin/users/{id:guid}' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/admin/images' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/admin/images/{id:guid}/content' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='POST';   route='/api/admin/users/{id:guid}/warnings' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='POST';   route='/api/admin/images/{id:guid}/warnings' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/admin/sessions' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/admin/users/audit-logs' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/admin/audit-logs' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/users/notifications' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='PUT';    route='/api/users/notifications/{id:guid}/read' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='PUT';    route='/api/users/notifications/read' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='DELETE'; route='/api/users/notifications/{id:guid}' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='DELETE'; route='/api/users/notifications' },

    # 09 - Cleanup & Teardown (all fixture deletes, session logout, and admin user mutations at the end in reverse dependency order)
    @{ folder='09 - Cleanup & Teardown'; method='DELETE'; route='/api/admin/images/{id:guid}' },
    @{ folder='09 - Cleanup & Teardown'; method='DELETE'; route='/api/predictions/{id:guid}' },
    @{ folder='09 - Cleanup & Teardown'; method='DELETE'; route='/api/agricultural-profiles/{id:guid}' },
    @{ folder='09 - Cleanup & Teardown'; method='POST';   route='/api/auth/logout' },
    @{ folder='09 - Cleanup & Teardown'; method='POST';   route='/api/admin/users/{id:guid}/logout-all' },
    @{ folder='09 - Cleanup & Teardown'; method='PUT';    route='/api/admin/users/{id:guid}/role' },
    @{ folder='09 - Cleanup & Teardown'; method='PUT';    route='/api/admin/users/{id:guid}/status' },
    @{ folder='09 - Cleanup & Teardown'; method='DELETE'; route='/api/admin/medicines/{id:guid}/uses/{plantDiseaseId:guid}' },
    @{ folder='09 - Cleanup & Teardown'; method='DELETE'; route='/api/admin/medicines/{id:guid}' },
    @{ folder='09 - Cleanup & Teardown'; method='DELETE'; route='/api/admin/knowledge-documents/{id:guid}' },
    @{ folder='09 - Cleanup & Teardown'; method='DELETE'; route='/api/catalog/{kind}/{id:guid}/image' },
    @{ folder='09 - Cleanup & Teardown'; method='DELETE'; route='/api/diseases/{id:guid}' },
    @{ folder='09 - Cleanup & Teardown'; method='DELETE'; route='/api/plants/{id:guid}' },
    @{ folder='09 - Cleanup & Teardown'; method='DELETE'; route='/api/admin/catalog/{kind}/{id:guid}' }
)

# Verify 100% coverage of api_manifest.json
$coveredKeys = [System.Collections.Generic.HashSet[string]]::new()
$folders = [ordered]@{}

foreach ($spec in $orderedSpecs) {
    $key = "$($spec.method) $($spec.route)"
    if (-not $manifestLookup.ContainsKey($key)) {
        throw "Spec '$key' does not exist in api_manifest.json"
    }
    [void]$coveredKeys.Add($key)
    $folder = [string]$spec.folder
    if (-not $folders.Contains($folder)) {
        $folders[$folder] = [System.Collections.Generic.List[object]]::new()
    }
    $item = New-RequestItem -method $spec.method -route $spec.route -cases $manifestLookup[$key] -customName ([string]$spec.name) -variant ([string]$spec.variant)
    $folders[$folder].Add($item)
}

$missingFromSpecs = @($manifestLookup.Keys | Where-Object { -not $coveredKeys.Contains($_) })
if ($missingFromSpecs.Count -gt 0) {
    throw "Missing manifest endpoints in orderedSpecs:`n$($missingFromSpecs -join "`n")"
}

$items = foreach ($folder in $folders.Keys) {
    [ordered]@{
        name = $folder
        item = @($folders[$folder])
    }
}

$collection = [ordered]@{
    info = [ordered]@{
        _postman_id = 'agrivision-api-tests-all'
        name = 'AgriVision - All APIs (Local & API Tests)'
        description = 'Generated from backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json and backend controllers/DTOs. Select the "AgriVision Local" environment and set login_password, new_password, and admin_password locally (for local/isolated databases only) before running auth flows. User endpoints use {{auth_token}} and Admin endpoints use {{admin_auth_token}} (strictly separated by role). Destructive/admin mutations require explicit fixture IDs and run in "09 - Cleanup & Teardown".'
        schema = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
    }
    variable = $collectionVariables
    item = @($items)
}

$json = $collection | ConvertTo-Json -Depth 30
[System.IO.File]::WriteAllText($outputPath, $json, [System.Text.UTF8Encoding]::new($false))
Write-Output "Generated $outputPath with $($orderedSpecs.Count) requests covering all $($manifest.Count) manifest routes."
