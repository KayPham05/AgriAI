param(
    [string]$OutputPath = ''
)

$ErrorActionPreference = 'Stop'

$manifestPath = [System.IO.Path]::Combine((Split-Path -Parent $PSScriptRoot), 'backend', 'tests', 'AgriVision.ApiTests', 'Contracts', 'api_manifest.json')
$outputPath = if ($OutputPath) { $OutputPath } else { Join-Path $PSScriptRoot 'AgriVision-API.postman_collection.json' }
$manifest = Get-Content $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json

function U([string]$s) {
    return [System.Text.RegularExpressions.Regex]::Unescape($s)
}

function Format-JsonString([string]$value) {
    $escaped = $value.Replace('\', '\\').Replace('"', '\"').Replace("`r", '\r').Replace("`n", '\n').Replace("`t", '\t')
    return "`"$escaped`""
}

function Format-BodyJson($obj) {
    $lines = [System.Collections.Generic.List[string]]::new()
    $lines.Add('{')
    $keys = @($obj.Keys)
    for ($i = 0; $i -lt $keys.Count; $i++) {
        $k = [string]$keys[$i]
        $v = $obj[$k]
        $comma = if ($i -lt ($keys.Count - 1)) { ',' } else { '' }
        if ($v -is [bool]) {
            $rendered = if ($v) { 'true' } else { 'false' }
        }
        elseif ($v -is [System.Array] -or ($v -is [System.Collections.IList])) {
            $items = @($v | ForEach-Object { Format-JsonString ([string]$_) })
            $rendered = '[' + ($items -join ', ') + ']'
        }
        else {
            $rendered = Format-JsonString ([string]$v)
        }
        $lines.Add("  $(Format-JsonString $k): $rendered$comma")
    }
    $lines.Add('}')
    return ($lines -join "`n")
}

$collectionVariables = @(
    @{ key = 'base_url'; value = 'http://localhost:5080' },
    @{ key = 'enable_r2_tests'; value = 'false' },
    @{ key = 'login_email'; value = 'postman_user@example.com' },
    @{ key = 'login_password'; value = '' },
    @{ key = 'new_password'; value = '' },
    @{ key = 'initial_password_test_token'; value = '' },
    @{ key = 'reset_password'; value = '' },
    @{ key = 'standaloneCurrentPassword'; value = '' },
    @{ key = 'standaloneRunId'; value = '' },
    @{ key = 'recoveryOwnerCleaned'; value = '' },
    @{ key = 'recoveryOwnerToken'; value = '' },
    @{ key = 'recoveryOwnerId'; value = '' },
    @{ key = 'admin_email'; value = 'admin@agrivision.ai' },
    @{ key = 'admin_password'; value = '' },
    @{ key = 'auth_token'; value = '' },
    @{ key = 'admin_auth_token'; value = '' },
    @{ key = 'fixtureRunId'; value = '' },
    @{ key = 'userSessionRunId'; value = '' },
    @{ key = 'adminSessionRunId'; value = '' },
    @{ key = 'adminLoginLastStatus'; value = '' },
    @{ key = 'userLoginLastStatus'; value = '' },
    @{ key = 'teardownCompletedRunId'; value = '' },
    @{ key = 'cleanupSteps'; value = '' },
    @{ key = 'lastAbortedRunId'; value = '' },
    @{ key = 'userId'; value = '' },
    @{ key = 'adminUserId'; value = '' },
    @{ key = 'targetUserId'; value = '' },
    @{ key = 'targetUserRunId'; value = '' },
    @{ key = 'targetUserDeactivatedRunId'; value = '' },
    @{ key = 'userUpdatedFullName'; value = '' },
    @{ key = 'warningMessageMarker'; value = '' },
    @{ key = 'warningSentRunId'; value = '' },
    @{ key = 'plantId'; value = '' },
    @{ key = 'plantFixtureName'; value = '' },
    @{ key = 'plantUpdatedName'; value = '' },
    @{ key = 'diseaseId'; value = '' },
    @{ key = 'diseaseFixtureName'; value = '' },
    @{ key = 'diseaseUpdatedName'; value = '' },
    @{ key = 'plantDiseaseId'; value = '' },
    @{ key = 'agriculturalProfileId'; value = '' },
    @{ key = 'agriculturalProfileRunId'; value = '' },
    @{ key = 'ownerResourceCreationUncertainRunId'; value = '' },
    @{ key = 'profileCleanupDoneRunId'; value = '' },
    @{ key = 'profileFixtureName'; value = '' },
    @{ key = 'profileUpdatedName'; value = '' },
    @{ key = 'predictionId'; value = '' },
    @{ key = 'predictionImageId'; value = '' },
    @{ key = 'adminImageId'; value = '' },
    @{ key = 'predictionRunId'; value = '' },
    @{ key = 'predictionCleanupDoneRunId'; value = '' },
    @{ key = 'guestSavedPredictionId'; value = '' },
    @{ key = 'guestSavedPredictionImageId'; value = '' },
    @{ key = 'guestSavedAdminImageId'; value = '' },
    @{ key = 'guestSavedPredictionRunId'; value = '' },
    @{ key = 'guestSavedPredictionCleanupDoneRunId'; value = '' },
    @{ key = 'notificationId'; value = '' },
    @{ key = 'notificationRunId'; value = '' },
    @{ key = 'medicineId'; value = '' },
    @{ key = 'medicineFixtureName'; value = '' },
    @{ key = 'medicineUpdatedName'; value = '' },
    @{ key = 'knowledgeDocumentId'; value = '' },
    @{ key = 'knowledgeDocTitle'; value = '' },
    @{ key = 'knowledgeDocUpdatedTitle'; value = '' },
    @{ key = 'catalogKind'; value = 'plants' },
    @{ key = 'catalogItemId'; value = '' },
    @{ key = 'userTwoFactorSetupChallengeId'; value = '' },
    @{ key = 'userTwoFactorLoginChallengeId'; value = '' },
    @{ key = 'adminTwoFactorLoginChallengeId'; value = '' },
    @{ key = 'passwordChangeChallengeId'; value = '' },
    @{ key = 'accountDeletionRequestId'; value = '' },
    @{ key = 'accountDeletionChallengeId'; value = '' },
    @{ key = 'accountDeletionStatusToken'; value = '' },
    @{ key = 'standaloneResumeTarget'; value = '' },
    @{ key = 'verificationCode'; value = '' },
    @{ key = 'guestToken'; value = '' },
    @{ key = 'avatarKey'; value = '' }
)

function Convert-Route([string]$route, [string]$variant = '') {
    # Explicit semantic ID mapping per route - never emit generic {{id}}.
    $r = $route
    if ($variant -in @('guest-saved-cleanup', 'verify-deleted-guest-saved') -and $route -eq '/api/predictions/{id:guid}') {
        return '/api/predictions/{{guestSavedPredictionId}}'
    }
    if ($variant -eq 'guest-saved-cleanup' -and $route -eq '/api/admin/images/{id:guid}') {
        return '/api/admin/images/{{guestSavedAdminImageId}}'
    }
    if ($variant -eq 'permanent-delete-medicine' -and $route -eq '/api/admin/catalog/{kind}/{id:guid}') {
        return '/api/admin/catalog/medicines/{{medicineId}}'
    }
    if ($variant -eq 'permanent-delete-disease' -and $route -eq '/api/admin/catalog/{kind}/{id:guid}') {
        return '/api/admin/catalog/diseases/{{diseaseId}}'
    }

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
        '^/api/users/account-deletion/\{requestId:guid\}$' {
            $r = '/api/users/account-deletion/{{accountDeletionRequestId}}'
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
    if ($route -eq '/api/users/set-initial-password') { return 'initial-password-test' }
    if ($variant -eq 'guest') { return 'noauth' }
    if ($variant -eq 'auth') { return 'user' }
    if ($variant -in @('verify-inactive-admin', 'verify-deleted-admin', 'verify-deactivated-admin', 'sweep-plants', 'sweep-diseases', 'sweep-medicines', 'sweep-knowledge-docs', 'sweep-images', 'sweep-users')) { return 'admin' }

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
        '/api/predictions/guest/image',
        '/api/users/account-deletion/{requestId:guid}'
    )) { return 'noauth' }

    if ($method -eq 'GET' -and (
        $route -match '^/api/(plants|diseases|plant-diseases|medicines|knowledge-documents)(/|$)' -or
        $route -eq '/api/catalog/{kind}/{id:guid}/image'
    )) { return 'noauth' }

    # Everything else requires authenticated user bearer token
    return 'user'
}

function Get-QueryParams([string]$method, [string]$route, [string]$variant = '') {
    $q = @()
    if ($method -eq 'GET' -and $variant -in @('sweep-plants', 'sweep-diseases')) {
        $q += @{ key = 'includeInactive'; value = 'true'; disabled = $false; description = 'Admin only: include inactive/soft-deleted items for orphan sweep' }
    }
    elseif ($method -eq 'GET' -and $variant -in @('sweep-medicines', 'sweep-knowledge-docs', 'sweep-images', 'sweep-users')) {
        $q += @{ key = 'pageNumber'; value = '1'; disabled = $false }
        $q += @{ key = 'pageSize'; value = '100'; disabled = $false }
    }
    elseif ($method -eq 'GET' -and $route -in @('/api/plants', '/api/diseases')) {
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
        $q += @{ key = 'plantId'; value = '{{plantId}}'; disabled = ($route -notmatch 'plant-diseases$') }
        $q += @{ key = 'diseaseId'; value = '{{diseaseId}}'; disabled = ($route -notmatch 'plant-diseases$') }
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
        '/api/users/account-deletion/code',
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
    if ($route -eq '/api/auth/login' -and $variant -in @('admin', 'admin-sweep')) {
        return [ordered]@{ email = '{{admin_email}}'; password = '{{admin_password}}' }
    }
    if ($route -eq '/api/auth/login' -and $variant -eq 'standalone-relogin') {
        return [ordered]@{ email = '{{login_email}}'; password = '{{standaloneCurrentPassword}}' }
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
        return [ordered]@{ code = '{{verificationCode}}'; password = '{{reset_password}}' }
    }
    if ($route -eq '/api/auth/two-factor/setup/verify') {
        return [ordered]@{ challengeId = '{{userTwoFactorSetupChallengeId}}'; code = '{{verificationCode}}' }
    }
    if ($route -eq '/api/auth/two-factor/setup/resend') {
        return [ordered]@{ challengeId = '{{userTwoFactorSetupChallengeId}}' }
    }
    if ($route -eq '/api/auth/two-factor/login' -and $variant -in @('admin', 'admin-sweep')) {
        return [ordered]@{ challengeId = '{{adminTwoFactorLoginChallengeId}}'; code = '{{verificationCode}}' }
    }
    if ($route -eq '/api/auth/two-factor/login/resend' -and $variant -eq 'admin') {
        return [ordered]@{ challengeId = '{{adminTwoFactorLoginChallengeId}}' }
    }
    if ($route -eq '/api/auth/two-factor/login') {
        return [ordered]@{ challengeId = '{{userTwoFactorLoginChallengeId}}'; code = '{{verificationCode}}' }
    }
    if ($route -eq '/api/auth/two-factor/login/resend') {
        return [ordered]@{ challengeId = '{{userTwoFactorLoginChallengeId}}' }
    }
    if ($route -eq '/api/users/profile') {
        return [ordered]@{ fullName = '{{userUpdatedFullName}}' }
    }
    if ($route -eq '/api/users/set-initial-password') {
        return [ordered]@{ newPassword = '{{new_password}}'; confirmPassword = '{{new_password}}' }
    }
    if ($route -eq '/api/users/change-password/code/resend') {
        return [ordered]@{ challengeId = '{{passwordChangeChallengeId}}' }
    }
    if ($route -eq '/api/users/account-deletion/code/resend') {
        return [ordered]@{
            requestId = '{{accountDeletionRequestId}}'
            challengeId = '{{accountDeletionChallengeId}}'
        }
    }
    if ($route -eq '/api/users/account-deletion') {
        return [ordered]@{
            requestId = '{{accountDeletionRequestId}}'
            challengeId = '{{accountDeletionChallengeId}}'
            code = '{{verificationCode}}'
            acknowledgedImpact = $true
        }
    }
    if ($route -eq '/api/users/change-password') {
        return [ordered]@{
            currentPassword = '{{standaloneCurrentPassword}}'
            newPassword = '{{new_password}}'
            confirmPassword = '{{new_password}}'
            verificationChallengeId = '{{passwordChangeChallengeId}}'
            verificationCode = '{{verificationCode}}'
        }
    }
    if ($route -eq '/api/plants' -and $method -eq 'POST') {
        return [ordered]@{
            name = '{{plantFixtureName}}'
            vietnameseName = (U 'C\u00e0 chua m\u1eabu Postman')
            scientificName = 'Solanum lycopersicum'
            description = 'Initial plant created for run {{fixtureRunId}}'
            category = (U 'C\u00e2y \u0103n tr\u00e1i')
        }
    }
    if ($route -eq '/api/plants/{id:guid}' -and $method -eq 'PUT') {
        return [ordered]@{
            name = '{{plantUpdatedName}}'
            vietnameseName = (U 'C\u00e0 chua m\u1eabu Postman (Updated)')
            scientificName = 'Solanum lycopersicum L.'
            description = 'Updated plant description for run {{fixtureRunId}}'
            isActive = $true
            category = (U 'Kh\u00e1c')
        }
    }
    if ($route -eq '/api/diseases' -and $method -eq 'POST') {
        return [ordered]@{
            name = '{{diseaseFixtureName}}'
            vietnameseName = (U 'B\u1ec7nh m\u1eabu Postman')
            description = 'Initial disease created for run {{fixtureRunId}}'
            symptoms = 'Initial leaf spots'
            treatment = 'Initial recommended treatment'
            prevention = 'Initial field sanitation'
            conditionType = 'Disease'
        }
    }
    if ($route -eq '/api/diseases/{id:guid}' -and $method -eq 'PUT') {
        return [ordered]@{
            name = '{{diseaseUpdatedName}}'
            vietnameseName = (U 'B\u1ec7nh m\u1eabu Postman (Updated)')
            description = 'Updated disease description for run {{fixtureRunId}}'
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
        return [ordered]@{ isActive = ($variant -eq 'restore-link') }
    }
    if ($route -eq '/api/agricultural-profiles' -and $method -eq 'POST') {
        return [ordered]@{ name = '{{profileFixtureName}}'; description = 'Initial profile for run {{fixtureRunId}}' }
    }
    if ($route -eq '/api/agricultural-profiles/{id:guid}' -and $method -eq 'PUT') {
        return [ordered]@{ name = '{{profileUpdatedName}}'; description = 'Updated profile for run {{fixtureRunId}}' }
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
    if ($route -eq '/api/admin/users/{id:guid}/role' -and $variant -eq 'revert-role') {
        return [ordered]@{ role = 'User' }
    }
    if ($route -eq '/api/admin/users/{id:guid}/role') {
        return [ordered]@{ role = 'Admin' }
    }
    if ($route -in @('/api/admin/users/{id:guid}/warnings', '/api/admin/images/{id:guid}/warnings')) {
        return [ordered]@{ message = '{{warningMessageMarker}}' }
    }
    if ($route -in @('/api/admin/medicines/{id:guid}/publication', '/api/admin/knowledge-documents/{id:guid}/publication')) {
        return [ordered]@{ isApproved = $true; isPublic = $true; isActive = $true }
    }
    if ($route -eq '/api/admin/medicines/{id:guid}/uses/{plantDiseaseId:guid}') {
        return [ordered]@{ labelDirections = 'Follow label dosage and safety interval' }
    }
    if ($route -eq '/api/admin/medicines' -and $method -eq 'POST') {
        return [ordered]@{
            productName = '{{medicineFixtureName}}'
            activeIngredient = 'Mancozeb 80%'
            targetUse = 'Initial tomato fungal leaf spot'
            sourceUrl = 'https://example.com/medicine-source'
            safetyWarning = 'Wear protective gear when spraying'
            labelReference = 'Label ref #001'
        }
    }
    if ($route -eq '/api/admin/medicines/{id:guid}' -and $method -eq 'PUT') {
        return [ordered]@{
            productName = '{{medicineUpdatedName}}'
            activeIngredient = 'Azoxystrobin 25%'
            targetUse = 'Updated tomato fungal target use'
            sourceUrl = 'https://example.com/medicine-source-updated'
            safetyWarning = 'Updated safety warning'
            labelReference = 'Label ref #002'
        }
    }
    if ($route -eq '/api/admin/knowledge-documents' -and $method -eq 'POST') {
        return [ordered]@{
            title = '{{knowledgeDocTitle}}'
            content = 'Initial tomato disease management guide for run {{fixtureRunId}}.'
            sourceUrl = 'https://example.com/knowledge-source'
            plantDiseaseIds = @('{{plantDiseaseId}}')
        }
    }
    if ($route -eq '/api/admin/knowledge-documents/{id:guid}' -and $method -eq 'PUT') {
        return [ordered]@{
            title = '{{knowledgeDocUpdatedTitle}}'
            content = 'Updated tomato disease management guide for run {{fixtureRunId}}.'
            sourceUrl = 'https://example.com/knowledge-source-updated'
            plantDiseaseIds = @('{{plantDiseaseId}}')
        }
    }

    throw "No body definition for $method $route"
}

function Get-PreRequestScript([string]$method, [string]$route, [string]$variant = '', [string]$authMode = 'noauth') {
    $setVarFn = @(
        "function setVar(key, value) {",
        "  if (pm.environment && pm.environment.name) { pm.environment.set(key, String(value)); }",
        "  else { pm.collectionVariables.set(key, String(value)); }",
        "}"
    )

    # 1. Per-run initialization:
    #    - Main flow starts at POST /api/auth/login (Admin) so Admin auth/2FA is verified BEFORE creating any fixture user in DB.
    #    - Supports Resume-from-2FA for BOTH Admin AND User:
    #      * Pending Admin 2FA challengeId + real 8-digit OTP: skips re-login and advances into POST /api/auth/two-factor/login (Admin).
    #      * Active Admin session from this run + pending User 2FA challengeId + real 8-digit OTP: skips re-login and jumps directly to POST /api/auth/two-factor/login (User).
    #    - Detects uncompleted previous runs (aborted or partial teardown) and records lastAbortedRunId before resetting fixture IDs.
    if ($method -eq 'POST' -and $route -eq '/api/auth/login' -and $variant -eq 'admin') {
        return @($setVarFn + @(
            "if (pm.variables.get('standaloneRunId')) { pm.execution.setNextRequest(null); pm.test('Core requires its own environment', function () { pm.expect.fail('Do not use a standalone mailbox environment for core or orphan recovery.'); }); pm.execution.skipRequest(); return; }",
            'const guidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;',
            'const otpRe = /^[0-9]{8}$/;',
            "const pendingAdminCh = String(pm.variables.get('adminTwoFactorLoginChallengeId') || '').trim();",
            "const pendingUserCh = String(pm.variables.get('userTwoFactorLoginChallengeId') || '').trim();",
            "const pendingOtp = String(pm.variables.get('verificationCode') || '').trim();",
            "const prevRunId = String(pm.variables.get('fixtureRunId') || '').trim();",
            "const existingAdminSess = String(pm.variables.get('adminSessionRunId') || '').trim();",
            "const existingAdminTok = String(pm.variables.get('admin_auth_token') || '').trim();",
            "const existingUserSess = String(pm.variables.get('userSessionRunId') || '').trim();",
            "if (guidRe.test(pendingAdminCh) && !existingAdminSess) {",
            "  setVar('adminLoginLastStatus', '202');",
            "  if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
            "  return;",
            "}",
            "if (guidRe.test(pendingUserCh) && otpRe.test(pendingOtp) && pendingOtp !== '00000000' && prevRunId && existingAdminSess === prevRunId && existingAdminTok && !existingUserSess) {",
            "  setVar('userLoginLastStatus', '202');",
            "  if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest('POST /api/auth/two-factor/login (User)'); }",
            "  if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
            "  return;",
            "}",
            "const completedRunId = String(pm.variables.get('teardownCompletedRunId') || '').trim();",
            "const recoveryRunId = String(pm.variables.get('lastAbortedRunId') || '').trim();",
            "if (prevRunId && completedRunId !== prevRunId && recoveryRunId && recoveryRunId !== prevRunId) {",
            "  if (pm.execution && typeof pm.execution.setNextRequest === 'function') pm.execution.setNextRequest(null);",
            "  pm.test('Previous recovery marker must be resolved before another run', function () { pm.expect.fail('Recover lastAbortedRunId first; current fixture state is retained for the next recovery.'); });",
            "  if (pm.execution && typeof pm.execution.skipRequest === 'function') pm.execution.skipRequest();",
            "  return;",
            "}",
            "const lingering = ['plantId', 'diseaseId', 'medicineId', 'knowledgeDocumentId', 'agriculturalProfileId', 'predictionId', 'guestSavedPredictionId', 'targetUserId']",
            "  .filter(k => String(pm.variables.get(k) || '').trim());",
            "if (prevRunId && completedRunId !== prevRunId) {",
            "  if (!recoveryRunId) setVar('lastAbortedRunId', prevRunId);",
            "  pm.execution.setNextRequest(null);",
            "  pm.test('Recover the unfinished run before resetting state', function () { pm.expect.fail('Run Folder 11 with this environment first. Owner credentials and IDs are retained.'); });",
            "  pm.execution.skipRequest(); return;",
            "}",
            "const runId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);",
            "setVar('fixtureRunId', runId);",
            "setVar('login_email', 'postman_' + runId + '@example.com');",
            "setVar('userUpdatedFullName', 'Postman Updated ' + runId);",
            "setVar('warningMessageMarker', 'Postman fixture warning [' + runId + ']');",
            "setVar('plantFixtureName', 'Ca_chua_postman_' + runId);",
            "setVar('plantUpdatedName', 'Ca_chua_postman_upd_' + runId);",
            "setVar('diseaseFixtureName', 'Benh_mau_postman_' + runId);",
            "setVar('diseaseUpdatedName', 'Benh_mau_postman_upd_' + runId);",
            "setVar('profileFixtureName', 'Vuon Ca Chua ' + runId);",
            "setVar('profileUpdatedName', 'Vuon Ca Chua Updated ' + runId);",
            "setVar('medicineFixtureName', 'Postman Medicine ' + runId);",
            "setVar('medicineUpdatedName', 'Postman Medicine Updated ' + runId);",
            "setVar('knowledgeDocTitle', 'Postman Tomato Guide ' + runId);",
            "setVar('knowledgeDocUpdatedTitle', 'Postman Tomato Guide Updated ' + runId);",
            "const resetKeys = [",
            "  'cleanupSteps', 'teardownCompletedRunId',",
            "  'auth_token', 'userId', 'userSessionRunId', 'userLoginLastStatus',",
            "  'admin_auth_token', 'adminUserId', 'adminSessionRunId', 'adminLoginLastStatus',",
            "  'targetUserId', 'targetUserRunId', 'targetUserDeactivatedRunId', 'warningSentRunId',",
            "  'plantId', 'diseaseId', 'plantDiseaseId', 'catalogItemId',",
            "  'agriculturalProfileId', 'agriculturalProfileRunId', 'ownerResourceCreationUncertainRunId', 'profileCleanupDoneRunId',",
            "  'predictionId', 'predictionImageId', 'adminImageId', 'predictionRunId', 'predictionCleanupDoneRunId',",
            "  'guestSavedPredictionId', 'guestSavedPredictionImageId', 'guestSavedAdminImageId', 'guestSavedPredictionRunId', 'guestSavedPredictionCleanupDoneRunId',",
            "  'recoveryOwnerCleaned',",
            "  'notificationId', 'notificationRunId', 'medicineId', 'knowledgeDocumentId',",
            "  'userTwoFactorSetupChallengeId', 'userTwoFactorLoginChallengeId', 'adminTwoFactorLoginChallengeId', 'passwordChangeChallengeId',",
            "  'standaloneResumeTarget', 'verificationCode', 'guestToken', 'avatarKey'",
            "];",
            "for (const k of resetKeys) { setVar(k, ''); }"
        ))
    }

    # 1b. Admin login for Folder 11 (Orphan Fixture Sweep): keeps lastAbortedRunId intact and supports Resume-from-2FA for Admin.
    if ($method -eq 'POST' -and $route -eq '/api/auth/login' -and $variant -eq 'admin-sweep') {
        return @($setVarFn + @(
            'const guidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;',
            'const otpRe = /^[0-9]{8}$/;',
            "const pendingAdminCh = String(pm.variables.get('adminTwoFactorLoginChallengeId') || '').trim();",
            "const pendingOtp = String(pm.variables.get('verificationCode') || '').trim();",
            "const existingAdminSess = String(pm.variables.get('adminSessionRunId') || '').trim();",
            "if (guidRe.test(pendingAdminCh) && otpRe.test(pendingOtp) && pendingOtp !== '00000000' && !existingAdminSess) {",
            "  setVar('adminLoginLastStatus', '202');",
            "  if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
            "  return;",
            "}",
            "let runId = String(pm.variables.get('fixtureRunId') || '').trim();",
            "if (!runId) { runId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); setVar('fixtureRunId', runId); }",
            "setVar('admin_auth_token', '');",
            "setVar('adminUserId', '');",
            "setVar('adminSessionRunId', '');",
            "setVar('adminLoginLastStatus', '');",
            "setVar('adminTwoFactorLoginChallengeId', '');",
            "setVar('orphanSweepFailed', '');",
            "for (const stage of ['medicines', 'knowledge-docs', 'images', 'diseases', 'plants', 'users']) { setVar('orphanSweepDone_' + stage, ''); }"
        ))
    }

    # 1c. Standalone Folder 12 starts at POST /api/auth/register (Standalone Scenario User), uses transient standaloneCurrentPassword (never overwrites login_password), and supports Resume-from-2FA.
    if ($method -eq 'POST' -and $route -eq '/api/auth/register' -and $variant -eq 'standalone') {
        return @($setVarFn + @(
            "const resumeTarget = String(pm.variables.get('standaloneResumeTarget') || '').trim();",
            "const prevRunId = String(pm.variables.get('fixtureRunId') || '').trim();",
            "const standaloneRunId = String(pm.variables.get('standaloneRunId') || '');",
            "if (prevRunId && standaloneRunId !== prevRunId) {",
            "  pm.execution.setNextRequest(null);",
            "  pm.test('Standalone requires a separate environment', function () { pm.expect.fail('Import a fresh environment for Folder 12; core state must not be overwritten.'); });",
            "  pm.execution.skipRequest(); return;",
            "}",
            "const sameFixture = prevRunId && String(pm.variables.get('targetUserRunId') || '').trim() === prevRunId;",
            "const resumeTargets = ['POST /api/auth/two-factor/setup/verify', 'POST /api/users/change-password', 'POST /api/auth/reset-password/verify', 'POST /api/auth/reset-password', 'POST /api/auth/two-factor/login (User - Complete 2FA Login)', 'POST /api/auth/two-factor/login (User - After Password Change)', 'POST /api/auth/two-factor/login (User - After Password Reset)'];",
            "if (sameFixture && resumeTargets.includes(resumeTarget)) {",
            "  if (resumeTarget.includes('/two-factor/login ')) setVar('userLoginLastStatus', '202');",
            "  if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest(resumeTarget); }",
            "  if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
            "  return;",
            "}",
            "const runId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);",
            "if (prevRunId) { pm.execution.setNextRequest(null); pm.test('Do not register the standalone mailbox twice', function () { pm.expect.fail('Resume the pending request or use a fresh standalone environment.'); }); pm.execution.skipRequest(); return; }",
            "setVar('fixtureRunId', runId);",
            "setVar('standaloneRunId', runId);",
            "if (!String(pm.variables.get('login_email') || '').trim()) { setVar('login_email', 'standalone_' + runId + '@example.com'); }",
            "setVar('standaloneCurrentPassword', String(pm.variables.get('login_password') || ''));",
            "const resetKeys = [",
            "  'auth_token', 'userId', 'userSessionRunId', 'userLoginLastStatus',",
            "  'admin_auth_token', 'adminUserId', 'adminSessionRunId', 'adminLoginLastStatus',",
            "  'targetUserId', 'targetUserRunId', 'targetUserDeactivatedRunId', 'warningSentRunId',",
            "  'userTwoFactorSetupChallengeId', 'userTwoFactorLoginChallengeId', 'adminTwoFactorLoginChallengeId', 'passwordChangeChallengeId',",
            "  'standaloneResumeTarget', 'verificationCode'",
            "];",
            "for (const k of resetKeys) { setVar(k, ''); }"
        ))
    }

    $ensureNamesFn = @(
        "function ensureVar(key, fallback) {",
        "  if (!String(pm.variables.get(key) || '').trim()) { setVar(key, fallback); }",
        "}",
        "function ensureFixtureNames() {",
        "  let r = String(pm.variables.get('fixtureRunId') || '').trim();",
        "  if (!r) { r = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); setVar('fixtureRunId', r); }",
        "  ensureVar('userUpdatedFullName', 'Postman Updated ' + r);",
        "  ensureVar('warningMessageMarker', 'Postman fixture warning [' + r + ']');",
        "  ensureVar('plantFixtureName', 'Ca_chua_postman_' + r);",
        "  ensureVar('plantUpdatedName', 'Ca_chua_postman_upd_' + r);",
        "  ensureVar('diseaseFixtureName', 'Benh_mau_postman_' + r);",
        "  ensureVar('diseaseUpdatedName', 'Benh_mau_postman_upd_' + r);",
        "  ensureVar('profileFixtureName', 'Vuon Ca Chua ' + r);",
        "  ensureVar('profileUpdatedName', 'Vuon Ca Chua Updated ' + r);",
        "  ensureVar('medicineFixtureName', 'Postman Medicine ' + r);",
        "  ensureVar('medicineUpdatedName', 'Postman Medicine Updated ' + r);",
        "  ensureVar('knowledgeDocTitle', 'Postman Tomato Guide ' + r);",
        "  ensureVar('knowledgeDocUpdatedTitle', 'Postman Tomato Guide Updated ' + r);",
        "}"
    )

    # 2. Main-flow POST /api/auth/register requires an active current-run Admin session first (prevents leaking orphan users when Admin login/2FA fails).
    #    Also skips cleanly during User Resume-from-2FA if this run already registered its fixture user.
    if ($method -eq 'POST' -and $route -eq '/api/auth/register') {
        return @($setVarFn + $ensureNamesFn + @(
            'const guidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;',
            'const otpRe = /^[0-9]{8}$/;',
            "function abortRegister(msg) {",
            "  const fullMsg = 'Blocked unsafe request: ' + msg;",
            "  pm.test('Pre-request safety guard passed', function () { pm.expect.fail(fullMsg); });",
            "  if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
            "  throw new Error(fullMsg);",
            "}",
            "const runId = String(pm.variables.get('fixtureRunId') || '').trim();",
            "const adminSession = String(pm.variables.get('adminSessionRunId') || '').trim();",
            "if (!String(pm.variables.get('admin_auth_token') || '').trim() || !runId || adminSession !== runId) {",
            "  abortRegister('complete Admin login (and Admin 2FA if 202) in this run before registering a fixture user.');",
            "}",
            "const pendingUserCh = String(pm.variables.get('userTwoFactorLoginChallengeId') || '').trim();",
            "const pendingOtp = String(pm.variables.get('verificationCode') || '').trim();",
            "const existingTarget = String(pm.variables.get('targetUserId') || '').trim();",
            "if (guidRe.test(pendingUserCh) && otpRe.test(pendingOtp) && pendingOtp !== '00000000' && guidRe.test(existingTarget) && String(pm.variables.get('targetUserRunId') || '').trim() === runId && !String(pm.variables.get('userSessionRunId') || '').trim()) {",
            "  if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
            "  return;",
            "}",
            "ensureFixtureNames();",
            "if (!String(pm.variables.get('login_email') || '').trim()) { setVar('login_email', 'postman_' + runId + '@example.com'); }",
            "setVar('auth_token', '');",
            "setVar('userId', '');",
            "setVar('userSessionRunId', '');",
            "setVar('targetUserId', '');",
            "setVar('targetUserRunId', '');",
            "setVar('targetUserDeactivatedRunId', '');"
        ))
    }

    # 2b. Clear previous user session token BEFORE user login (supports Resume-from-2FA when a real 8-digit OTP is supplied).
    if ($method -eq 'POST' -and $route -eq '/api/auth/login') {
        return @($setVarFn + $ensureNamesFn + @(
            'const guidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;',
            'const otpRe = /^[0-9]{8}$/;',
            "const pendingUserCh = String(pm.variables.get('userTwoFactorLoginChallengeId') || '').trim();",
            "const pendingOtp = String(pm.variables.get('verificationCode') || '').trim();",
            "const existingUserSess = String(pm.variables.get('userSessionRunId') || '').trim();",
            "if (guidRe.test(pendingUserCh) && otpRe.test(pendingOtp) && pendingOtp !== '00000000' && !existingUserSess) {",
            "  setVar('userLoginLastStatus', '202');",
            "  if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
            "  return;",
            "}",
            "ensureFixtureNames();",
            "setVar('auth_token', '');",
            "setVar('userSessionRunId', '');",
            "setVar('userLoginLastStatus', '');",
            "setVar('userTwoFactorLoginChallengeId', '');"
        ))
    }

    # 3. Conditional 2FA completion steps:
    #    - Auto-skip cleanly when login already returned 200.
    #    - When login failed (non-202, e.g. 401/429), halt with accurate login-failure diagnostic (never misleads with "enter OTP").
    #    - When login returned 202, require BOTH a valid challengeId AND a real 8-digit OTP; otherwise halt cleanly and allow Resume-from-2FA on next run.
    if ($method -eq 'POST' -and $route -eq '/api/auth/two-factor/login' -and $variant -in @('admin', 'admin-sweep')) {
        return @(
            'const guidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;',
            'const otpRe = /^[0-9]{8}$/;',
            "function haltFlow(testName, msg) {",
            "  if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest(null); }",
            "  pm.test(testName, function () { pm.expect.fail(msg); });",
            "  if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
            "  throw new Error(msg);",
            "}",
            "const runId = String(pm.variables.get('fixtureRunId') || '').trim();",
            "const adminSession = String(pm.variables.get('adminSessionRunId') || '').trim();",
            "if (runId && adminSession === runId && String(pm.variables.get('admin_auth_token') || '').trim()) {",
            "  if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
            "  return;",
            "}",
            "const lastStatus = String(pm.variables.get('adminLoginLastStatus') || '').trim();",
            "const ch = String(pm.variables.get('adminTwoFactorLoginChallengeId') || '').trim();",
            "if (lastStatus && lastStatus !== '202') {",
            "  haltFlow('Admin login succeeded before continuing', 'Stopped after Admin login failure (HTTP ' + lastStatus + '): fix credentials or rate-limit before continuing (2FA OTP not applicable).');",
            "}",
            "if (!guidRe.test(ch)) {",
            "  haltFlow('Admin login succeeded before continuing', 'Stopped because Admin login did not return 200 or a 202 challengeId (status: ' + (lastStatus || 'missing') + ').');",
            "}",
            "const code = String(pm.variables.get('verificationCode') || '').trim();",
            "if (!otpRe.test(code) || code === '00000000') {",
            "  haltFlow('2FA OTP provided before completing login', 'Stopped at 2FA OTP step: set the 8-digit email OTP for Admin challenge ' + ch + ' in verificationCode, then re-run to resume from 2FA.');",
            "}"
        )
    }
    if ($method -eq 'POST' -and $route -eq '/api/auth/two-factor/login') {
        return @(
            'const guidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;',
            'const otpRe = /^[0-9]{8}$/;',
            "function haltFlow(testName, msg) {",
            "  if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest(null); }",
            "  pm.test(testName, function () { pm.expect.fail(msg); });",
            "  if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
            "  throw new Error(msg);",
            "}",
            "const runId = String(pm.variables.get('fixtureRunId') || '').trim();",
            "const userSession = String(pm.variables.get('userSessionRunId') || '').trim();",
            "if (runId && userSession === runId && String(pm.variables.get('auth_token') || '').trim()) {",
            "  if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
            "  return;",
            "}",
            "const lastStatus = String(pm.variables.get('userLoginLastStatus') || '').trim();",
            "const ch = String(pm.variables.get('userTwoFactorLoginChallengeId') || '').trim();",
            "if (lastStatus && lastStatus !== '202') {",
            "  haltFlow('User login succeeded before continuing', 'Stopped after User login failure (HTTP ' + lastStatus + '): fix credentials or rate-limit (429) before continuing (2FA OTP not applicable).');",
            "}",
            "if (!guidRe.test(ch)) {",
            "  haltFlow('User login succeeded before continuing', 'Stopped because User login did not return 200 or a 202 challengeId (status: ' + (lastStatus || 'missing') + ').');",
            "}",
            "const code = String(pm.variables.get('verificationCode') || '').trim();",
            "if (!otpRe.test(code) || code === '00000000') {",
            "  haltFlow('2FA OTP provided before completing login', 'Stopped at 2FA OTP step: set the 8-digit email OTP for User challenge ' + ch + ' in verificationCode, then re-run to resume from 2FA.');",
            "}"
        )
    }

    $lines = [System.Collections.Generic.List[string]]::new()
    $haltOnGuard = if ($route -in @('/api/auth/two-factor/setup', '/api/auth/two-factor/setup/resend', '/api/auth/two-factor/setup/verify', '/api/users/change-password/code', '/api/users/change-password/code/resend', '/api/users/change-password', '/api/users/account-deletion/code', '/api/users/account-deletion/code/resend', '/api/users/account-deletion', '/api/auth/reset-password/verify', '/api/auth/reset-password')) { 'true' } else { 'false' }
    $helper = @(
        'const guidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;',
        "function abortRequest(msg) {",
        "  const fullMsg = 'Blocked unsafe request: ' + msg;",
        "  pm.test('Pre-request safety guard passed', function () { pm.expect.fail(fullMsg); });",
        "  if ($haltOnGuard && pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest(null); }",
        "  if (pm.execution && typeof pm.execution.skipRequest === 'function') { pm.execution.skipRequest(); }",
        "  throw new Error(fullMsg);",
        "}",
        "function requireGuid(varName, hint) {",
        "  const raw = String(pm.variables.get(varName) || '').trim();",
        "  if (!guidRe.test(raw)) { abortRequest(varName + ' must be set to a valid fixture GUID (' + hint + ').'); }",
        "  return raw;",
        "}",
        "function requireCurrentRun(runVarName, hint) {",
        "  const currentRunId = String(pm.variables.get('fixtureRunId') || '').trim();",
        "  const createdInRun = String(pm.variables.get(runVarName) || '').trim();",
        "  if (!currentRunId || !createdInRun || createdInRun !== currentRunId) {",
        "    abortRequest(runVarName + ' does not belong to the current run (' + hint + ').');",
        "  }",
        "}"
    )

    $needsHelper = $false
    $guards = [System.Collections.Generic.List[string]]::new()

    # Preserve collection boundaries even when Newman skips this request before its response script runs.
    if ($method -eq 'DELETE' -and $route -eq '/api/users/notifications') {
        $needsHelper = $true
        $lines.Add("if (String(pm.variables.get('enable_r2_tests') || '').trim().toLowerCase() !== 'true' && pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest('DELETE /api/agricultural-profiles/{{agriculturalProfileId}}'); }")
    }
    if ($variant -eq 'verify-deleted-admin' -and $route -eq '/api/plants/{id:guid}') {
        $needsHelper = $true
        $lines.Add("if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest(null); }")
    }
    if ($variant.StartsWith('sweep-')) {
        $needsHelper = $true
        foreach ($line in $setVarFn) { $lines.Add($line) }
        $stage = $variant.Substring(6)
        $lines.Add("setVar('orphanSweepDone_$stage', '');")
        $guards.Add("if (!String(pm.variables.get('lastAbortedRunId') || '').trim()) { abortRequest('lastAbortedRunId is required for recovery.'); }")
        if ($variant -eq 'sweep-users') {
            $lines.Add("if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest(null); }")
        }
    }

    # 4. Enforce current-run session provenance on EVERY authenticated User or Admin request (Medium #1 & #2).
    if ($authMode -eq 'admin') {
        $needsHelper = $true
        $guards.Add("if (!String(pm.variables.get('admin_auth_token') || '').trim()) { abortRequest('admin_auth_token is missing (complete Admin login / 2FA first).'); }")
        $guards.Add("requireCurrentRun('adminSessionRunId', 'complete Admin login (and 2FA if 202) in the current run before calling Admin endpoints');")
    }
    elseif ($authMode -eq 'initial-password-test') {
        $needsHelper = $true
        $guards.Add("if (!String(pm.variables.get('initial_password_test_token') || '').trim() || !String(pm.variables.get('new_password') || '').trim()) { abortRequest('Set initial_password_test_token from a dedicated Google test account and new_password before running this request.'); }")
    }
    elseif ($authMode -eq 'user') {
        $needsHelper = $true
        $guards.Add("if (!String(pm.variables.get('auth_token') || '').trim()) { abortRequest('auth_token is missing (complete User login / 2FA first).'); }")
        $guards.Add("requireCurrentRun('userSessionRunId', 'complete User login (and 2FA if 202) in the current run before calling User endpoints');")
    }

    # 5. Guard mutating Admin user requests: require fresh non-self fixture user created in the CURRENT run.
    if ($route -in @(
        '/api/admin/users/{id:guid}/status',
        '/api/admin/users/{id:guid}/role',
        '/api/admin/users/{id:guid}/warnings',
        '/api/admin/users/{id:guid}/logout-all'
    )) {
        $needsHelper = $true
        $guards.Add("const targetUserId = requireGuid('targetUserId', 'run POST /api/auth/register in this run');")
        $guards.Add("requireCurrentRun('targetUserRunId', 'register a dedicated fixture user in this run before mutating');")
        $guards.Add("const adminUserId = String(pm.variables.get('adminUserId') || '').trim();")
        $guards.Add("if (adminUserId && targetUserId.toLowerCase() === adminUserId.toLowerCase()) { abortRequest('targetUserId must not match adminUserId.'); }")
        if ($route -eq '/api/admin/users/{id:guid}/warnings') {
            $guards.Add("if (!String(pm.variables.get('warningMessageMarker') || '').trim()) { abortRequest('warningMessageMarker must be set by this run.'); }")
        }
        if ($route -eq '/api/admin/users/{id:guid}/role') {
            $guards.Add("requireCurrentRun('targetUserDeactivatedRunId', 'deactivate the fixture user successfully before changing its role');")
        }
    }

    # 6. Guard mutating Admin image requests (authenticated vs guest-saved cleanup).
    if ($variant -eq 'guest-saved-cleanup' -and $method -eq 'DELETE' -and $route -eq '/api/admin/images/{id:guid}') {
        $needsHelper = $true
        $guards.Add("requireGuid('guestSavedAdminImageId', 'save a guest prediction in this run');")
        $guards.Add("requireCurrentRun('guestSavedPredictionRunId', 'guest-saved prediction image must belong to this run');")
    }
    elseif (($method -eq 'POST' -and $route -eq '/api/admin/images/{id:guid}/warnings') -or
            ($method -eq 'DELETE' -and $route -eq '/api/admin/images/{id:guid}')) {
        $needsHelper = $true
        $guards.Add("requireGuid('adminImageId', 'create a fixture prediction image via POST /api/predictions in this run');")
        $guards.Add("requireCurrentRun('predictionRunId', 'adminImageId must belong to a fixture created in this run');")
        if ($route -eq '/api/admin/images/{id:guid}/warnings') {
            $guards.Add("if (!String(pm.variables.get('warningMessageMarker') || '').trim()) { abortRequest('warningMessageMarker must be set by this run.'); }")
        }
    }

    # Verify the owner and image association before Admin changes an image.
    if (($method -eq 'POST' -and $route -eq '/api/admin/images/{id:guid}/warnings') -or
        ($method -eq 'DELETE' -and $route -eq '/api/admin/images/{id:guid}')) {
        $needsHelper = $true
        $predictionKey = if ($variant -eq 'guest-saved-cleanup') { 'guestSavedPredictionId' } else { 'predictionId' }
        $imageKey = if ($variant -eq 'guest-saved-cleanup') { 'guestSavedAdminImageId' } else { 'adminImageId' }
        $guards.Add("const ownerToken = String(pm.variables.get('auth_token') || '').trim();")
        $guards.Add("const ownerId = requireGuid('targetUserId', 'fixture owner is required');")
        $guards.Add("requireCurrentRun('targetUserRunId', 'fixture owner must belong to this run');")
        $guards.Add("requireCurrentRun('userSessionRunId', 'fixture owner session must belong to this run');")
        $guards.Add("const imagePrediction = requireGuid('$predictionKey', 'fixture prediction is required');")
        $guards.Add("const fixtureImage = requireGuid('$imageKey', 'fixture image is required');")
        $guards.Add("if (!ownerToken) { abortRequest('fixture owner token is required'); }")
        $guards.Add("const base = String(pm.variables.get('base_url') || '').replace(/\/+$/, ''); const ownerHeader = { Authorization: 'Bearer ' + ownerToken };")
        $guards.Add("pm.sendRequest({ url: base + '/api/auth/me', method: 'GET', header: ownerHeader }, function (err, response) { let owner = null; try { owner = response && response.json(); } catch (_) {} if (err || !response || response.code !== 200 || !owner || owner.id !== ownerId) { abortRequest('owner identity could not be verified'); return; } pm.sendRequest({ url: base + '/api/predictions/' + imagePrediction + '/images/' + fixtureImage, method: 'GET', header: ownerHeader }, function (imageErr, imageResponse) { if (imageErr || !imageResponse || imageResponse.code !== 200) { abortRequest('image does not belong to the fixture prediction'); } }); });")
    }

    # 7. Guard guest-saved prediction cleanup separately from authenticated prediction cleanup.
    if ($variant -eq 'guest-saved-cleanup' -and $method -eq 'DELETE' -and $route -eq '/api/predictions/{id:guid}') {
        $needsHelper = $true
        $guards.Add("requireGuid('guestSavedPredictionId', 'save a guest prediction via POST /api/predictions/guest/save in this run');")
        $guards.Add("requireCurrentRun('guestSavedPredictionRunId', 'guestSavedPredictionId must belong to this run');")
    }

    # 8. Guard single-item and bulk notification mutations so pre-existing user notifications are never hidden.
    if ($method -in @('PUT', 'DELETE') -and $route -in @('/api/users/notifications/{id:guid}/read', '/api/users/notifications/{id:guid}')) {
        $needsHelper = $true
        $guards.Add("const userId = requireGuid('userId', 'logged-in fixture user required');")
        $guards.Add("const targetUserId = requireGuid('targetUserId', 'register a dedicated fixture user in this run');")
        $guards.Add("requireCurrentRun('targetUserRunId', 'notifications mutations require a fresh fixture account from this run');")
        $guards.Add("if (userId.toLowerCase() !== targetUserId.toLowerCase()) { abortRequest('logged-in userId must match the fresh fixture targetUserId.'); }")
        $guards.Add("requireGuid('notificationId', 'fetch the notification created by this run via GET /api/users/notifications');")
        $guards.Add("requireCurrentRun('notificationRunId', 'notificationId must match a warning created in this run');")
    }
    if ($method -in @('PUT', 'DELETE') -and $route -in @('/api/users/notifications/read', '/api/users/notifications')) {
        $needsHelper = $true
        $guards.Add("const userId = requireGuid('userId', 'logged-in fixture user required');")
        $guards.Add("const targetUserId = requireGuid('targetUserId', 'register a dedicated fixture user in this run');")
        $guards.Add("requireCurrentRun('targetUserRunId', 'bulk notification operations require a fresh fixture user created in this run');")
        $guards.Add("if (userId.toLowerCase() !== targetUserId.toLowerCase()) { abortRequest('bulk notification operations only run against the fresh fixture user.'); }")
        $guards.Add("requireCurrentRun('warningSentRunId', 'at least one fixture warning must have been sent in this run before bulk notification operations');")
    }

    # 9. Guard destructive & mutating fixture endpoints so no write runs with missing/invalid target IDs.
    if ($method -in @('PUT', 'DELETE') -and $route -eq '/api/plants/{id:guid}') {
        $needsHelper = $true
        $guards.Add("requireGuid('plantId', 'create a fixture plant via POST /api/plants or set plantId explicitly');")
    }
    if ($method -in @('PUT', 'DELETE') -and $route -in @('/api/diseases/{id:guid}', '/api/admin/diseases/{id:guid}/approval')) {
        $needsHelper = $true
        $guards.Add("requireGuid('diseaseId', 'create a fixture disease via POST /api/diseases or set diseaseId explicitly');")
    }
    if ($method -eq 'POST' -and $route -eq '/api/admin/plant-diseases') {
        $needsHelper = $true
        $guards.Add("requireGuid('plantId', 'create an active fixture plant via POST /api/plants or set plantId explicitly');")
        $guards.Add("requireGuid('diseaseId', 'create an active fixture disease via POST /api/diseases or set diseaseId explicitly');")
    }
    if ($method -eq 'PUT' -and $route -eq '/api/admin/plant-diseases/{id:guid}/availability') {
        $needsHelper = $true
        $guards.Add("requireGuid('plantDiseaseId', 'create a fixture plant-disease link via POST /api/admin/plant-diseases or set plantDiseaseId explicitly');")
    }
    if ($method -eq 'DELETE' -and $route -eq '/api/admin/catalog/{kind}/{id:guid}' -and $variant -eq 'permanent-delete-medicine') {
        $needsHelper = $true
        $guards.Add("requireGuid('medicineId', 'create a fixture medicine via POST /api/admin/medicines before permanent delete');")
    }
    elseif ($method -eq 'DELETE' -and $route -eq '/api/admin/catalog/{kind}/{id:guid}' -and $variant -eq 'permanent-delete-disease') {
        $needsHelper = $true
        $guards.Add("requireGuid('diseaseId', 'create a fixture disease via POST /api/diseases before permanent delete');")
    }
    elseif ($method -in @('PUT', 'DELETE') -and $route -in @('/api/catalog/{kind}/{id:guid}/image', '/api/admin/catalog/{kind}/{id:guid}')) {
        $needsHelper = $true
        $guards.Add("requireGuid('catalogItemId', 'create a fixture catalog item or set catalogItemId explicitly');")
    }
    if ($method -in @('PUT', 'DELETE') -and $route -eq '/api/agricultural-profiles/{id:guid}') {
        $needsHelper = $true
        $guards.Add("requireGuid('agriculturalProfileId', 'create a fixture profile via POST /api/agricultural-profiles in this run');")
        $guards.Add("requireCurrentRun('agriculturalProfileRunId', 'agriculturalProfileId must belong to this run');")
    }
    if ($method -eq 'PUT' -and $route -eq '/api/predictions/{id:guid}/agricultural-profile') {
        $needsHelper = $true
        $guards.Add("requireGuid('predictionId', 'create a fixture prediction via POST /api/predictions in this run');")
        $guards.Add("requireCurrentRun('predictionRunId', 'predictionId must belong to this run');")
        $guards.Add("requireGuid('agriculturalProfileId', 'create an active fixture profile via POST /api/agricultural-profiles in this run');")
        $guards.Add("requireCurrentRun('agriculturalProfileRunId', 'agriculturalProfileId must belong to this run');")
    }
    if ($method -eq 'DELETE' -and $route -eq '/api/predictions/{id:guid}/agricultural-profile/{profileId:guid}') {
        $needsHelper = $true
        $guards.Add("requireGuid('predictionId', 'create a fixture prediction via POST /api/predictions in this run');")
        $guards.Add("requireCurrentRun('predictionRunId', 'predictionId must belong to this run');")
        $guards.Add("requireGuid('agriculturalProfileId', 'create an active fixture profile via POST /api/agricultural-profiles in this run');")
        $guards.Add("requireCurrentRun('agriculturalProfileRunId', 'agriculturalProfileId must belong to this run');")
    }
    if ($variant -ne 'guest-saved-cleanup' -and $method -eq 'DELETE' -and $route -eq '/api/predictions/{id:guid}') {
        $needsHelper = $true
        $guards.Add("requireGuid('predictionId', 'create a fixture prediction via POST /api/predictions in this run');")
        $guards.Add("requireCurrentRun('predictionRunId', 'predictionId must belong to this run');")
    }
    if ($method -in @('PUT', 'DELETE') -and $route -in @('/api/admin/medicines/{id:guid}', '/api/admin/medicines/{id:guid}/publication')) {
        $needsHelper = $true
        $guards.Add("requireGuid('medicineId', 'create a fixture medicine via POST /api/admin/medicines or set medicineId explicitly');")
    }
    if ($method -in @('PUT', 'DELETE') -and $route -eq '/api/admin/medicines/{id:guid}/uses/{plantDiseaseId:guid}') {
        $needsHelper = $true
        $guards.Add("requireGuid('medicineId', 'create a fixture medicine via POST /api/admin/medicines or set medicineId explicitly');")
        $guards.Add("requireGuid('plantDiseaseId', 'create a fixture plant-disease link via POST /api/admin/plant-diseases or set plantDiseaseId explicitly');")
    }
    if ($method -eq 'POST' -and $route -eq '/api/admin/knowledge-documents') {
        $needsHelper = $true
        $guards.Add("requireGuid('plantDiseaseId', 'create a fixture plant-disease link via POST /api/admin/plant-diseases or set plantDiseaseId explicitly');")
    }
    if ($method -eq 'PUT' -and $route -eq '/api/admin/knowledge-documents/{id:guid}') {
        $needsHelper = $true
        $guards.Add("requireGuid('knowledgeDocumentId', 'create a fixture document via POST /api/admin/knowledge-documents or set knowledgeDocumentId explicitly');")
        $guards.Add("requireGuid('plantDiseaseId', 'create a fixture plant-disease link via POST /api/admin/plant-diseases or set plantDiseaseId explicitly');")
    }
    if (($method -eq 'PUT' -and $route -eq '/api/admin/knowledge-documents/{id:guid}/publication') -or
        ($method -eq 'DELETE' -and $route -eq '/api/admin/knowledge-documents/{id:guid}')) {
        $needsHelper = $true
        $guards.Add("requireGuid('knowledgeDocumentId', 'create a fixture document via POST /api/admin/knowledge-documents or set knowledgeDocumentId explicitly');")
    }
    # 10. Guard ALL GET requests with path ID/key parameters so empty IDs never fall back to parent list routes (200 false-positive) or hit malformed paths.
    if ($method -eq 'GET') {
        if ($route -eq '/api/plants/{id:guid}') {
            $needsHelper = $true
            $guards.Add("requireGuid('plantId', 'create a fixture plant via POST /api/plants first');")
        }
        elseif ($route -eq '/api/diseases/{id:guid}') {
            $needsHelper = $true
            $guards.Add("requireGuid('diseaseId', 'create a fixture disease via POST /api/diseases first');")
        }
        elseif ($route -in @('/api/medicines/{id:guid}', '/api/admin/medicines/{id:guid}')) {
            $needsHelper = $true
            $guards.Add("requireGuid('medicineId', 'create a fixture medicine via POST /api/admin/medicines first');")
        }
        elseif ($route -in @('/api/knowledge-documents/{id:guid}', '/api/admin/knowledge-documents/{id:guid}')) {
            $needsHelper = $true
            $guards.Add("requireGuid('knowledgeDocumentId', 'create a fixture document via POST /api/admin/knowledge-documents first');")
        }
        elseif ($route -eq '/api/agricultural-profiles/{id:guid}') {
            $needsHelper = $true
            $guards.Add("requireGuid('agriculturalProfileId', 'create a fixture profile via POST /api/agricultural-profiles first');")
            $guards.Add("requireCurrentRun('agriculturalProfileRunId', 'agriculturalProfileId must belong to this run');")
        }
        elseif ($route -eq '/api/predictions/{id:guid}' -and $variant -eq 'verify-deleted-guest-saved') {
            $needsHelper = $true
            $guards.Add("requireGuid('guestSavedPredictionId', 'save a guest prediction via POST /api/predictions/guest/save in this run');")
            $guards.Add("requireCurrentRun('guestSavedPredictionRunId', 'guestSavedPredictionId must belong to this run');")
        }
        elseif ($route -eq '/api/predictions/{id:guid}') {
            $needsHelper = $true
            $guards.Add("requireGuid('predictionId', 'create a fixture prediction via POST /api/predictions in this run');")
            $guards.Add("requireCurrentRun('predictionRunId', 'predictionId must belong to this run');")
        }
        elseif ($route -eq '/api/predictions/{id:guid}/images/{imageid:guid}') {
            $needsHelper = $true
            $guards.Add("requireGuid('predictionId', 'create a fixture prediction via POST /api/predictions in this run');")
            $guards.Add("requireCurrentRun('predictionRunId', 'predictionId must belong to this run');")
            $guards.Add("requireGuid('predictionImageId', 'create a fixture prediction image via POST /api/predictions in this run');")
        }
        elseif ($route -eq '/api/admin/users/{id:guid}') {
            $needsHelper = $true
            $guards.Add("requireGuid('targetUserId', 'register a fixture user via POST /api/auth/register in this run');")
            $guards.Add("requireCurrentRun('targetUserRunId', 'targetUserId must belong to this run');")
        }
        elseif ($route -eq '/api/admin/images/{id:guid}/content') {
            $needsHelper = $true
            $guards.Add("requireGuid('adminImageId', 'create a fixture prediction image via POST /api/predictions in this run');")
            $guards.Add("requireCurrentRun('predictionRunId', 'adminImageId must belong to this run');")
        }
        elseif ($route -eq '/api/catalog/{kind}/{id:guid}/image') {
            $needsHelper = $true
            $guards.Add("requireGuid('catalogItemId', 'create a fixture catalog item before reading its image');")
        }
        elseif ($route -eq '/api/users/avatar/{*key}') {
            $needsHelper = $true
            $guards.Add("if (!String(pm.variables.get('avatarKey') || '').trim()) { abortRequest('avatarKey is missing (upload avatar via POST /api/users/avatar first).'); }")
        }
        elseif ($route -eq '/api/predictions/guest/image') {
            $needsHelper = $true
            $guards.Add("if (!String(pm.variables.get('guestToken') || '').trim()) { abortRequest('guestToken is missing (run POST /api/predictions (Guest - No Auth) first).'); }")
        }
        elseif ($route -eq '/api/users/account-deletion/{requestId:guid}') {
            $needsHelper = $true
            $guards.Add("requireGuid('accountDeletionRequestId', 'call POST /api/users/account-deletion/code first');")
            $guards.Add("if (!String(pm.variables.get('accountDeletionStatusToken') || '').trim()) { abortRequest('accountDeletionStatusToken is missing (call POST /api/users/account-deletion/code first).'); }")
        }
    }
    if ($method -eq 'POST' -and $route -eq '/api/predictions/guest/save') {
        $needsHelper = $true
        $guards.Add("if (!String(pm.variables.get('guestToken') || '').trim()) { abortRequest('guestToken is missing (run POST /api/predictions (Guest - No Auth) first).'); }")
    }

    # A run may create each owner resource only once, even after cleanup.
    if (($method -eq 'POST' -and $route -in @('/api/agricultural-profiles', '/api/predictions/guest/save')) -or
        ($method -eq 'POST' -and $route -eq '/api/predictions' -and $variant -eq 'auth')) {
        $needsHelper = $true
        $createdKey = if ($route -eq '/api/agricultural-profiles') { 'agriculturalProfileRunId' } elseif ($route -eq '/api/predictions/guest/save') { 'guestSavedPredictionRunId' } else { 'predictionRunId' }
        $guards.Add("const _creationRun = String(pm.variables.get('fixtureRunId') || '').trim();")
        $guards.Add("if (!_creationRun || String(pm.variables.get('$createdKey') || '').trim() === _creationRun || String(pm.variables.get('ownerResourceCreationUncertainRunId') || '').trim() === _creationRun) { abortRequest('owner resource already created or its creation is uncertain; recover before retrying.'); }")
        $guards.Add("const _creationScope = pm.environment && pm.environment.name ? pm.environment : pm.collectionVariables; _creationScope.set('ownerResourceCreationUncertainRunId', _creationRun);")
    }

    # 11. Preserve User session until all user-owned fixtures created in THIS run are verified deleted (404).
    if (($method -eq 'POST' -and $route -eq '/api/auth/logout' -and $variant -ne 'standalone') -or
        ($method -eq 'POST' -and $route -eq '/api/admin/users/{id:guid}/logout-all') -or
        ($method -eq 'PUT' -and $route -in @('/api/admin/users/{id:guid}/role', '/api/admin/users/{id:guid}/status'))) {
        $needsHelper = $true
        $guards.Add("const _run = String(pm.variables.get('fixtureRunId') || '').trim();")
        $guards.Add("if (_run && String(pm.variables.get('predictionRunId') || '').trim() === _run && String(pm.variables.get('predictionCleanupDoneRunId') || '').trim() !== _run) { abortRequest('prediction created in this run has not been verified deleted (404); keeping user session active for cleanup.'); }")
        $guards.Add("if (_run && String(pm.variables.get('guestSavedPredictionRunId') || '').trim() === _run && String(pm.variables.get('guestSavedPredictionCleanupDoneRunId') || '').trim() !== _run) { abortRequest('guest-saved prediction created in this run has not been verified deleted (404); keeping user session active for cleanup.'); }")
        $guards.Add("if (_run && String(pm.variables.get('agriculturalProfileRunId') || '').trim() === _run && String(pm.variables.get('profileCleanupDoneRunId') || '').trim() !== _run) { abortRequest('agricultural profile created in this run has not been verified deleted (404); keeping user session active for cleanup.'); }")
    }
    if ($method -eq 'PUT' -and $route -eq '/api/admin/users/{id:guid}/status') {
        $guards.Add("const _ownerProofRun = String(pm.variables.get('fixtureRunId') || '').trim(); const _ownerProofId = String(pm.variables.get('targetUserId') || '').trim(); const _ownerProofUserRun = String(pm.variables.get('targetUserRunId') || '').trim();")
        $guards.Add("const _ownerProofRequirements = [['agriculturalProfileRunId', 'profileCleanupDoneRunId'], ['predictionRunId', 'predictionCleanupDoneRunId']];")
        $guards.Add("if (!_ownerProofRun || !_ownerProofId || _ownerProofUserRun !== _ownerProofRun || _ownerProofRequirements.some(([createdKey, cleanedKey]) => { const created = String(pm.variables.get(createdKey) || '').trim(); return created === _ownerProofRun && String(pm.variables.get(cleanedKey) || '').trim() !== _ownerProofRun; }) || String(pm.variables.get('ownerResourceCreationUncertainRunId') || '').trim() === _ownerProofRun) { abortRequest('owner cleanup proof is incomplete or a profile/history creation result is uncertain; verify owner data in Folder 11 before deactivation.'); }")
        $guards.Add("let _proofs = {}; try { _proofs = JSON.parse(pm.variables.get('recoveryOwnerCleaned') || '{}'); } catch (_) { _proofs = {}; } _proofs[_ownerProofId] = _ownerProofRun; const _scope = pm.environment && pm.environment.name ? pm.environment : pm.collectionVariables; _scope.set('recoveryOwnerCleaned', JSON.stringify(_proofs));")
    }

    # 12. Folder 10 standalone security/OTP/password guards:
    #     - Enforce fixture-account identity (userId === targetUserId from this run) on 2FA setup & password change so an external Google session can never mutate a real account.
    #     - Require valid challengeId / real 8-digit OTP / distinct passwords before calling resend, verify, change-password, or reset-password.
    if ($route -in @(
        '/api/auth/two-factor/setup',
        '/api/auth/two-factor/setup/resend',
        '/api/auth/two-factor/setup/verify',
        '/api/users/change-password/code',
        '/api/users/change-password/code/resend',
        '/api/users/change-password',
        '/api/users/account-deletion/code',
        '/api/users/account-deletion/code/resend'
    ) -or ($method -eq 'POST' -and $route -eq '/api/users/account-deletion')) {
        $needsHelper = $true
        $guards.Add("const _uid = requireGuid('userId', 'logged-in fixture user required');")
        $guards.Add("const _tid = requireGuid('targetUserId', 'register a dedicated fixture user in this run');")
        $guards.Add("requireCurrentRun('targetUserRunId', 'account security mutations require a dedicated fixture user created in this run');")
        $guards.Add("if (_uid.toLowerCase() !== _tid.toLowerCase()) { abortRequest('logged-in userId must match the dedicated fixture targetUserId (refusing to mutate non-fixture account).'); }")
    }
    if ($route -in @('/api/auth/two-factor/setup/resend', '/api/auth/two-factor/setup/verify')) {
        $needsHelper = $true
        $guards.Add("requireGuid('userTwoFactorSetupChallengeId', 'call POST /api/auth/two-factor/setup first');")
    }
    if ($route -eq '/api/auth/two-factor/login/resend' -and $variant -eq 'admin') {
        $needsHelper = $true
        $guards.Add("requireGuid('adminTwoFactorLoginChallengeId', 'Admin login must return 202 challengeId before resending');")
    }
    elseif ($route -eq '/api/auth/two-factor/login/resend') {
        $needsHelper = $true
        $guards.Add("requireGuid('userTwoFactorLoginChallengeId', 'User login must return 202 challengeId before resending');")
    }
    if ($route -in @('/api/users/change-password/code/resend', '/api/users/change-password')) {
        $needsHelper = $true
        $guards.Add("requireGuid('passwordChangeChallengeId', 'call POST /api/users/change-password/code first');")
    }
    if ($route -eq '/api/users/account-deletion/code/resend' -or ($method -eq 'POST' -and $route -eq '/api/users/account-deletion')) {
        $needsHelper = $true
        $guards.Add("requireGuid('accountDeletionRequestId', 'call POST /api/users/account-deletion/code first');")
        $guards.Add("requireGuid('accountDeletionChallengeId', 'call POST /api/users/account-deletion/code first');")
    }
    if ($route -in @('/api/auth/two-factor/setup/verify', '/api/users/change-password', '/api/auth/reset-password/verify', '/api/auth/reset-password') -or ($method -eq 'POST' -and $route -eq '/api/users/account-deletion')) {
        $needsHelper = $true
        $guards.Add("const _otp = String(pm.variables.get('verificationCode') || '').trim();")
        $guards.Add("if (!/^[0-9]{8}$/.test(_otp) || _otp === '00000000') { abortRequest('verificationCode must be set to a real 8-digit OTP before verification.'); }")
    }
    if ($route -eq '/api/users/change-password') {
        $needsHelper = $true
        $guards.Add("const _curPwd = String(pm.variables.get('standaloneCurrentPassword') || pm.variables.get('login_password') || '');")
        $guards.Add("const _newPwd = String(pm.variables.get('new_password') || '');")
        $guards.Add("if (!_newPwd || _newPwd === _curPwd) { abortRequest('new_password must be non-empty and different from current standalone password.'); }")
    }
    if ($route -eq '/api/auth/reset-password') {
        $needsHelper = $true
        $guards.Add("const _curPwd = String(pm.variables.get('standaloneCurrentPassword') || pm.variables.get('login_password') || '');")
        $guards.Add("const _rstPwd = String(pm.variables.get('reset_password') || '');")
        $guards.Add("if (!_rstPwd || _rstPwd === _curPwd) { abortRequest('reset_password must be non-empty and different from current standalone password.'); }")
    }

    if ($route -in @('/api/auth/two-factor/setup', '/api/auth/two-factor/setup/resend', '/api/auth/two-factor/setup/verify', '/api/users/change-password/code', '/api/users/change-password/code/resend', '/api/users/change-password')) {
        $guards.Add("pm.sendRequest({ url: String(pm.variables.get('base_url') || '').replace(/\/+$/, '') + '/api/auth/me', method: 'GET', header: { Authorization: 'Bearer ' + pm.variables.get('auth_token') } }, function (error, response) { let principal = null; try { principal = response && response.json(); } catch (_) {} if (error || !response || response.code !== 200 || !principal || principal.id !== _tid || principal.email !== pm.variables.get('login_email')) { if (pm.execution && typeof pm.execution.setNextRequest === 'function') pm.execution.setNextRequest(null); abortRequest('authenticated token does not identify the fixture user'); } });")
    }

    if (-not $needsHelper) { return $null }
    foreach ($h in $helper) { $lines.Add($h) }
    foreach ($g in $guards) { $lines.Add($g) }
    return @($lines)
}

function Get-TestScript([string]$method, [string]$route, [string]$variant = '', [string]$nextOn200 = '', [string]$resumeTarget = '') {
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
    $lines.Add("function isUsableGuid(value) { return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) && value !== '00000000-0000-0000-0000-000000000000'; }")
    $lines.Add("function haltSequence() { if (pm.execution && typeof pm.execution.setNextRequest === 'function') pm.execution.setNextRequest(null); }")
    $lines.Add("function markRunAborted(shouldHalt = true) { if (!pm.variables.get('lastAbortedRunId')) saveVar('lastAbortedRunId', pm.variables.get('fixtureRunId')); if (shouldHalt) haltSequence(); }")
    $relationshipAction = ''
    if ($route -in @('/api/plant-diseases', '/api/admin/plant-diseases')) {
        $relationshipAction = if ($method -eq 'POST') { 'create' } else { 'list' }
    } elseif ($route -eq '/api/admin/plant-diseases/{id:guid}/availability') {
        $relationshipAction = 'availability'
    } elseif ($route -eq '/api/admin/medicines/{id:guid}/uses/{plantDiseaseId:guid}') {
        $relationshipAction = if ($method -eq 'DELETE') { 'remove-use' } else { 'assign-use' }
    }
    if ($relationshipAction) {
        $active = if ($variant -eq 'verify-disabled-link' -or ($relationshipAction -eq 'availability' -and $variant -ne 'restore-link')) { 'false' } else { 'true' }
        $lines.Add("const relationshipAction = '$relationshipAction'; const relationshipActive = $active;")
        foreach ($line in [System.IO.File]::ReadAllLines((Join-Path $PSScriptRoot 'scripts/relationship.js'))) { $lines.Add($line) }
    }
    $updatedResources = @{
        '/api/plants/{id:guid}' = 'plant'
        '/api/diseases/{id:guid}' = 'disease'
        '/api/admin/medicines/{id:guid}' = 'medicine'
        '/api/admin/knowledge-documents/{id:guid}' = 'knowledge'
    }
    if ($updatedResources.ContainsKey($route) -and ($method -eq 'PUT' -or $variant -eq 'verify-updated')) {
        $lines.Add("const updatedResource = '$($updatedResources[$route])';")
        foreach ($line in [System.IO.File]::ReadAllLines((Join-Path $PSScriptRoot 'scripts/updated-resource.js'))) { $lines.Add($line) }
    }
    $coreAdminAuth = $variant -eq 'admin' -and $route -in @('/api/auth/login', '/api/auth/two-factor/login')
    if ($coreAdminAuth) {
        $lines.Add("function abandonProvisionalRun() {")
        $lines.Add("  const run = String(pm.variables.get('fixtureRunId') || '').trim();")
        $lines.Add("  clearVar('fixtureRunId');")
        $lines.Add("  if (String(pm.variables.get('lastAbortedRunId') || '').trim() === run) clearVar('lastAbortedRunId');")
        $lines.Add("  clearVar('adminTwoFactorLoginChallengeId');")
        $lines.Add("  clearVar('verificationCode');")
        $lines.Add("  haltSequence();")
        $lines.Add("}")
    }
    # Missing IDs are contract failures, not successful creates with optional state capture.
    $createdRoutes = @('/api/plants', '/api/diseases', '/api/admin/medicines', '/api/admin/knowledge-documents', '/api/agricultural-profiles', '/api/admin/plant-diseases')
    $sessionRoutes = @('/api/auth/register', '/api/auth/login', '/api/auth/two-factor/login')
    if ($method -eq 'POST' -and ($route -in $createdRoutes -or $route -in $sessionRoutes)) {
        $idExpression = if ($route -in $sessionRoutes) { 'responseBody && responseBody.user && responseBody.user.id' } else { 'responseBody && responseBody.id' }
        $successCode = if ($route -in $sessionRoutes -or $route -eq '/api/admin/plant-diseases') { 200 } else { 201 }
        $lines.Add("if (pm.response.code === $successCode) {")
        $lines.Add("  const responseBody = safeJson();")
        $lines.Add("  const responseId = $idExpression;")
        $lines.Add("  const validId = isUsableGuid(responseId);")
        $lines.Add("  pm.test('Success response contains a usable resource/user ID', function () { pm.expect(validId).to.eql(true); });")
        $lines.Add("  if (!validId) {")
        if ($route -eq '/api/agricultural-profiles') {
            $lines.Add("    saveVar('ownerResourceCreationUncertainRunId', pm.variables.get('fixtureRunId'));")
        }
        if ($coreAdminAuth) { $lines.Add("    abandonProvisionalRun();") }
        else { $lines.Add("    markRunAborted();") }
        $lines.Add("    return;")
        $lines.Add("  }")
        $lines.Add("}")
    }
    if ($variant -in @('standalone', 'standalone-relogin') -or $route -in @(
        '/api/auth/two-factor/setup', '/api/auth/two-factor/setup/resend', '/api/auth/two-factor/setup/verify',
        '/api/users/change-password/code', '/api/users/change-password/code/resend', '/api/users/change-password',
        '/api/auth/forgot-password', '/api/auth/reset-password/verify', '/api/auth/reset-password'
    )) {
        $lines.Add("if (pm.response.code < 200 || pm.response.code >= 300) { if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest(null); } }")
    }

    # Share the recovery algorithm across all resource types to keep failure accounting consistent.
    if ($variant.StartsWith('sweep-')) {
        $lines.Add("const sweepKind = '$variant';")
        foreach ($file in @('admin-session.js', 'recovery-owner.js')) {
            foreach ($line in [System.IO.File]::ReadAllLines((Join-Path $PSScriptRoot "scripts/$file"))) { $lines.Add($line) }
        }
        foreach ($line in [System.IO.File]::ReadAllLines((Join-Path $PSScriptRoot 'scripts/orphan-sweep.js'))) {
            $lines.Add($line)
        }
        return @($lines)
    }

    # Verify-deleted / verify-hidden / verify-inactive / verify-deactivated GET checks:
    if ($variant -eq 'verify-inactive-admin') {
        $idVar = if ($route -eq '/api/plants/{id:guid}') { 'plantId' } elseif ($route -eq '/api/diseases/{id:guid}') { 'diseaseId' } else { 'medicineId' }
        $lines.Add("pm.test('Soft-deleted resource remains visible to Admin with isActive === false', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.id).to.eql(pm.variables.get('$idVar'));")
        $lines.Add("  pm.expect(json && json.isActive).to.eql(false);")
        if ($route -eq '/api/admin/medicines/{id:guid}') {
            $lines.Add("  pm.expect(json && json.isPublic).to.eql(false);")
        }
        $lines.Add("});")
        return @($lines)
    }
    if ($variant -eq 'verify-deactivated-admin') {
        $lines.Add("pm.test('Deactivated knowledge document remains visible to Admin with isActive === false and isPublic === false (no hard-delete API)', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.id).to.eql(pm.variables.get('knowledgeDocumentId'));")
        $lines.Add("  pm.expect(json && json.isActive).to.eql(false);")
        $lines.Add("  pm.expect(json && json.isPublic).to.eql(false);")
        $lines.Add("});")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json && json.id === pm.variables.get('knowledgeDocumentId') && json.isActive === false && json.isPublic === false) { clearVar('knowledgeDocumentId'); }")
        return @($lines)
    }
    if ($variant -eq 'verify-deleted-admin') {
        $lines.Add("pm.test('Permanently deleted resource returns 404 even for Admin', function () { pm.expect(pm.response.code).to.eql(404); });")
        if ($route -eq '/api/admin/medicines/{id:guid}') {
            $lines.Add("if (pm.response.code === 404) { clearVar('medicineId'); }")
        }
        elseif ($route -eq '/api/diseases/{id:guid}') {
            $lines.Add("if (pm.response.code === 404) { clearVar('diseaseId'); }")
        }
        elseif ($route -eq '/api/plants/{id:guid}') {
            $lines.Add("if (pm.response.code === 404) {")
            $lines.Add("  clearVar('plantId'); clearVar('catalogItemId'); clearVar('plantDiseaseId');")
            $lines.Add("}")
            $lines.Add("if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest(null); }")
        }
        return @($lines)
    }
    if ($variant -eq 'verify-hidden-public') {
        $lines.Add("pm.test('Deactivated resource is hidden from public (404)', function () { pm.expect(pm.response.code).to.eql(404); });")
        return @($lines)
    }
    if ($variant -in @('verify-deleted', 'verify-deleted-guest-saved')) {
        $lines.Add("pm.test('Deleted resource is no longer readable (404)', function () { pm.expect(pm.response.code).to.eql(404); });")
        if ($route -eq '/api/predictions/{id:guid}' -and $variant -eq 'verify-deleted-guest-saved') {
            $lines.Add("if (pm.response.code === 404) { saveVar('guestSavedPredictionCleanupDoneRunId', pm.variables.get('fixtureRunId')); clearVar('guestSavedPredictionId'); clearVar('guestSavedPredictionImageId'); clearVar('guestSavedAdminImageId'); }")
        }
        elseif ($route -eq '/api/predictions/{id:guid}') {
            $lines.Add("if (pm.response.code === 404) { saveVar('predictionCleanupDoneRunId', pm.variables.get('fixtureRunId')); clearVar('predictionId'); clearVar('predictionImageId'); clearVar('adminImageId'); }")
        }
        elseif ($route -eq '/api/agricultural-profiles/{id:guid}') {
            $lines.Add("if (pm.response.code === 404) { saveVar('profileCleanupDoneRunId', pm.variables.get('fixtureRunId')); clearVar('agriculturalProfileId'); }")
        }
        return @($lines)
    }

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
        $lines.Add("if (pm.response.code === 200) {")
        $lines.Add("  const hasToken = Boolean(json && typeof json.token === 'string' && json.token.trim().length > 0);")
        $lines.Add("  const user = json && json.user;")
        $lines.Add("  const userIdentityVerified = Boolean(user && isUsableGuid(user.id) && user.email === pm.variables.get('login_email') && user.role === 'User');")
        $lines.Add("  pm.test('Register returns non-empty token', function () { pm.expect(hasToken).to.eql(true); });")
        $lines.Add("  pm.test('Register returns the requested fixture user identity', function () { pm.expect(userIdentityVerified).to.eql(true); });")
        $lines.Add("  if (hasToken && userIdentityVerified) {")
        $lines.Add("    saveVar('auth_token', json.token);")
        $lines.Add("    saveVar('userSessionRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("    saveVar('userId', user.id);")
        $lines.Add("    saveVar('targetUserId', user.id);")
        $lines.Add("    saveVar('targetUserRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("  } else {")
        $lines.Add("    markRunAborted(false);")
        $lines.Add("  }")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/auth/login' -and $variant -in @('admin', 'admin-sweep')) {
        $lines.Add("saveVar('adminLoginLastStatus', String(pm.response.code));")
        $lines.Add("pm.test('Admin login returns 200 or 202 (2FA)', function () { pm.expect(pm.response.code).to.be.oneOf([200, 202]); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200) {")
        $lines.Add("  const hasToken = Boolean(json && typeof json.token === 'string' && json.token.trim().length > 0);")
        $lines.Add("  pm.test('Admin login returns non-empty token', function () { pm.expect(hasToken).to.eql(true); });")
        $lines.Add("  pm.test('Logged-in account has Admin role', function () { pm.expect(json && json.user && json.user.role).to.eql('Admin'); });")
        $lines.Add("  if (hasToken && json.user && json.user.role === 'Admin') {")
        $lines.Add("    saveVar('admin_auth_token', json.token);")
        $lines.Add("    saveVar('adminSessionRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("    if (json.user.id) saveVar('adminUserId', json.user.id);")
        if ($nextOn200) {
            $lines.Add("    if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest('$nextOn200'); }")
        }
        $lines.Add("  } else {")
        if ($variant -eq 'admin') { $lines.Add("    abandonProvisionalRun();") }
        else { $lines.Add("    haltSequence();") }
        $lines.Add("  }")
        $lines.Add("} else if (pm.response.code === 202) {")
        $lines.Add("  const hasChallenge = Boolean(json && isUsableGuid(json.challengeId));")
        $lines.Add("  pm.test('Admin 202 returns challengeId', function () { pm.expect(hasChallenge).to.eql(true); });")
        $lines.Add("  if (hasChallenge) {")
        $lines.Add("    saveVar('adminTwoFactorLoginChallengeId', json.challengeId);")
        $lines.Add("    clearVar('verificationCode');")
        $lines.Add("  } else {")
        if ($variant -eq 'admin') { $lines.Add("    abandonProvisionalRun();") }
        else { $lines.Add("    haltSequence();") }
        $lines.Add("  }")
        if ($variant -eq 'admin') {
            $lines.Add("} else {")
            $lines.Add("  abandonProvisionalRun();")
        }
        $lines.Add("}")
    }
    elseif ($route -eq '/api/auth/two-factor/login' -and $variant -in @('admin', 'admin-sweep')) {
        $lines.Add("pm.test('Admin 2FA login returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200) {")
        $lines.Add("  const hasToken = Boolean(json && typeof json.token === 'string' && json.token.trim().length > 0);")
        $lines.Add("  pm.test('Admin 2FA login returns non-empty token', function () { pm.expect(hasToken).to.eql(true); });")
        $lines.Add("  pm.test('2FA account has Admin role', function () { pm.expect(json && json.user && json.user.role).to.eql('Admin'); });")
        $lines.Add("  if (hasToken && json.user && json.user.role === 'Admin') {")
        $lines.Add("    saveVar('admin_auth_token', json.token);")
        $lines.Add("    saveVar('adminSessionRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("    if (json.user.id) saveVar('adminUserId', json.user.id);")
        $lines.Add("    clearVar('adminTwoFactorLoginChallengeId');")
        $lines.Add("    clearVar('verificationCode');")
        $lines.Add("  } else {")
        if ($coreAdminAuth) { $lines.Add("  abandonProvisionalRun();") }
        $lines.Add("    clearVar('adminTwoFactorLoginChallengeId');")
        $lines.Add("    clearVar('verificationCode');")
        $lines.Add("    if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest(null); }")
        $lines.Add("  }")
        $lines.Add("} else {")
        if ($coreAdminAuth) { $lines.Add("  abandonProvisionalRun();") }
        $lines.Add("  clearVar('adminTwoFactorLoginChallengeId');")
        $lines.Add("  clearVar('verificationCode');")
        $lines.Add("  if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest(null); }")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/auth/two-factor/login') {
        $lines.Add("pm.test('User 2FA login returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200) {")
        $lines.Add("  const hasToken = Boolean(json && typeof json.token === 'string' && json.token.trim().length > 0);")
        $lines.Add("  pm.test('User 2FA login returns non-empty token', function () { pm.expect(hasToken).to.eql(true); });")
        $lines.Add("  const identityVerified = Boolean(json && json.user && json.user.role === 'User' && json.user.id === pm.variables.get('targetUserId') && json.user.email === pm.variables.get('login_email'));")
        $lines.Add("  pm.test('2FA identifies the registered fixture user', function () { pm.expect(identityVerified).to.eql(true); });")
        $lines.Add("  if (hasToken && identityVerified) {")
        $lines.Add("    const role = json.user && json.user.role;")
        $lines.Add("    if (role === 'Admin') {")
        $lines.Add("      saveVar('admin_auth_token', json.token);")
        $lines.Add("      saveVar('adminSessionRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("      if (json.user && json.user.id) saveVar('adminUserId', json.user.id);")
        $lines.Add("    } else {")
        $lines.Add("      saveVar('auth_token', json.token);")
        $lines.Add("      saveVar('userSessionRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("      if (json.user && json.user.id) saveVar('userId', json.user.id);")
        $lines.Add("      clearVar('userTwoFactorLoginChallengeId');")
        $lines.Add("      clearVar('standaloneResumeTarget');")
        $lines.Add("      clearVar('verificationCode');")
        $lines.Add("    }")
        $lines.Add("  } else {")
        $lines.Add("    clearVar('userTwoFactorLoginChallengeId');")
        $lines.Add("    clearVar('standaloneResumeTarget');")
        $lines.Add("    clearVar('verificationCode');")
        $lines.Add("    if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest(null); }")
        $lines.Add("  }")
        $lines.Add("} else {")
        # A wrong OTP does not consume a live backend challenge; retain the resume target.
        $lines.Add("  clearVar('verificationCode');")
        $lines.Add("  if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest(null); }")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/auth/google') {
        $lines.Add("pm.test('Google login returns 200 or 202 (2FA)', function () { pm.expect(pm.response.code).to.be.oneOf([200, 202]); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200) {")
        $lines.Add("  const hasToken = Boolean(json && typeof json.token === 'string' && json.token.trim().length > 0);")
        $lines.Add("  pm.test('Google login returns non-empty token (without overwriting fixture session)', function () { pm.expect(hasToken).to.eql(true); });")
        $lines.Add("} else if (pm.response.code === 202) {")
        $lines.Add("  const hasChallenge = Boolean(json && isUsableGuid(json.challengeId));")
        $lines.Add("  pm.test('Google login 202 returns challengeId', function () { pm.expect(hasChallenge).to.eql(true); });")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/auth/login') {
        $lines.Add("saveVar('userLoginLastStatus', String(pm.response.code));")
        $lines.Add("pm.test('Login returns 200 or 202 (2FA)', function () { pm.expect(pm.response.code).to.be.oneOf([200, 202]); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200) {")
        $lines.Add("  const hasToken = Boolean(json && typeof json.token === 'string' && json.token.trim().length > 0);")
        $lines.Add("  pm.test('Login returns non-empty token', function () { pm.expect(hasToken).to.eql(true); });")
        $lines.Add("  const identityVerified = Boolean(json && json.user && json.user.role === 'User' && json.user.id === pm.variables.get('targetUserId') && json.user.email === pm.variables.get('login_email'));")
        $lines.Add("  pm.test('Login identifies the registered fixture user', function () { pm.expect(identityVerified).to.eql(true); });")
        $lines.Add("  if (hasToken && identityVerified) {")
        $lines.Add("    const role = json.user && json.user.role;")
        $lines.Add("    if (role === 'Admin') {")
        $lines.Add("      saveVar('admin_auth_token', json.token);")
        $lines.Add("      saveVar('adminSessionRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("      if (json.user && json.user.id) saveVar('adminUserId', json.user.id);")
        $lines.Add("    } else {")
        $lines.Add("      saveVar('auth_token', json.token);")
        $lines.Add("      saveVar('userSessionRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("      if (json.user && json.user.id) saveVar('userId', json.user.id);")
        $lines.Add("      clearVar('userTwoFactorLoginChallengeId');")
        $lines.Add("      clearVar('verificationCode');")
        if ($nextOn200) {
            $lines.Add("      if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest('$nextOn200'); }")
        }
        $lines.Add("    }")
        $lines.Add("  }")
        $lines.Add("  if (!hasToken || !identityVerified) { clearVar('auth_token'); clearVar('userSessionRunId'); markRunAborted(); }")
        $lines.Add("} else if (pm.response.code === 202) {")
        $lines.Add("  const hasChallenge = Boolean(json && isUsableGuid(json.challengeId));")
        $lines.Add("  pm.test('Login 202 returns challengeId', function () { pm.expect(hasChallenge).to.eql(true); });")
        $lines.Add("  if (hasChallenge) {")
        $lines.Add("    saveVar('userTwoFactorLoginChallengeId', json.challengeId);")
        if ($resumeTarget) {
            $lines.Add("    saveVar('standaloneResumeTarget', '$resumeTarget');")
            if ($variant -eq 'standalone-relogin') {
                $lines.Add("    if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest('$resumeTarget'); }")
            }
        }
        $lines.Add("    clearVar('verificationCode');")
        $lines.Add("  } else {")
        $lines.Add("    haltSequence();")
        $lines.Add("  }")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/auth/me') {
        $lines.Add("pm.test('Auth /me returns 200 for logged-in fixture user', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.id).to.eql(pm.variables.get('userId'));")
        $lines.Add("  pm.expect(json && json.email).to.eql(pm.variables.get('login_email'));")
        $lines.Add("});")
        $lines.Add("const me = safeJson();")
        $lines.Add("if (pm.response.code !== 200 || !me || me.id !== pm.variables.get('targetUserId') || me.email !== pm.variables.get('login_email')) { clearVar('auth_token'); clearVar('userSessionRunId'); markRunAborted(); }")
    }
    elseif ($route -eq '/api/auth/logout') {
        $lines.Add("pm.test('Logout returns 204', function () { pm.expect(pm.response.code).to.eql(204); });")
        if ($variant -eq 'standalone') {
            $lines.Add("if (pm.response.code === 204) { clearVar('auth_token'); clearVar('userSessionRunId'); clearVar('standaloneCurrentPassword'); }")
            $lines.Add("pm.execution.setNextRequest(null);")
        } else {
            $lines.Add("if (pm.response.code === 204) { clearVar('auth_token'); clearVar('userSessionRunId'); }")
        }
    }
    elseif ($route -in @('/api/auth/two-factor/setup', '/api/auth/two-factor/setup/resend')) {
        $lines.Add("pm.test('User 2FA setup challenge returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("const challengeVerified = Boolean(json && isUsableGuid(json.challengeId));")
        $lines.Add("pm.test('User 2FA setup response contains a usable challengeId', function () { pm.expect(challengeVerified).to.eql(true); });")
        $lines.Add("if (pm.response.code === 200 && challengeVerified) saveVar('userTwoFactorSetupChallengeId', json.challengeId);")
        if ($route -eq '/api/auth/two-factor/setup') {
            $lines.Add("if (pm.response.code === 200 && challengeVerified) { saveVar('standaloneResumeTarget', 'POST /api/auth/two-factor/setup/verify'); if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest('POST /api/auth/two-factor/setup/verify'); } } else if (pm.response.code === 200) { haltSequence(); }")
        }
    }
    elseif ($route -eq '/api/auth/two-factor/login/resend' -and $variant -eq 'admin') {
        $lines.Add("pm.test('Admin 2FA login resend returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("const challengeVerified = Boolean(json && isUsableGuid(json.challengeId));")
        $lines.Add("pm.test('Admin 2FA resend returns a usable challengeId', function () { pm.expect(challengeVerified).to.eql(true); });")
        $lines.Add("if (pm.response.code === 200 && challengeVerified) saveVar('adminTwoFactorLoginChallengeId', json.challengeId); else if (pm.response.code === 200) haltSequence();")
    }
    elseif ($route -eq '/api/auth/two-factor/login/resend') {
        $lines.Add("pm.test('User 2FA login resend returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("const challengeVerified = Boolean(json && isUsableGuid(json.challengeId));")
        $lines.Add("pm.test('User 2FA resend returns a usable challengeId', function () { pm.expect(challengeVerified).to.eql(true); });")
        $lines.Add("if (pm.response.code === 200 && challengeVerified) saveVar('userTwoFactorLoginChallengeId', json.challengeId); else if (pm.response.code === 200) haltSequence();")
    }
    elseif ($route -in @('/api/users/change-password/code', '/api/users/change-password/code/resend')) {
        $lines.Add("pm.test('Password change code returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("const challengeVerified = Boolean(json && isUsableGuid(json.challengeId));")
        $lines.Add("pm.test('Password change response contains a usable challengeId', function () { pm.expect(challengeVerified).to.eql(true); });")
        $lines.Add("if (pm.response.code === 200 && challengeVerified) saveVar('passwordChangeChallengeId', json.challengeId);")
        if ($route -eq '/api/users/change-password/code') {
            $lines.Add("if (pm.response.code === 200 && challengeVerified) { saveVar('standaloneResumeTarget', 'POST /api/users/change-password'); if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest('POST /api/users/change-password'); } } else if (pm.response.code === 200) { haltSequence(); }")
        }
    }
    elseif ($route -eq '/api/users/set-initial-password') {
        $lines.Add("pm.test('Initial password setup returns 204 No Content', function () { pm.expect(pm.response.code).to.eql(204); });")
    }
    elseif ($route -eq '/api/users/change-password') {
        $lines.Add("pm.test('Password change returns 204 No Content', function () { pm.expect(pm.response.code).to.eql(204); });")
        $lines.Add("if (pm.response.code === 204) {")
        $lines.Add("  clearVar('auth_token');")
        $lines.Add("  clearVar('userSessionRunId');")
        $lines.Add("  clearVar('verificationCode');")
        $lines.Add("  const nextPwd = pm.variables.get('new_password');")
        $lines.Add("  if (nextPwd) saveVar('standaloneCurrentPassword', nextPwd);")
        $lines.Add("}")
    }
    elseif ($method -eq 'GET' -and $route -eq '/api/users/account-deletion') {
        $lines.Add("pm.test('Account deletion capability returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("pm.test('Account deletion capability returns available boolean', function () { pm.expect(json && typeof json.available === 'boolean').to.eql(true); });")
    }
    elseif ($route -eq '/api/users/account-deletion/code') {
        $lines.Add("pm.test('Account deletion code returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("const verified = Boolean(json && isUsableGuid(json.requestId) && isUsableGuid(json.challengeId) && typeof json.statusToken === 'string' && json.statusToken.trim().length > 0);")
        $lines.Add("pm.test('Account deletion code response contains requestId, challengeId, and statusToken', function () { pm.expect(verified).to.eql(true); });")
        $lines.Add("if (pm.response.code === 200 && verified) { saveVar('accountDeletionRequestId', json.requestId); saveVar('accountDeletionChallengeId', json.challengeId); saveVar('accountDeletionStatusToken', json.statusToken); }")
    }
    elseif ($route -eq '/api/users/account-deletion/code/resend') {
        $lines.Add("pm.test('Account deletion code resend returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("const challengeVerified = Boolean(json && isUsableGuid(json.challengeId));")
        $lines.Add("pm.test('Account deletion resend returns a usable challengeId', function () { pm.expect(challengeVerified).to.eql(true); });")
        $lines.Add("if (pm.response.code === 200 && challengeVerified) saveVar('accountDeletionChallengeId', json.challengeId);")
    }
    elseif ($method -eq 'POST' -and $route -eq '/api/users/account-deletion') {
        $lines.Add("pm.test('Account deletion confirmation returns 204 No Content', function () { pm.expect(pm.response.code).to.eql(204); });")
        $lines.Add("if (pm.response.code === 204) { clearVar('auth_token'); clearVar('userSessionRunId'); clearVar('verificationCode'); }")
    }
    elseif ($method -eq 'GET' -and $route -eq '/api/users/account-deletion/{requestId:guid}') {
        $lines.Add("pm.test('Account deletion status returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("pm.test('Account deletion status contains non-empty state', function () { pm.expect(Boolean(json && typeof json.state === 'string' && json.state.trim().length > 0)).to.eql(true); });")
    }
    elseif ($route -eq '/api/auth/reset-password') {
        $lines.Add("pm.test('Password reset returns 204 No Content', function () { pm.expect(pm.response.code).to.eql(204); });")
        $lines.Add("if (pm.response.code === 204) {")
        $lines.Add("  clearVar('auth_token');")
        $lines.Add("  clearVar('userSessionRunId');")
        $lines.Add("  clearVar('verificationCode');")
        $lines.Add("  const rstPwd = pm.variables.get('reset_password');")
        $lines.Add("  if (rstPwd) saveVar('standaloneCurrentPassword', rstPwd);")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/admin/users/{id:guid}/role' -and $variant -eq 'revert-role') {
        $lines.Add("pm.test('Revert user role returns 200 with role User', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.role).to.eql('User');")
        $lines.Add("});")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json && json.role === 'User' && String(pm.variables.get('targetUserDeactivatedRunId') || '') === String(pm.variables.get('fixtureRunId') || '')) {")
        $lines.Add("  clearVar('targetUserId');")
        $lines.Add("  clearVar('targetUserRunId');")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/admin/users/{id:guid}/role') {
        $lines.Add("pm.test('Change user role returns 200 with role Admin', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.role).to.eql('Admin');")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/admin/users/{id:guid}/status') {
        $lines.Add("pm.test('Deactivate user returns 200 with isActive === false', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.id).to.eql(pm.variables.get('targetUserId'));")
        $lines.Add("  pm.expect(json && json.isActive).to.eql(false);")
        $lines.Add("});")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json && json.id === pm.variables.get('targetUserId') && json.isActive === false) {")
        $lines.Add("  const run = String(pm.variables.get('fixtureRunId') || '').trim();")
        $lines.Add("  saveVar('targetUserDeactivatedRunId', run);")
        $lines.Add("  let ownerProofs = {}; try { const raw = pm.variables.get('recoveryOwnerCleaned'); const parsed = raw ? JSON.parse(raw) : {}; if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ownerProofs = parsed; } catch (_) { ownerProofs = {}; }")
        $lines.Add("  ownerProofs[String(pm.variables.get('targetUserId') || '').trim()] = run;")
        $lines.Add("  saveVar('recoveryOwnerCleaned', JSON.stringify(ownerProofs));")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/users/profile' -and $method -eq 'PUT') {
        $lines.Add("pm.test('Update profile returns 200 with updated fullName', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.fullName).to.eql(pm.variables.get('userUpdatedFullName'));")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/users/profile' -and $method -eq 'GET' -and $variant -eq 'verify-updated') {
        $lines.Add("pm.test('Profile reflects updated fullName', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.fullName).to.eql(pm.variables.get('userUpdatedFullName'));")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/users/avatar' -and $method -eq 'POST') {
        $lines.Add("pm.test('Upload avatar returns 200 with avatarUrl', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(Boolean(json && typeof json.avatarUrl === 'string' && json.avatarUrl.startsWith('/api/users/avatar/'))).to.eql(true);")
        $lines.Add("});")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json && typeof json.avatarUrl === 'string' && json.avatarUrl.startsWith('/api/users/avatar/')) {")
        $lines.Add("  saveVar('avatarKey', json.avatarUrl.replace(/^\/api\/users\/avatar\//, ''));")
        $lines.Add("}")
    }
    elseif ($route -in @('/api/admin/users/{id:guid}/warnings', '/api/admin/images/{id:guid}/warnings')) {
        $lines.Add("pm.test('Warning returns 204 No Content', function () { pm.expect(pm.response.code).to.eql(204); });")
        $lines.Add("if (pm.response.code === 204) { saveVar('warningSentRunId', pm.variables.get('fixtureRunId')); }")
    }
    elseif ($route -eq '/api/users/notifications' -and $method -eq 'GET') {
        $lines.Add("pm.test('Notifications list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("clearVar('notificationId');")
        $lines.Add("clearVar('notificationRunId');")
        $lines.Add("const json = safeJson();")
        $lines.Add("const marker = String(pm.variables.get('warningMessageMarker') || '').trim();")
        $lines.Add("const runId = String(pm.variables.get('fixtureRunId') || '').trim();")
        $lines.Add("if (pm.response.code === 200 && json && Array.isArray(json.items) && marker && runId) {")
        $lines.Add("  const match = json.items.find(n => n && n.message === marker);")
        $lines.Add("  if (match && match.id) {")
        $lines.Add("    saveVar('notificationId', match.id);")
        $lines.Add("    saveVar('notificationRunId', runId);")
        $lines.Add("  }")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/plants' -and $method -eq 'GET') {
        $lines.Add("pm.test('Plants list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200) { pm.test('Plants response is an array', function () { pm.expect(Array.isArray(json)).to.eql(true); }); }")
    }
    elseif ($route -eq '/api/plants' -and $method -eq 'POST') {
        $lines.Add("pm.test('Create plant returns 201 with expected name', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(201);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.name).to.eql(pm.variables.get('plantFixtureName'));")
        $lines.Add("});")
        $lines.Add("const json = safeJson();")
        $lines.Add("const identityVerified = Boolean(json && json.name === pm.variables.get('plantFixtureName'));")
        $lines.Add("if (pm.response.code === 201 && identityVerified && isUsableGuid(json && json.id)) {")
        $lines.Add("  saveVar('plantId', json.id);")
        $lines.Add("  saveVar('catalogKind', 'plants');")
        $lines.Add("  saveVar('catalogItemId', json.id);")
        $lines.Add("} else {")
        $lines.Add("  markRunAborted();")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/plants/{id:guid}' -and $method -eq 'GET' -and $variant -eq 'verify-updated') {
        $lines.Add("pm.test('Plant reflects updated values', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.name).to.eql(pm.variables.get('plantUpdatedName'));")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/plants/{id:guid}' -and $method -eq 'GET') {
        $lines.Add("pm.test('Plant read returns created plant', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.name).to.eql(pm.variables.get('plantFixtureName'));")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/plants/{id:guid}' -and $method -eq 'PUT') {
        $lines.Add("pm.test('Update plant returns 200 with updated name', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.name).to.eql(pm.variables.get('plantUpdatedName'));")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/diseases' -and $method -eq 'GET') {
        $lines.Add("pm.test('Diseases list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200) { pm.test('Diseases response is an array', function () { pm.expect(Array.isArray(json)).to.eql(true); }); }")
    }
    elseif ($route -eq '/api/diseases' -and $method -eq 'POST') {
        $lines.Add("pm.test('Create disease returns 201 with expected name', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(201);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.name).to.eql(pm.variables.get('diseaseFixtureName'));")
        $lines.Add("});")
        $lines.Add("const json = safeJson();")
        $lines.Add("const identityVerified = Boolean(json && json.name === pm.variables.get('diseaseFixtureName'));")
        $lines.Add("if (pm.response.code === 201 && identityVerified && isUsableGuid(json && json.id)) { saveVar('diseaseId', json.id); } else { markRunAborted(); }")
    }
    elseif ($route -eq '/api/diseases/{id:guid}' -and $method -eq 'GET' -and $variant -eq 'verify-updated') {
        $lines.Add("pm.test('Disease reflects updated values', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.name).to.eql(pm.variables.get('diseaseUpdatedName'));")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/diseases/{id:guid}' -and $method -eq 'GET') {
        $lines.Add("pm.test('Disease read returns created disease', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.name).to.eql(pm.variables.get('diseaseFixtureName'));")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/diseases/{id:guid}' -and $method -eq 'PUT') {
        $lines.Add("pm.test('Update disease returns 200 with updated name', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.name).to.eql(pm.variables.get('diseaseUpdatedName'));")
        $lines.Add("});")
    }
    elseif ($route -in @('/api/plant-diseases', '/api/admin/plant-diseases') -and $method -eq 'GET') {
        $lines.Add("pm.test('Plant-diseases list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("pm.test('Has items array', function () { pm.expect(json !== null && Array.isArray(json.items)).to.eql(true); });")
    }
    elseif ($route -eq '/api/admin/plant-diseases' -and $method -eq 'POST') {
        $lines.Add("pm.test('Link plant-disease returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json && json.id && relationshipCreationVerified) { saveVar('plantDiseaseId', json.id); }")
    }
    elseif ($route -eq '/api/agricultural-profiles' -and $method -eq 'GET') {
        $lines.Add("pm.test('Agricultural profiles list returns 200 with created fixture', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(Array.isArray(json)).to.eql(true);")
        $lines.Add("  const pid = pm.variables.get('agriculturalProfileId');")
        $lines.Add("  if (pid) pm.expect(json.some(p => p && p.id === pid)).to.eql(true);")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/agricultural-profiles' -and $method -eq 'POST') {
        $lines.Add("pm.test('Create agricultural profile returns 201 with initial values', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(201);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.name).to.eql(pm.variables.get('profileFixtureName'));")
        $lines.Add("});")
        $lines.Add("const json = safeJson();")
        $lines.Add("const profileIdValid = Boolean(json && typeof json.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(json.id) && json.id !== '00000000-0000-0000-0000-000000000000');")
        $lines.Add("if (pm.response.code === 201 && profileIdValid && json.name === pm.variables.get('profileFixtureName')) {")
        $lines.Add("  saveVar('agriculturalProfileId', json.id);")
        $lines.Add("  saveVar('agriculturalProfileRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("  clearVar('ownerResourceCreationUncertainRunId');")
        $lines.Add("} else {")
        $lines.Add("  saveVar('ownerResourceCreationUncertainRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("  if (!pm.variables.get('lastAbortedRunId')) saveVar('lastAbortedRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("  if (pm.execution && typeof pm.execution.setNextRequest === 'function') pm.execution.setNextRequest(null);")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/agricultural-profiles/{id:guid}' -and $method -eq 'GET' -and $variant -eq 'verify-updated') {
        $lines.Add("pm.test('Agricultural profile read confirms updated values persisted', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.id).to.eql(pm.variables.get('agriculturalProfileId'));")
        $lines.Add("  pm.expect(json && json.name).to.eql(pm.variables.get('profileUpdatedName'));")
        $lines.Add("  pm.expect(json && json.description).to.eql('Updated profile for run ' + pm.variables.get('fixtureRunId'));")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/agricultural-profiles/{id:guid}' -and $method -eq 'GET') {
        $lines.Add("pm.test('Agricultural profile read returns initial values', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.id).to.eql(pm.variables.get('agriculturalProfileId'));")
        $lines.Add("  pm.expect(json && json.name).to.eql(pm.variables.get('profileFixtureName'));")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/agricultural-profiles/{id:guid}' -and $method -eq 'PUT') {
        $lines.Add("pm.test('Update agricultural profile returns 200 with changed values', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.name).to.eql(pm.variables.get('profileUpdatedName'));")
        $lines.Add("  pm.expect(json && json.description).to.eql('Updated profile for run ' + pm.variables.get('fixtureRunId'));")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/predictions' -and $method -eq 'POST' -and $variant -eq 'guest') {
        $lines.Add("pm.test('Guest prediction returns 200 with non-empty guestToken', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(Boolean(json && typeof json.guestToken === 'string' && json.guestToken.trim().length > 0)).to.eql(true);")
        $lines.Add("});")
        $lines.Add("const json = safeJson();")
        $lines.Add("if (pm.response.code === 200 && json && typeof json.guestToken === 'string' && json.guestToken.trim().length > 0) { saveVar('guestToken', json.guestToken); }")
    }
    elseif ($route -eq '/api/predictions/guest/save' -and $method -eq 'POST') {
        $lines.Add("pm.test('Saved guest prediction returns 201 with id and image', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(201);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(Boolean(json && json.id && Array.isArray(json.images) && json.images.length > 0 && json.images[0].id)).to.eql(true);")
        $lines.Add("});")
        $lines.Add("const json = safeJson();")
        $lines.Add("const predictionIdValid = Boolean(json && typeof json.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(json.id) && json.id !== '00000000-0000-0000-0000-000000000000');")
        $lines.Add("const predictionImageValid = Boolean(json && Array.isArray(json.images) && json.images.length > 0 && json.images[0] && typeof json.images[0].id === 'string' && json.images[0].id.trim().length > 0);")
        $lines.Add("if (pm.response.code === 201 && predictionIdValid && predictionImageValid) {")
        $lines.Add("  saveVar('guestSavedPredictionId', json.id);")
        $lines.Add("  saveVar('guestSavedPredictionRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("  clearVar('ownerResourceCreationUncertainRunId');")
        $lines.Add("  if (Array.isArray(json.images) && json.images.length > 0) {")
        $lines.Add("    saveVar('guestSavedPredictionImageId', json.images[0].id);")
        $lines.Add("    saveVar('guestSavedAdminImageId', json.images[0].id);")
        $lines.Add("  }")
        $lines.Add("} else {")
        $lines.Add("  saveVar('ownerResourceCreationUncertainRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("  markRunAborted();")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/predictions' -and $method -eq 'POST') {
        $lines.Add("pm.test('Saved prediction returns 201 with id and image', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(201);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(Boolean(json && json.id && Array.isArray(json.images) && json.images.length > 0 && json.images[0].id)).to.eql(true);")
        $lines.Add("});")
        $lines.Add("const json = safeJson();")
        $lines.Add("const predictionIdValid = Boolean(json && typeof json.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(json.id) && json.id !== '00000000-0000-0000-0000-000000000000');")
        $lines.Add("const predictionImageValid = Boolean(json && Array.isArray(json.images) && json.images.length > 0 && json.images[0] && typeof json.images[0].id === 'string' && json.images[0].id.trim().length > 0);")
        $lines.Add("if (pm.response.code === 201 && predictionIdValid && predictionImageValid) {")
        $lines.Add("  saveVar('predictionId', json.id);")
        $lines.Add("  saveVar('predictionRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("  clearVar('ownerResourceCreationUncertainRunId');")
        $lines.Add("  if (Array.isArray(json.images) && json.images.length > 0) {")
        $lines.Add("    saveVar('predictionImageId', json.images[0].id);")
        $lines.Add("    saveVar('adminImageId', json.images[0].id);")
        $lines.Add("  }")
        $lines.Add("} else {")
        $lines.Add("  saveVar('ownerResourceCreationUncertainRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("  if (!pm.variables.get('lastAbortedRunId')) saveVar('lastAbortedRunId', pm.variables.get('fixtureRunId'));")
        $lines.Add("  if (pm.execution && typeof pm.execution.setNextRequest === 'function') pm.execution.setNextRequest(null);")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/predictions' -and $method -eq 'GET') {
        $lines.Add("pm.test('Prediction history returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("pm.test('Has items array', function () { pm.expect(json !== null && Array.isArray(json.items)).to.eql(true); });")
    }
    elseif ($route -eq '/api/admin/users' -and $method -eq 'GET') {
        $lines.Add("pm.test('Admin users list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("pm.test('Has items array', function () { pm.expect(json !== null && Array.isArray(json.items)).to.eql(true); });")
    }
    elseif ($route -eq '/api/admin/images' -and $method -eq 'GET') {
        $lines.Add("pm.test('Admin images list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("pm.test('Has items array', function () { pm.expect(json !== null && Array.isArray(json.items)).to.eql(true); });")
    }
    elseif ($route -in @('/api/medicines', '/api/admin/medicines') -and $method -eq 'GET') {
        $lines.Add("pm.test('Medicines list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("pm.test('Has items array', function () { pm.expect(json !== null && Array.isArray(json.items)).to.eql(true); });")
    }
    elseif ($route -eq '/api/admin/medicines' -and $method -eq 'POST') {
        $lines.Add("pm.test('Create medicine returns 201 with initial name', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(201);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.productName).to.eql(pm.variables.get('medicineFixtureName'));")
        $lines.Add("});")
        $lines.Add("const json = safeJson();")
        $lines.Add("const identityVerified = Boolean(json && json.productName === pm.variables.get('medicineFixtureName'));")
        $lines.Add("if (pm.response.code === 201 && identityVerified && isUsableGuid(json && json.id)) { saveVar('medicineId', json.id); } else { markRunAborted(); }")
    }
    elseif ($route -eq '/api/admin/medicines/{id:guid}' -and $method -eq 'GET' -and $variant -eq 'verify-updated') {
        $lines.Add("pm.test('Medicine read confirms updated values persisted', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.productName).to.eql(pm.variables.get('medicineUpdatedName'));")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/admin/medicines/{id:guid}' -and $method -eq 'PUT') {
        $lines.Add("pm.test('Update medicine returns 200 with updated name', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.productName).to.eql(pm.variables.get('medicineUpdatedName'));")
        $lines.Add("});")
    }
    elseif ($route -in @('/api/knowledge-documents', '/api/admin/knowledge-documents') -and $method -eq 'GET') {
        $lines.Add("pm.test('Knowledge documents list returns 200', function () { pm.expect(pm.response.code).to.eql(200); });")
        $lines.Add("const json = safeJson();")
        $lines.Add("pm.test('Has items array', function () { pm.expect(json !== null && Array.isArray(json.items)).to.eql(true); });")
    }
    elseif ($route -eq '/api/admin/knowledge-documents' -and $method -eq 'POST') {
        $lines.Add("pm.test('Create knowledge document returns 201 with initial title', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(201);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.title).to.eql(pm.variables.get('knowledgeDocTitle'));")
        $lines.Add("});")
        $lines.Add("const json = safeJson();")
        $lines.Add("const identityVerified = Boolean(json && json.title === pm.variables.get('knowledgeDocTitle'));")
        $lines.Add("if (pm.response.code === 201 && identityVerified && isUsableGuid(json && json.id)) { saveVar('knowledgeDocumentId', json.id); } else { markRunAborted(); }")
    }
    elseif ($route -eq '/api/admin/knowledge-documents/{id:guid}' -and $method -eq 'GET' -and $variant -eq 'verify-updated') {
        $lines.Add("pm.test('Knowledge document read confirms updated title persisted', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.title).to.eql(pm.variables.get('knowledgeDocUpdatedTitle'));")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/admin/knowledge-documents/{id:guid}' -and $method -eq 'PUT') {
        $lines.Add("pm.test('Update knowledge document returns 200 with updated title', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.title).to.eql(pm.variables.get('knowledgeDocUpdatedTitle'));")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/medicines/{id:guid}' -and $method -eq 'GET') {
        $lines.Add("pm.test('Public medicine read returns 200 with published fixture', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.id).to.eql(pm.variables.get('medicineId'));")
        $lines.Add("  pm.expect(json && json.productName).to.eql(pm.variables.get('medicineUpdatedName'));")
        $lines.Add("  pm.expect(json && json.isPublic).to.eql(true);")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/knowledge-documents/{id:guid}' -and $method -eq 'GET') {
        $lines.Add("pm.test('Public knowledge document read returns 200 with published fixture', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.id).to.eql(pm.variables.get('knowledgeDocumentId'));")
        $lines.Add("  pm.expect(json && json.title).to.eql(pm.variables.get('knowledgeDocUpdatedTitle'));")
        $lines.Add("  pm.expect(json && json.isPublic).to.eql(true);")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/admin/diseases/{id:guid}/approval' -and $method -eq 'PUT') {
        $lines.Add("pm.test('Disease approval returns 200 with isContentApproved === true', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.isContentApproved).to.eql(true);")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/admin/plant-diseases/{id:guid}/availability' -and $method -eq 'PUT') {
        # Exact identity and changed availability are asserted by relationship.js.
    }
    elseif ($route -eq '/api/admin/medicines/{id:guid}/publication' -and $method -eq 'PUT') {
        $lines.Add("pm.test('Medicine publication returns 200 with isPublic === true and isActive === true', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.isPublic).to.eql(true);")
        $lines.Add("  pm.expect(json && json.isActive).to.eql(true);")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/admin/knowledge-documents/{id:guid}/publication' -and $method -eq 'PUT') {
        $lines.Add("pm.test('Knowledge document publication returns 200 with approved/public/active flags true', function () {")
        $lines.Add("  pm.expect(pm.response.code).to.eql(200);")
        $lines.Add("  const json = safeJson();")
        $lines.Add("  pm.expect(json && json.isApproved).to.eql(true);")
        $lines.Add("  pm.expect(json && json.isPublic).to.eql(true);")
        $lines.Add("  pm.expect(json && json.isActive).to.eql(true);")
        $lines.Add("});")
    }
    elseif ($route -eq '/api/users/notifications' -and $method -eq 'DELETE') {
        $lines.Add("pm.test('Request returns 204 No Content', function () { pm.expect(pm.response.code).to.eql(204); });")
        $lines.Add("if (pm.response.code === 204) { clearVar('notificationId'); clearVar('notificationRunId'); }")
        $lines.Add("if (String(pm.variables.get('enable_r2_tests') || '').trim().toLowerCase() !== 'true') {")
        $lines.Add("  if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest('DELETE /api/agricultural-profiles/{{agriculturalProfileId}}'); }")
        $lines.Add("}")
    }
    elseif ($route -eq '/api/auth/forgot-password') {
        $lines.Add("pm.test('Forgot password returns 202 Accepted', function () { pm.expect(pm.response.code).to.eql(202); });")
        $lines.Add("if (pm.response.code === 202) { saveVar('standaloneResumeTarget', 'POST /api/auth/reset-password/verify'); if (pm.execution && typeof pm.execution.setNextRequest === 'function') { pm.execution.setNextRequest('POST /api/auth/reset-password/verify'); } }")
    }
    elseif ($route -eq '/api/auth/two-factor/setup/verify') {
        $lines.Add("pm.test('Setup verification returns 204 No Content', function () { pm.expect(pm.response.code).to.eql(204); });")
        $lines.Add("if (pm.response.code === 204) { clearVar('verificationCode'); clearVar('userTwoFactorSetupChallengeId'); clearVar('standaloneResumeTarget'); }")
    }
    elseif ($route -eq '/api/auth/reset-password/verify') {
        $lines.Add("pm.test('Reset password verification returns 204 No Content', function () { pm.expect(pm.response.code).to.eql(204); });")
        $lines.Add("if (pm.response.code === 204) { saveVar('standaloneResumeTarget', 'POST /api/auth/reset-password'); }")
    }
    elseif ($method -eq 'DELETE' -or $route -in @(
        '/api/users/notifications/{id:guid}/read',
        '/api/users/notifications/read',
        '/api/predictions/{id:guid}/agricultural-profile',
        '/api/admin/users/{id:guid}/logout-all'
    )) {
        $lines.Add("pm.test('Request returns 204 No Content', function () { pm.expect(pm.response.code).to.eql(204); });")
    }
    else {
        $lines.Add("pm.test('Request returns 200 OK', function () { pm.expect(pm.response.code).to.eql(200); });")
    }

    return @($lines)
}

function New-RequestItem([string]$method, [string]$route, [string[]]$cases, [string]$customName = '', [string]$variant = '', [string]$nextOn200 = '', [string]$resumeTarget = '') {
    $converted = Convert-Route $route $variant
    $queryParams = Get-QueryParams $method $route $variant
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
        'initial-password-test' { [ordered]@{ type = 'bearer'; bearer = @([ordered]@{ key = 'token'; value = '{{initial_password_test_token}}'; type = 'string' }) } }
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
                raw = (Format-BodyJson $body)
                options = [ordered]@{ raw = [ordered]@{ language = 'json' } }
            }
        }
    }

    if ($method -eq 'GET' -and $route -eq '/api/users/account-deletion/{requestId:guid}') {
        $headers.Add([ordered]@{ key = 'X-Deletion-Receipt'; value = '{{accountDeletionStatusToken}}' })
    }

    $request.header = @($headers)

    $authNote = switch ($authMode) {
        'noauth' { 'Auth: None (Public / Guest)' }
        'admin'  { 'Auth: Bearer {{admin_auth_token}} (Admin role required, current-run session)' }
        'initial-password-test' { 'Auth: Bearer {{initial_password_test_token}} (Dedicated Google test account session)' }
        default  { 'Auth: Bearer {{auth_token}} (Authenticated user, current-run session)' }
    }
    $caseText = if ($cases.Count -gt 0) { (($cases | ForEach-Object { "- $_" }) -join "`n") } else { '- Helper request' }
    $request.description = "$authNote`n`nMapped API test cases (api_manifest.json):`n$caseText"

    $name = if ($customName) { $customName } else { "$method $converted" }
    $events = [System.Collections.Generic.List[object]]::new()

    $preScript = Get-PreRequestScript $method $route $variant $authMode
    if ($request.body -and $request.body.mode -eq 'raw') {
        $preScript = @($preScript) + [System.IO.File]::ReadAllLines((Join-Path $PSScriptRoot 'scripts/json-body.js'))
    }
    if ($route -eq '/api/auth/login' -and $variant -in @('admin', 'admin-sweep')) {
        $sessionScript = [System.IO.File]::ReadAllLines((Join-Path $PSScriptRoot 'scripts/admin-session.js'))
        $canRetire = "Boolean(pm.variables.get('admin_auth_token') && pm.variables.get('adminSessionRunId') && [pm.variables.get('lastAbortedRunId'), pm.variables.get('teardownCompletedRunId')].filter(Boolean).includes(pm.variables.get('adminSessionRunId')))"
        $preScript = @($sessionScript) + @('function initializeRequest() {') + @($preScript) + @(
            '}',
            "if ($canRetire) retireAdminSession(initializeRequest, function (message) { pm.execution.setNextRequest(null); pm.test('Previous Admin session revoked', function () { pm.expect.fail(message); }); pm.execution.skipRequest(); });",
            'else initializeRequest();'
        )
    }
    if ($null -ne $preScript) {
        $events.Add([ordered]@{
            listen = 'prerequest'
            script = [ordered]@{
                type = 'text/javascript'
                exec = $preScript
            }
        })
    }

    $testScript = Get-TestScript $method $route $variant $nextOn200 $resumeTarget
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

# Repeatable, sequential end-to-end flow (00..09) + isolated standalone OAuth/2FA/password recovery scenarios (10):
# - Register clears BOTH User & Admin sessions and generates unique per-run email & fixture names (repeatable runs on same DB).
# - Every login branches explicitly: 200 skips the 2FA completion step via setNextRequest; 202 runs 2FA completion BEFORE /me or Admin calls.
# - CRUD resources verify Create -> Read -> Update (different payload) -> Read Updated -> Delete -> Read Deleted (404).
$orderedSpecs = @(
    # 00 - Health
    @{ folder='00 - Health'; method='GET'; route='/api/health' },
    @{ folder='00 - Health'; method='GET'; route='/api/health/deps' },

    # 01 - Auth (Admin Session First, then Fixture Register, User Login & 2FA Branching)
    @{ folder='01 - Auth (Sequential Session Setup)'; method='POST'; route='/api/auth/login'; name='POST /api/auth/login (Admin)'; variant='admin'; nextOn200='POST /api/auth/register'; helper=$true },
    @{ folder='01 - Auth (Sequential Session Setup)'; method='POST'; route='/api/auth/two-factor/login'; name='POST /api/auth/two-factor/login (Admin)'; variant='admin'; helper=$true },
    @{ folder='01 - Auth (Sequential Session Setup)'; method='POST'; route='/api/auth/register' },
    @{ folder='01 - Auth (Sequential Session Setup)'; method='POST'; route='/api/auth/login'; name='POST /api/auth/login (User)'; nextOn200='GET /api/auth/me' },
    @{ folder='01 - Auth (Sequential Session Setup)'; method='POST'; route='/api/auth/two-factor/login'; name='POST /api/auth/two-factor/login (User)' },
    @{ folder='01 - Auth (Sequential Session Setup)'; method='GET';  route='/api/auth/me' },
    @{ folder='01 - Auth (Sequential Session Setup)'; method='GET';  route='/api/auth/two-factor' },

    # 02 - Users (Profile — no R2 upload required)
    @{ folder='02 - Users (Profile)'; method='GET';  route='/api/users/profile' },
    @{ folder='02 - Users (Profile)'; method='PUT';  route='/api/users/profile' },
    @{ folder='02 - Users (Profile)'; method='GET';  route='/api/users/profile'; name='GET /api/users/profile (Verify Updated)'; variant='verify-updated'; helper=$true },

    # 03 - Catalog Setup & Read (Plants & Diseases — no R2 upload required)
    @{ folder='03 - Catalog Setup & Read'; method='POST'; route='/api/plants' },
    @{ folder='03 - Catalog Setup & Read'; method='GET';  route='/api/plants' },
    @{ folder='03 - Catalog Setup & Read'; method='GET';  route='/api/plants/{id:guid}' },
    @{ folder='03 - Catalog Setup & Read'; method='PUT';  route='/api/plants/{id:guid}' },
    @{ folder='03 - Catalog Setup & Read'; method='GET';  route='/api/plants/{id:guid}'; name='GET /api/plants/{{plantId}} (Verify Updated)'; variant='verify-updated'; helper=$true },
    @{ folder='03 - Catalog Setup & Read'; method='POST'; route='/api/diseases' },
    @{ folder='03 - Catalog Setup & Read'; method='GET';  route='/api/diseases' },
    @{ folder='03 - Catalog Setup & Read'; method='GET';  route='/api/diseases/{id:guid}' },
    @{ folder='03 - Catalog Setup & Read'; method='PUT';  route='/api/diseases/{id:guid}' },
    @{ folder='03 - Catalog Setup & Read'; method='GET';  route='/api/diseases/{id:guid}'; name='GET /api/diseases/{{diseaseId}} (Verify Updated)'; variant='verify-updated'; helper=$true },
    @{ folder='03 - Catalog Setup & Read'; method='PUT';  route='/api/admin/diseases/{id:guid}/approval' },

    # 04 - Admin Catalog Links, Medicines & Knowledge (Create, Read, Update, Verify & Publish)
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='POST'; route='/api/admin/plant-diseases' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/admin/plant-diseases' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/plant-diseases' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='PUT';  route='/api/admin/plant-diseases/{id:guid}/availability' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET'; route='/api/admin/plant-diseases'; name='GET /api/admin/plant-diseases (Verify Disabled Link)'; variant='verify-disabled-link'; helper=$true },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='PUT'; route='/api/admin/plant-diseases/{id:guid}/availability'; name='PUT /api/admin/plant-diseases/{{plantDiseaseId}}/availability (Restore Link)'; variant='restore-link'; helper=$true },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET'; route='/api/admin/plant-diseases'; name='GET /api/admin/plant-diseases (Verify Restored Link)'; helper=$true },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='POST'; route='/api/admin/medicines' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/admin/medicines' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/admin/medicines/{id:guid}' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='PUT';  route='/api/admin/medicines/{id:guid}' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/admin/medicines/{id:guid}'; name='GET /api/admin/medicines/{{medicineId}} (Verify Updated)'; variant='verify-updated'; helper=$true },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='PUT';  route='/api/admin/medicines/{id:guid}/publication' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='PUT';  route='/api/admin/medicines/{id:guid}/uses/{plantDiseaseId:guid}' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='POST'; route='/api/admin/knowledge-documents' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/admin/knowledge-documents' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/admin/knowledge-documents/{id:guid}' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='PUT';  route='/api/admin/knowledge-documents/{id:guid}' },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='GET';  route='/api/admin/knowledge-documents/{id:guid}'; name='GET /api/admin/knowledge-documents/{{knowledgeDocumentId}} (Verify Updated)'; variant='verify-updated'; helper=$true },
    @{ folder='04 - Admin Catalog Links, Medicines & Knowledge'; method='PUT';  route='/api/admin/knowledge-documents/{id:guid}/publication' },

    # 05 - Knowledge & Medicines (Public)
    @{ folder='05 - Knowledge & Medicines (Public)'; method='GET'; route='/api/medicines' },
    @{ folder='05 - Knowledge & Medicines (Public)'; method='GET'; route='/api/medicines/{id:guid}' },
    @{ folder='05 - Knowledge & Medicines (Public)'; method='GET'; route='/api/knowledge-documents' },
    @{ folder='05 - Knowledge & Medicines (Public)'; method='GET'; route='/api/knowledge-documents/{id:guid}' },

    # 06 - Agricultural Profiles (Create -> Read -> Update with different payload -> Verify Updated)
    @{ folder='06 - Agricultural Profiles'; method='POST'; route='/api/agricultural-profiles' },
    @{ folder='06 - Agricultural Profiles'; method='GET';  route='/api/agricultural-profiles' },
    @{ folder='06 - Agricultural Profiles'; method='GET';  route='/api/agricultural-profiles/{id:guid}' },
    @{ folder='06 - Agricultural Profiles'; method='PUT';  route='/api/agricultural-profiles/{id:guid}' },
    @{ folder='06 - Agricultural Profiles'; method='GET';  route='/api/agricultural-profiles/{id:guid}'; name='GET /api/agricultural-profiles/{{agriculturalProfileId}} (Verify Updated)'; variant='verify-updated'; helper=$true },

    # 07 - Guest Predictions & History (in-memory guest prediction + history read — no R2 upload required)
    @{ folder='07 - Guest Predictions & History'; method='POST'; route='/api/predictions'; name='POST /api/predictions (Guest - No Auth)'; variant='guest'; helper=$true },
    @{ folder='07 - Guest Predictions & History'; method='GET';  route='/api/predictions/guest/image' },
    @{ folder='07 - Guest Predictions & History'; method='GET';  route='/api/predictions' },

    # 08 - Admin Workspace & User Notifications (no R2 upload required)
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/admin/users' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/admin/users/{id:guid}' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/admin/images' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='POST';   route='/api/admin/users/{id:guid}/warnings' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/admin/sessions' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/admin/users/audit-logs' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/admin/audit-logs' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='GET';    route='/api/users/notifications' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='PUT';    route='/api/users/notifications/{id:guid}/read' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='PUT';    route='/api/users/notifications/read' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='DELETE'; route='/api/users/notifications/{id:guid}' },
    @{ folder='08 - Admin Workspace & User Notifications'; method='DELETE'; route='/api/users/notifications' },

    # 09 - Media & Saved Predictions (Requires Real R2; optional folder before Teardown, cleans its own R2 artifacts)
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='POST';   route='/api/users/avatar' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='GET';    route='/api/users/avatar/{*key}' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='PUT';    route='/api/catalog/{kind}/{id:guid}/image' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='GET';    route='/api/catalog/{kind}/{id:guid}/image' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='POST';   route='/api/predictions/guest/save' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='POST';   route='/api/predictions'; name='POST /api/predictions (Authenticated)'; variant='auth' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='GET';    route='/api/predictions/{id:guid}' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='GET';    route='/api/predictions/{id:guid}/images/{imageid:guid}' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='PUT';    route='/api/predictions/{id:guid}/agricultural-profile' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='DELETE'; route='/api/predictions/{id:guid}/agricultural-profile/{profileId:guid}' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='GET';    route='/api/admin/images/{id:guid}/content' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='POST';   route='/api/admin/images/{id:guid}/warnings' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='DELETE'; route='/api/admin/images/{id:guid}' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='GET';    route='/api/admin/images/{id:guid}/content'; name='GET /api/admin/images/{{adminImageId}}/content (Verify Deleted)'; variant='verify-deleted'; helper=$true },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='DELETE'; route='/api/admin/images/{id:guid}'; name='DELETE /api/admin/images/{{guestSavedAdminImageId}} (Guest Saved)'; variant='guest-saved-cleanup'; helper=$true },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='DELETE'; route='/api/predictions/{id:guid}' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='GET';    route='/api/predictions/{id:guid}'; name='GET /api/predictions/{{predictionId}} (Verify Deleted)'; variant='verify-deleted'; helper=$true },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='DELETE'; route='/api/predictions/{id:guid}'; name='DELETE /api/predictions/{{guestSavedPredictionId}} (Guest Saved)'; variant='guest-saved-cleanup'; helper=$true },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='GET';    route='/api/predictions/{id:guid}'; name='GET /api/predictions/{{guestSavedPredictionId}} (Verify Guest Saved Deleted)'; variant='verify-deleted-guest-saved'; helper=$true },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='DELETE'; route='/api/catalog/{kind}/{id:guid}/image' },
    @{ folder='09 - Media & Saved Predictions (Requires Real R2)'; method='GET';    route='/api/catalog/{kind}/{id:guid}/image'; name='GET /api/catalog/{{catalogKind}}/{{catalogItemId}}/image (Verify Deleted)'; variant='verify-deleted'; helper=$true },

    # 10 - Cleanup & Teardown (Delete Profile + Logout + Deactivate User BEFORE Role Test + Permanent Delete Medicine/Disease/Plant + Admin 404 Verify)
    @{ folder='10 - Cleanup & Teardown'; method='DELETE'; route='/api/agricultural-profiles/{id:guid}' },
    @{ folder='10 - Cleanup & Teardown'; method='GET';    route='/api/agricultural-profiles/{id:guid}'; name='GET /api/agricultural-profiles/{{agriculturalProfileId}} (Verify Deleted)'; variant='verify-deleted'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='POST';   route='/api/auth/logout' },
    @{ folder='10 - Cleanup & Teardown'; method='POST';   route='/api/admin/users/{id:guid}/logout-all' },
    @{ folder='10 - Cleanup & Teardown'; method='PUT';    route='/api/admin/users/{id:guid}/status' },
    @{ folder='10 - Cleanup & Teardown'; method='PUT';    route='/api/admin/users/{id:guid}/role' },
    @{ folder='10 - Cleanup & Teardown'; method='PUT';    route='/api/admin/users/{id:guid}/role'; name='PUT /api/admin/users/{{targetUserId}}/role (Revert to User)'; variant='revert-role'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='DELETE'; route='/api/admin/medicines/{id:guid}/uses/{plantDiseaseId:guid}' },
    @{ folder='10 - Cleanup & Teardown'; method='DELETE'; route='/api/admin/medicines/{id:guid}' },
    @{ folder='10 - Cleanup & Teardown'; method='GET';    route='/api/medicines/{id:guid}'; name='GET /api/medicines/{{medicineId}} (Verify Hidden from Public)'; variant='verify-hidden-public'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='GET';    route='/api/admin/medicines/{id:guid}'; name='GET /api/admin/medicines/{{medicineId}} (Verify Inactive as Admin)'; variant='verify-inactive-admin'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='DELETE'; route='/api/admin/catalog/{kind}/{id:guid}'; name='DELETE /api/admin/catalog/medicines/{{medicineId}} (Permanent Delete Medicine)'; variant='permanent-delete-medicine'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='GET';    route='/api/admin/medicines/{id:guid}'; name='GET /api/admin/medicines/{{medicineId}} (Verify Permanently Deleted as Admin)'; variant='verify-deleted-admin'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='DELETE'; route='/api/admin/knowledge-documents/{id:guid}' },
    @{ folder='10 - Cleanup & Teardown'; method='GET';    route='/api/knowledge-documents/{id:guid}'; name='GET /api/knowledge-documents/{{knowledgeDocumentId}} (Verify Hidden from Public)'; variant='verify-hidden-public'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='GET';    route='/api/admin/knowledge-documents/{id:guid}'; name='GET /api/admin/knowledge-documents/{{knowledgeDocumentId}} (Verify Deactivated as Admin)'; variant='verify-deactivated-admin'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='DELETE'; route='/api/diseases/{id:guid}' },
    @{ folder='10 - Cleanup & Teardown'; method='GET';    route='/api/diseases/{id:guid}'; name='GET /api/diseases/{{diseaseId}} (Verify Hidden from Public)'; variant='verify-hidden-public'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='GET';    route='/api/diseases/{id:guid}'; name='GET /api/diseases/{{diseaseId}} (Verify Inactive as Admin)'; variant='verify-inactive-admin'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='DELETE'; route='/api/admin/catalog/{kind}/{id:guid}'; name='DELETE /api/admin/catalog/diseases/{{diseaseId}} (Permanent Delete Disease)'; variant='permanent-delete-disease'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='GET';    route='/api/diseases/{id:guid}'; name='GET /api/diseases/{{diseaseId}} (Verify Permanently Deleted as Admin)'; variant='verify-deleted-admin'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='DELETE'; route='/api/plants/{id:guid}' },
    @{ folder='10 - Cleanup & Teardown'; method='GET';    route='/api/plants/{id:guid}'; name='GET /api/plants/{{plantId}} (Verify Hidden from Public)'; variant='verify-hidden-public'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='GET';    route='/api/plants/{id:guid}'; name='GET /api/plants/{{plantId}} (Verify Inactive as Admin)'; variant='verify-inactive-admin'; helper=$true },
    @{ folder='10 - Cleanup & Teardown'; method='DELETE'; route='/api/admin/catalog/{kind}/{id:guid}' },
    @{ folder='10 - Cleanup & Teardown'; method='GET';    route='/api/plants/{id:guid}'; name='GET /api/plants/{{plantId}} (Verify Permanently Deleted as Admin)'; variant='verify-deleted-admin'; helper=$true },

    # 11 - Orphan Fixture Sweep (Admin Recovery for aborted/crashed runs; supports Admin 2FA, full pagination, sequential user deactivation->demotion, and orphan image cleanup)
    @{ folder='11 - Orphan Fixture Sweep (Admin Recovery)'; method='POST'; route='/api/auth/login'; name='POST /api/auth/login (Admin - Orphan Sweep)'; variant='admin-sweep'; nextOn200='GET /api/admin/medicines (Sweep Orphan Medicines)'; helper=$true },
    @{ folder='11 - Orphan Fixture Sweep (Admin Recovery)'; method='POST'; route='/api/auth/two-factor/login'; name='POST /api/auth/two-factor/login (Admin - Orphan Sweep)'; variant='admin-sweep'; helper=$true },
    @{ folder='11 - Orphan Fixture Sweep (Admin Recovery)'; method='GET';  route='/api/admin/medicines'; name='GET /api/admin/medicines (Sweep Orphan Medicines)'; variant='sweep-medicines'; helper=$true },
    @{ folder='11 - Orphan Fixture Sweep (Admin Recovery)'; method='GET';  route='/api/admin/knowledge-documents'; name='GET /api/admin/knowledge-documents (Sweep Orphan Knowledge Docs)'; variant='sweep-knowledge-docs'; helper=$true },
    @{ folder='11 - Orphan Fixture Sweep (Admin Recovery)'; method='GET';  route='/api/admin/images'; name='GET /api/admin/images (Sweep Orphan Images)'; variant='sweep-images'; helper=$true },
    @{ folder='11 - Orphan Fixture Sweep (Admin Recovery)'; method='GET';  route='/api/diseases'; name='GET /api/diseases (Sweep Orphan Diseases)'; variant='sweep-diseases'; helper=$true },
    @{ folder='11 - Orphan Fixture Sweep (Admin Recovery)'; method='GET';  route='/api/plants'; name='GET /api/plants (Sweep Orphan Plants)'; variant='sweep-plants'; helper=$true },
    @{ folder='11 - Orphan Fixture Sweep (Admin Recovery)'; method='GET';  route='/api/admin/users'; name='GET /api/admin/users (Sweep Orphan Fixture Users)'; variant='sweep-users'; helper=$true },

    # 12 - Standalone Scenarios (Interactive 2FA Setup/Login/Resend [note 30s backend resend cooldown], Password Recovery & Isolated Google OAuth)
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/register'; name='POST /api/auth/register (Standalone Scenario User)'; variant='standalone'; helper=$true },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/two-factor/setup' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/two-factor/setup/resend' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/two-factor/setup/verify' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/login'; name='POST /api/auth/login (User - Trigger 2FA Login)'; variant='standalone-relogin'; nextOn200='POST /api/users/change-password/code'; resumeTarget='POST /api/auth/two-factor/login (User - Complete 2FA Login)'; helper=$true },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/two-factor/login/resend'; name='POST /api/auth/two-factor/login/resend (User)' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/two-factor/login'; name='POST /api/auth/two-factor/login (User - Complete 2FA Login)'; helper=$true },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/users/change-password/code' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/users/change-password/code/resend' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/users/change-password' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/login'; name='POST /api/auth/login (User - Re-login after Password Change)'; variant='standalone-relogin'; nextOn200='POST /api/auth/forgot-password'; resumeTarget='POST /api/auth/two-factor/login (User - After Password Change)'; helper=$true },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/two-factor/login'; name='POST /api/auth/two-factor/login (User - After Password Change)'; helper=$true },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/forgot-password' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/reset-password/verify' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/reset-password' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/login'; name='POST /api/auth/login (User - Re-login after Password Reset)'; variant='standalone-relogin'; nextOn200='POST /api/auth/logout (Standalone Scenario User)'; resumeTarget='POST /api/auth/two-factor/login (User - After Password Reset)'; helper=$true },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/two-factor/login'; name='POST /api/auth/two-factor/login (User - After Password Reset)'; helper=$true },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/logout'; name='POST /api/auth/logout (Standalone Scenario User)'; variant='standalone'; helper=$true },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/auth/google' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/users/set-initial-password' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='GET';  route='/api/users/account-deletion' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/users/account-deletion/code' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/users/account-deletion/code/resend' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='POST'; route='/api/users/account-deletion' },
    @{ folder='12 - Standalone Scenarios (OAuth, 2FA & Password Recovery)'; method='GET';  route='/api/users/account-deletion/{requestId:guid}' }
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
    $item = New-RequestItem -method $spec.method -route $spec.route -cases $manifestLookup[$key] -customName ([string]$spec.name) -variant ([string]$spec.variant) -nextOn200 ([string]$spec.nextOn200) -resumeTarget ([string]$spec.resumeTarget)
    # Track every teardown assertion, including cleanup in the optional media folder.
    $isCleanup = $folder.StartsWith('10 -') -or
        ($folder.StartsWith('09 -') -and ($spec.method -eq 'DELETE' -or $spec.variant -in @('verify-deleted', 'verify-deleted-guest-saved'))) -or
        ($spec.method -eq 'DELETE' -and $spec.route -eq '/api/users/notifications')
    if ($isCleanup) {
        $ledger = @("const cleanupStep = $(Format-JsonString $item.name);") + [System.IO.File]::ReadAllLines((Join-Path $PSScriptRoot 'scripts/cleanup-ledger.js'))
        $pre = $item.event | Where-Object { $_.listen -eq 'prerequest' }
        $pre.script.exec = @($ledger) + @($pre.script.exec)
        $test = $item.event | Where-Object { $_.listen -eq 'test' }
        $test.script.exec = @($ledger) + @($test.script.exec | ForEach-Object { $_.Replace('pm.test(', 'cleanupTest(') })
        if ($spec.route -ne '/api/admin/medicines/{id:guid}/uses/{plantDiseaseId:guid}') { $test.script.exec += @('recordCleanupStep();') }
    }
    $folders[$folder].Add($item)
}

# A final 404 cannot certify omitted/skipped/failed cleanup. Require every planned step.
$coreCleanup = @($folders['10 - Cleanup & Teardown'] | ForEach-Object { $_.name }) + @('DELETE /api/users/notifications')
$mediaCleanup = @($folders['09 - Media & Saved Predictions (Requires Real R2)'] | Where-Object {
    ($_.event | Where-Object { $_.listen -eq 'test' }).script.exec -contains 'recordCleanupStep();'
} | ForEach-Object { $_.name })
$finalTest = $folders['10 - Cleanup & Teardown'][-1].event | Where-Object { $_.listen -eq 'test' }
$finalTest.script.exec += [System.IO.File]::ReadAllLines((Join-Path $PSScriptRoot 'scripts/admin-session.js'))
$finalTest.script.exec += @(
    "const requiredSteps = $($coreCleanup | ConvertTo-Json -Compress);",
    "const mediaWasUsed = String(pm.variables.get('enable_r2_tests') || '').toLowerCase() === 'true' || ['predictionRunId', 'guestSavedPredictionRunId', 'avatarKey'].some(k => pm.variables.get(k));",
    "if (mediaWasUsed) requiredSteps.push(...$($mediaCleanup | ConvertTo-Json -Compress));",
    "const run = String(pm.variables.get('fixtureRunId') || '');",
    "const missingSteps = requiredSteps.filter(name => cleanupSteps[name] !== run);",
    "const lingering = ['plantId', 'diseaseId', 'medicineId', 'knowledgeDocumentId', 'agriculturalProfileId', 'predictionId', 'guestSavedPredictionId', 'targetUserId', 'adminImageId', 'guestSavedAdminImageId', 'predictionImageId', 'guestSavedPredictionImageId', 'notificationId', 'auth_token'].filter(k => String(pm.variables.get(k) || '').trim());",
    "const cleanupComplete = Boolean(run && cleanupStepPassed && missingSteps.length === 0 && lingering.length === 0);",
    "pm.test('Every required cleanup step passed and no tracked resource remains', function () { pm.expect(cleanupComplete).to.eql(true); });",
    "if (cleanupComplete) {",
    "  retireAdminSession(function () { saveVar('teardownCompletedRunId', run); if (pm.variables.get('lastAbortedRunId') === run) clearVar('lastAbortedRunId'); }, function (message) { saveVar('lastAbortedRunId', run); pm.test('Admin session revoked', function () { pm.expect.fail(message); }); });",
    "} else {",
    "  if (!pm.variables.get('lastAbortedRunId')) saveVar('lastAbortedRunId', run);",
    "  console.warn('Incomplete cleanup: pending steps=' + missingSteps.join(', ') + '; remaining=' + lingering.join(', '));",
    "}"
)

$missingFromSpecs = @($manifestLookup.Keys | Where-Object { -not $coveredKeys.Contains($_) })
if ($missingFromSpecs.Count -gt 0) {
    throw "Missing manifest endpoints in orderedSpecs:`n$($missingFromSpecs -join "`n")"
}

$items = foreach ($folder in $folders.Keys) {
    $folderItem = [ordered]@{
        name = $folder
        item = @($folders[$folder])
    }
    if ($folder.StartsWith('10 -')) {
        $folderItem.description = 'Run after the core journey, retaining the same environment. cleanupSteps records successful assertions per request and fixtureRunId; skipped, failed or unsent steps cannot certify completion. The final assertion requires all core cleanup steps and, when media was used, all Folder 09 cleanup steps. Admin logout is verified before marking completion. A failed cleanup retains lastAbortedRunId for Folder 11; rerunning core stops until recovery completes. Missing/malformed IDs retain the run for recovery. Knowledge documents/users are deactivated rather than physically deleted; avatar objects require separate cleanup. Recovery needs owner access for profile deletion and history discovery; never discard the failed environment.'
    }
    if ($folder.StartsWith('11 -')) {
        $folderItem.description = 'Recovery is opt-in: select only this folder and retain the failed core environment (lastAbortedRunId, login_password and owner session). Every deletion/update is read back. Before disabling each exact generated fixture user, verify its owner identity, delete and re-read all fixture profiles, discover all owner history pages and delete predictions using Admin authorization, then verify both lists empty. Missing owner access/2FA or inactive users without prior cleanup proof fail closed and keep the marker; do not reactivate accounts automatically. All six stages and Admin token revocation must complete before clearing the marker. User/document rows are deactivated, not physically deleted; avatar objects are outside this recovery contract. Custom-mailbox standalone accounts are not swept. The final request stops before Folder 12.'
    }
    if ($folder.StartsWith('12 -')) {
        $folderItem.description = 'Import a fresh environment exclusively for Folder 12; do not share it with core/recovery. Use a dedicated NEW test mailbox in login_email and set login_password, new_password and reset_password locally. Select only this folder. It pauses with an intentional failed guard at each missing OTP. Read the email, set verificationCode, then rerun this folder with the SAME environment (Postman: retain variable values; Newman: --export-environment to a private ignored file, then use that file with -e). Registration is skipped on resume; a wrong login OTP retains the challenge and resume target. Resend requests are manual only: wait at least 30 seconds (forgot-password: 60 seconds), send the matching resend request, then enter the latest code and rerun. Setup/login/change codes are cleared after use; reset verification retains its code for reset. Logout stops the runner before Google: send Google manually with its own real test ID token. Standalone accounts are retained and are NOT certified cleaned by core recovery: deactivate the exact account separately after testing; do not clear fixture state or reuse its email to start another registration.'
    }
    $folderItem
}

$collection = [ordered]@{
    info = [ordered]@{
        _postman_id = 'agrivision-api-tests-all'
        name = 'AgriVision - All APIs (Local & API Tests)'
        description = 'Generated from backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json and backend controllers/DTOs. Select "AgriVision Local" and set login_password, new_password, reset_password, and admin_password locally (for local/isolated databases only). Default "Run collection" executes core repeatable CRUD (Folders 00-08 -> jumps past Folder 09 unless enable_r2_tests=true -> Folder 10 Cleanup & Teardown -> stops cleanly before Folders 11-12). Set enable_r2_tests=true to include Folder 09 (real Cloudflare R2). Multipart uploads use repo-relative paths (run Newman from repo root, or set Postman Working Directory to repo root). Auth rate limit is 10 req/min per IP (3 auth calls/iteration; wait 60s or pass --delay-request when running >3 consecutive iterations). Folder 11 sweeps orphan fixtures across all pages (including Admin 2FA support). Folder 12 isolates standalone interactive 2FA (note 30s backend resend cooldown), password recovery, and Google OAuth scenarios.'
        schema = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
    }
    variable = $collectionVariables
    item = @($items)
}

$json = $collection | ConvertTo-Json -Depth 30
[System.IO.File]::WriteAllText($outputPath, $json, [System.Text.UTF8Encoding]::new($false))
Write-Output "Generated $outputPath with $($orderedSpecs.Count) requests covering all $($manifest.Count) manifest routes."
