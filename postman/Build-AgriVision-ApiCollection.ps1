$ErrorActionPreference = 'Stop'

$manifestPath = Join-Path $PSScriptRoot '..\backend\tests\AgriVision.ApiTests\Contracts\api_manifest.json'
$outputPath = Join-Path $PSScriptRoot 'AgriVision-API.postman_collection.json'
$manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json

$collectionVariables = @(
    @{ key = 'base_url'; value = 'http://localhost:5080' },
    @{ key = 'login_email'; value = 'postman_user@example.com' },
    @{ key = 'login_password'; value = '' },
    @{ key = 'auth_token'; value = '' },
    @{ key = 'user_id'; value = '' },
    @{ key = 'admin_user_id'; value = '' },
    @{ key = 'plant_id'; value = '' },
    @{ key = 'disease_id'; value = '' },
    @{ key = 'profile_id'; value = '' },
    @{ key = 'prediction_id'; value = '' },
    @{ key = 'image_id'; value = '' },
    @{ key = 'id'; value = '' },
    @{ key = 'kind'; value = 'plants' },
    @{ key = 'medicine_id'; value = '' },
    @{ key = 'document_id'; value = '' },
    @{ key = 'plant_disease_id'; value = '' },
    @{ key = 'challenge_id'; value = '' },
    @{ key = 'guest_token'; value = '' },
    @{ key = 'avatar_key'; value = '' },
    @{ key = 'sample_image_path'; value = '' }
)

function Get-FolderName([string]$route) {
    if ($route -match '^/api/health') { return '00 - Health' }
    if ($route -match '^/api/auth') { return '01 - Auth' }
    if ($route -match '^/api/users') { return '02 - Users' }
    if ($route -match '^/api/(plants|diseases|plant-diseases|catalog)') { return '03 - Catalog' }
    if ($route -match '^/api/agricultural-profiles') { return '04 - Agricultural Profiles' }
    if ($route -match '^/api/predictions') { return '05 - Predictions' }
    if ($route -match '^/api/admin') { return '06 - Admin' }
    if ($route -match '^/api/(knowledge-documents|medicines)') { return '07 - Knowledge and Medicines' }
    return '08 - Other'
}

function Convert-Route([string]$route) {
    $route = $route -replace '\{id:guid\}', '{{id}}'
    $route = $route -replace '\{imageid:guid\}', '{{image_id}}'
    $route = $route -replace '\{profileId:guid\}', '{{profile_id}}'
    $route = $route -replace '\{plantDiseaseId:guid\}', '{{plant_disease_id}}'
    $route = $route -replace '\{kind\}', '{{kind}}'
    $route = $route -replace '\{\*key\}', '{{avatar_key}}'
    return $route
}

function Get-Body([string]$method, [string]$route) {
    if ($method -eq 'GET' -or $method -eq 'DELETE') { return $null }
    if ($route -eq '/api/auth/register') { return @{ fullName='Postman User'; email='{{login_email}}'; password='{{login_password}}' } }
    if ($route -eq '/api/auth/login') { return @{ email='{{login_email}}'; password='{{login_password}}' } }
    if ($route -eq '/api/auth/google') { return @{ credential='replace-with-google-credential' } }
    if ($route -eq '/api/users/profile') { return @{ fullName='Postman Updated User' } }
    if ($route -eq '/api/users/change-password') { return @{ currentPassword='{{login_password}}'; newPassword='NewPassword123!'; confirmPassword='NewPassword123!' } }
    if ($route -eq '/api/users/change-password/code') { return @{ challengeId='{{challenge_id}}'; code='000000' } }
    if ($route -eq '/api/auth/forgot-password') { return @{ email='{{login_email}}' } }
    if ($route -eq '/api/auth/reset-password') { return @{ email='{{login_email}}'; code='000000'; newPassword='NewPassword123!' } }
    if ($route -eq '/api/auth/reset-password/verify') { return @{ email='{{login_email}}'; code='000000' } }
    if ($route -match '/two-factor/setup/verify') { return @{ code='000000' } }
    if ($route -match '/two-factor/login$') { return @{ challengeId='{{challenge_id}}'; code='000000' } }
    if ($route -match '/two-factor/(setup/resend|login/resend)') { return @{ challengeId='{{challenge_id}}' } }
    if ($route -eq '/api/admin/users/{id:guid}/status') { return @{ isActive=$false; reason='Postman test' } }
    if ($route -eq '/api/admin/users/{id:guid}/role') { return @{ role='User' } }
    if ($route -match '/warnings$') { return @{ message='Postman warning test' } }
    if ($route -match '/logout-all$') { return @{} }
    if ($route -eq '/api/plants' -or $route -eq '/api/plants/{id:guid}') { return @{ name='Postman Plant'; vietnameseName='Cây mẫu'; scientificName='Plantus testus'; description='Postman API test'; category='Other' } }
    if ($route -eq '/api/diseases' -or $route -eq '/api/diseases/{id:guid}') { return @{ name='Postman Disease'; vietnameseName='Bệnh mẫu'; description='Postman API test'; symptoms='Test symptoms'; treatment='Test treatment'; prevention='Test prevention'; conditionType='Other' } }
    if ($route -match '/approval$') { return @{ isContentApproved=$true } }
    if ($route -match '/availability$') { return @{ isActive=$true } }
    if ($route -eq '/api/admin/plant-diseases') { return @{ plantId='{{plant_id}}'; diseaseId='{{disease_id}}'; className='postman-class'; classIndex=0 } }
    if ($route -match '/agricultural-profiles') { return @{ name='Postman Profile'; description='Postman API test' } }
    if ($route -eq '/api/predictions/guest/save') { return @{ guestToken='{{guest_token}}' } }
    if ($route -match '/agricultural-profile$') { return @{ agriculturalProfileId='{{profile_id}}' } }
    if ($route -match '/medicines/.*/uses/') { return @{ labelDirections='Use according to label'; isApproved=$true } }
    if ($route -match '/medicines') { return @{ productName='Postman Medicine'; activeIngredient='Test ingredient'; targetUse='Test use'; sourceUrl='https://example.com/source'; safetyWarning='Test warning'; labelReference='Test label' } }
    if ($route -match 'knowledge-documents') { return @{ title='Postman Knowledge Document'; content='Postman API test content'; sourceUrl='https://example.com/source'; plantDiseaseIds=@('{{plant_disease_id}}') } }
    if ($route -match '/catalog/.*/image$') { return $null }
    return @{}
}

function Get-Variables([string]$route) {
    $names = [System.Collections.Generic.List[string]]::new()
    if ($route -match '\{id:guid\}') { $names.Add('id') }
    if ($route -match '\{imageid:guid\}') { $names.Add('image_id') }
    if ($route -match '\{profileId:guid\}') { $names.Add('profile_id') }
    if ($route -match '\{plantDiseaseId:guid\}') { $names.Add('plant_disease_id') }
    if ($route -match '\{kind\}') { $names.Add('kind') }
    if ($route -match '\{\*key\}') { $names.Add('avatar_key') }
    return $names
}

function New-Request($entry) {
    $method = [string]$entry.method
    $route = [string]$entry.route
    $converted = Convert-Route $route
    $body = Get-Body $method $route
    $headers = @()
    $request = [ordered]@{
        method = $method
        header = $headers
        url = [ordered]@{ raw = "{{base_url}}$converted"; host = @('{{base_url}}'); path = @(($converted.TrimStart('/') -split '/')) }
    }
    $isMultipart = $route -eq '/api/predictions' -or $route -eq '/api/users/avatar' -or $route -match '/catalog/.*/image$'
    if ($body -ne $null -and $isMultipart) {
        $form = @(@{ key='file'; type='file'; src='{{sample_image_path}}' })
        if ($route -eq '/api/predictions') { $form += @{ key='agriculturalProfileId'; value='{{profile_id}}'; type='text' } }
        $request.body = [ordered]@{ mode='formdata'; formdata=$form }
    } elseif ($body -ne $null) {
        $headers += @{ key='Content-Type'; value='application/json' }
        $request.body = [ordered]@{ mode='raw'; raw=($body | ConvertTo-Json -Depth 5); options=@{ raw=@{ language='json' } } }
    }
    $public = $route -in @('/api/health','/api/health/deps','/api/auth/register','/api/auth/login','/api/auth/google','/api/auth/forgot-password','/api/auth/reset-password','/api/auth/reset-password/verify','/api/auth/two-factor/login','/api/auth/two-factor/login/resend','/api/plants','/api/diseases','/api/medicines','/api/knowledge-documents','/api/plant-diseases','/api/predictions','/api/predictions/guest/save','/api/predictions/guest/image') -or $route -match '^/api/(plants|diseases|medicines|knowledge-documents)/\{' -or ($method -eq 'GET' -and $route -match '^/api/catalog/.*/image$')
    $request.auth = if ($public) { @{ type='noauth' } } else { @{ type='bearer'; bearer=@(@{ key='token'; value='{{auth_token}}'; type='string' }) } }
    $caseText = (($entry.cases | ForEach-Object { "- $_" }) -join "`n")
    $requestDescription = "API test cases from backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json:`n$caseText"
    $testScript = @(
        "pm.test('Response received', function () { pm.expect(pm.response.code).to.be.above(0); });"
    )
    if ($route -in @('/api/auth/register', '/api/auth/login')) {
        $testScript += @(
            "if (pm.response.code === 200) {",
            "  const json = pm.response.json();",
            "  if (json.token) pm.environment.set('auth_token', json.token);",
            "  if (json.user && json.user.id) pm.environment.set('user_id', json.user.id);",
            "  if (json.challengeId) pm.environment.set('challenge_id', json.challengeId);",
            "}"
        )
    }
    return [ordered]@{ name="$method $route"; request=$request; event=@(@{ listen='test'; script=@{ type='text/javascript'; exec=$testScript } }); description=$requestDescription }
}

$folders = [ordered]@{}
foreach ($entry in $manifest) {
    $folder = Get-FolderName ([string]$entry.route)
    if (-not $folders.Contains($folder)) { $folders[$folder] = [System.Collections.Generic.List[object]]::new() }
    $folders[$folder].Add((New-Request $entry))
}

$items = foreach ($folder in $folders.Keys) { [ordered]@{ name=$folder; item=@($folders[$folder]) } }
$collection = [ordered]@{
    info = [ordered]@{
        _postman_id = 'agrivision-api-tests-all'
        name = 'AgriVision - All APIs (from API tests)'
        description = 'Generated from backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json. Select the AgriVision Local environment before running. Requests requiring an authenticated user or admin token use {{auth_token}}.'
        schema = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
    }
    variable = $collectionVariables
    item = @($items)
}
$collection | ConvertTo-Json -Depth 30 | Set-Content -Path $outputPath -Encoding utf8
Write-Output "Generated $outputPath with $($manifest.Count) API requests."
