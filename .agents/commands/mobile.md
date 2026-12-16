# Mobile commands

Run from the repository root in PowerShell using `.\reactNative\pnpm.ps1`. The launcher bootstraps portable Node 24 and pnpm inside ignored `reactNative/.tools/` without modifying system Node or PATH.

## Install and start

```powershell
.\reactNative\pnpm.ps1 install --frozen-lockfile
.\reactNative\pnpm.ps1 start
.\reactNative\pnpm.ps1 start --clear
```

## Typecheck, lint, tests, and bundle checks

```powershell
.\reactNative\pnpm.ps1 run typecheck
.\reactNative\pnpm.ps1 run lint
.\reactNative\pnpm.ps1 test
.\reactNative\pnpm.ps1 exec expo install --check
.\reactNative\pnpm.ps1 dlx expo-doctor
.\reactNative\pnpm.ps1 run export:android
.\reactNative\pnpm.ps1 run export:ios
```

Run a targeted Jest suite:

```powershell
.\reactNative\pnpm.ps1 exec jest tests/component/HomeScreen.test.tsx
```

Verify project-local runtime isolation:

```powershell
.\reactNative\tests\tooling\LocalRuntime.Tests.ps1
```

## Android USB port forwarding

Forward both Metro and backend API ports after reconnecting USB or restarting ADB:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb -d reverse tcp:8081 tcp:8081
& $adb -d reverse tcp:5080 tcp:5080
& $adb -d reverse --list
```

See [reactNative/docs/operations.md](../../reactNative/docs/operations.md) for full mobile operations, environment configuration, SignalR realtime, and troubleshooting.
