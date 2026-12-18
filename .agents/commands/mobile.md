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
.\reactNative\pnpm.ps1 test:coverage
.\reactNative\pnpm.ps1 test:login
.\reactNative\pnpm.ps1 test:session
.\reactNative\pnpm.ps1 test:password-reset
.\reactNative\pnpm.ps1 test:account
.\reactNative\pnpm.ps1 test:account-settings
.\reactNative\pnpm.ps1 test:integration:local
.\reactNative\pnpm.ps1 test:e2e:maestro:validate
.\reactNative\pnpm.ps1 exec expo install --check
.\reactNative\pnpm.ps1 dlx expo-doctor
.\reactNative\pnpm.ps1 run export:android
.\reactNative\pnpm.ps1 run export:ios
```

Run a targeted test case (Jest, Node, or Maestro):

```powershell
.\reactNative\pnpm.ps1 exec jest --ci --runInBand tests/unit/returnTarget.test.ts -t "rejects open redirects"
.\reactNative\pnpm.ps1 exec node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test --test-name-pattern="saveGuestPrediction classifies" tests/integration/signalrAndHttpContracts.test.mjs
.\reactNative\pnpm.ps1 test:e2e:maestro -- --flow tests/e2e/maestro/flows/01_startup_welcome_guest.yaml --warm-start
```

Portable Android Emulator & Maestro E2E helpers:

```powershell
.\reactNative\pnpm.ps1 emulator:setup
.\reactNative\pnpm.ps1 emulator:start
.\reactNative\pnpm.ps1 test:e2e:maestro:emu:smoke
.\reactNative\pnpm.ps1 test:e2e:maestro:gallery
.\reactNative\pnpm.ps1 emulator:stop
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

See [reactNative/docs/operations.md](../../reactNative/docs/operations.md), [reactNative/tests/README.md](../../reactNative/tests/README.md), and [reactNative/tests/e2e/maestro/README.md](../../reactNative/tests/e2e/maestro/README.md) for full mobile operations, testing, Maestro E2E, SignalR realtime, and troubleshooting.
