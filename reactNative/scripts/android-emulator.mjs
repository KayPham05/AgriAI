import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const TOOLS_ROOT = path.join(PROJECT_ROOT, '.tools');
const SDK_ROOT = path.join(TOOLS_ROOT, 'android-sdk');
const AVD_HOME = path.join(TOOLS_ROOT, 'avd');
const ANDROID_USER_HOME = path.join(TOOLS_ROOT, '.android');
const CMDLINE_LATEST_DIR = path.join(SDK_ROOT, 'cmdline-tools', 'latest');
const CMDLINE_BIN_DIR = path.join(CMDLINE_LATEST_DIR, 'bin');
const EMULATOR_DIR = path.join(SDK_ROOT, 'emulator');

export const DEFAULT_AVD_NAME = 'agrivision_api34';
export const DEFAULT_SYSTEM_IMAGE = 'system-images;android-34;google_apis;x86_64';
const CMDLINE_TOOLS_WIN_URL = 'https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip';

export function buildEmulatorEnv(baseEnv = process.env) {
  const isWin = process.platform === 'win32';
  const extraDirs = [
    path.join(SDK_ROOT, 'platform-tools'),
    path.join(TOOLS_ROOT, 'platform-tools'),
    EMULATOR_DIR,
    CMDLINE_BIN_DIR,
  ].filter((dir, idx, arr) => existsSync(dir) && arr.indexOf(dir) === idx);

  const nextEnv = {
    ...baseEnv,
    ANDROID_HOME: SDK_ROOT,
    ANDROID_SDK_ROOT: SDK_ROOT,
    ANDROID_AVD_HOME: AVD_HOME,
    ANDROID_USER_HOME,
    ANDROID_EMULATOR_HOME: ANDROID_USER_HOME,
  };
  const pathKey = Object.keys(nextEnv).find((key) => key.toLowerCase() === 'path') || (isWin ? 'Path' : 'PATH');
  nextEnv[pathKey] = [...extraDirs, nextEnv[pathKey] || ''].filter(Boolean).join(path.delimiter);
  return nextEnv;
}

function resolveBin(dir, baseName, extWin = '.exe') {
  return path.join(dir, process.platform === 'win32' ? `${baseName}${extWin}` : baseName);
}

function runBin(binPath, args, { env, input = undefined, stdio = 'inherit' } = {}) {
  if (process.platform === 'win32' && /\.(bat|cmd)$/i.test(binPath)) {
    const quoted = [binPath, ...args].map((a) => (/[\s&|<>^()%!"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)).join(' ');
    return spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', quoted], {
      cwd: PROJECT_ROOT,
      env,
      input,
      stdio,
      encoding: 'utf8',
    });
  }
  return spawnSync(binPath, args, {
    cwd: PROJECT_ROOT,
    env,
    input,
    stdio,
    encoding: 'utf8',
  });
}

function resolveAdb() {
  const sdkAdb = resolveBin(path.join(SDK_ROOT, 'platform-tools'), 'adb', '.exe');
  if (existsSync(sdkAdb)) return sdkAdb;
  const portableAdb = resolveBin(path.join(TOOLS_ROOT, 'platform-tools'), 'adb', '.exe');
  if (existsSync(portableAdb)) return portableAdb;
  return process.platform === 'win32' ? 'adb.exe' : 'adb';
}

export function buildEmulatorLaunchArgs({ avdName = DEFAULT_AVD_NAME, headless = false, gpu = headless ? 'swiftshader_indirect' : 'auto', memoryMb = 2048 } = {}) {
  const args = [
    '-avd', avdName,
    '-memory', String(memoryMb),
    '-gpu', gpu,
    '-no-boot-anim',
    '-netfast',
    '-no-audio',
  ];
  if (headless) {
    args.push('-no-window');
  }
  return args;
}

function listRunningEmulators(env) {
  const adb = resolveAdb();
  const res = runBin(adb, ['devices'], { env, stdio: 'pipe' });
  if (res.error || res.status !== 0) return [];
  return (res.stdout || '')
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => /^emulator-\d+\t/.test(line))
    .map((line) => {
      const [serial, state] = line.split(/\s+/);
      return { serial, state };
    });
}

function psSingleQuote(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function installCmdlineTools(env) {
  const sdkManager = resolveBin(CMDLINE_BIN_DIR, 'sdkmanager', '.bat');
  if (existsSync(sdkManager)) {
    console.log(`Android cmdline-tools already present: ${CMDLINE_LATEST_DIR}`);
    return sdkManager;
  }

  if (process.platform !== 'win32') {
    throw new Error(
      `Automatic cmdline-tools bootstrap currently targets Windows (win32); detected "${process.platform}". ` +
        'Install Android SDK command-line tools manually and set ANDROID_HOME.',
    );
  }

  mkdirSync(SDK_ROOT, { recursive: true });
  mkdirSync(AVD_HOME, { recursive: true });
  mkdirSync(ANDROID_USER_HOME, { recursive: true });

  const zipPath = path.join(TOOLS_ROOT, 'android-cmdline-tools.zip');
  const extractTemp = path.join(TOOLS_ROOT, '_cmdline_tmp');
  rmSync(extractTemp, { recursive: true, force: true });

  console.log(`Downloading Android command-line tools to ${zipPath} (portable local SDK)...`);
  const dl = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `$ProgressPreference='SilentlyContinue'; Invoke-WebRequest -Uri ${psSingleQuote(CMDLINE_TOOLS_WIN_URL)} -OutFile ${psSingleQuote(zipPath)}; Expand-Archive -Path ${psSingleQuote(zipPath)} -DestinationPath ${psSingleQuote(extractTemp)} -Force`,
    ],
    { cwd: PROJECT_ROOT, env, stdio: 'inherit' },
  );
  if (dl.error || dl.status !== 0) {
    throw new Error('Failed to download or extract Android command-line tools.');
  }

  mkdirSync(path.join(SDK_ROOT, 'cmdline-tools'), { recursive: true });
  rmSync(CMDLINE_LATEST_DIR, { recursive: true, force: true });
  renameSync(path.join(extractTemp, 'cmdline-tools'), CMDLINE_LATEST_DIR);
  rmSync(extractTemp, { recursive: true, force: true });
  rmSync(zipPath, { force: true });

  if (!existsSync(sdkManager)) {
    throw new Error(`sdkmanager was not found at ${sdkManager} after extraction.`);
  }
  return sdkManager;
}

function tuneAvdConfig(avdName) {
  const configPath = path.join(AVD_HOME, `${avdName}.avd`, 'config.ini');
  if (!existsSync(configPath)) return;
  const raw = readFileSync(configPath, 'utf8');
  const overrides = new Map([
    ['hw.ramSize', '2048'],
    ['vm.heapSize', '256'],
    ['disk.dataPartition.size', '4096M'],
    ['hw.lcd.width', '720'],
    ['hw.lcd.height', '1600'],
    ['hw.lcd.density', '320'],
    ['hw.keyboard', 'yes'],
    ['hw.gpu.enabled', 'yes'],
    ['hw.gpu.mode', 'auto'],
    ['fastboot.forceColdBoot', 'no'],
  ]);
  const lines = raw.split(/\r?\n/);
  const seen = new Set();
  const updated = lines.map((line) => {
    const idx = line.indexOf('=');
    if (idx === -1) return line;
    const key = line.slice(0, idx).trim();
    if (overrides.has(key)) {
      seen.add(key);
      return `${key}=${overrides.get(key)}`;
    }
    return line;
  });
  for (const [key, val] of overrides.entries()) {
    if (!seen.has(key)) updated.push(`${key}=${val}`);
  }
  writeFileSync(configPath, `${updated.filter((l, i, arr) => i < arr.length - 1 || l !== '').join('\n')}\n`, 'utf8');
}

function setupEmulator({ avdName = DEFAULT_AVD_NAME } = {}) {
  mkdirSync(SDK_ROOT, { recursive: true });
  mkdirSync(AVD_HOME, { recursive: true });
  mkdirSync(ANDROID_USER_HOME, { recursive: true });
  const env = buildEmulatorEnv();
  const sdkManager = installCmdlineTools(env);
  const avdManager = resolveBin(CMDLINE_BIN_DIR, 'avdmanager', '.bat');

  console.log('Accepting Android SDK licenses...');
  const yesStream = 'y\n'.repeat(30);
  runBin(sdkManager, ['--sdk_root=' + SDK_ROOT, '--licenses'], { env, input: yesStream, stdio: ['pipe', 'inherit', 'inherit'] });

  const packages = ['platform-tools', 'emulator', 'platforms;android-34', DEFAULT_SYSTEM_IMAGE];
  console.log(`Installing Android SDK packages into ${SDK_ROOT}: ${packages.join(', ')}`);
  const install = runBin(sdkManager, ['--sdk_root=' + SDK_ROOT, '--install', ...packages], {
    env,
    input: yesStream,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (install.error || install.status !== 0) {
    throw new Error('sdkmanager package installation failed.');
  }

  const avdIni = path.join(AVD_HOME, `${avdName}.ini`);
  if (!existsSync(avdIni)) {
    console.log(`Creating AVD "${avdName}" in ${AVD_HOME}...`);
    const create = runBin(
      avdManager,
      ['create', 'avd', '--force', '--name', avdName, '--package', DEFAULT_SYSTEM_IMAGE, '--device', 'pixel_6'],
      { env, input: 'no\n', stdio: ['pipe', 'inherit', 'inherit'] },
    );
    if (create.error || create.status !== 0) {
      throw new Error(`avdmanager failed to create AVD "${avdName}".`);
    }
  } else {
    console.log(`AVD "${avdName}" already exists in ${AVD_HOME}.`);
  }

  tuneAvdConfig(avdName);
  // Ensure repos/metrics config stays portable under .android
  const analyticsFile = path.join(ANDROID_USER_HOME, 'analytics.settings');
  if (!existsSync(analyticsFile)) {
    appendFileSync(analyticsFile, '{"userId":"agrivision-local","hasOptedIn":false}\n', 'utf8');
  }
  console.log(`\nPortable Android Emulator setup complete!`);
  console.log(`- SDK Root: ${SDK_ROOT}`);
  console.log(`- AVD Home: ${AVD_HOME} (AVD: ${avdName}, 2048 MB RAM, 720x1600)`);
  console.log(`- Start with: .\\pnpm.ps1 emulator:start`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function startEmulator({ avdName = DEFAULT_AVD_NAME, headless = false } = {}) {
  const env = buildEmulatorEnv();
  const emulatorExe = resolveBin(EMULATOR_DIR, 'emulator', '.exe');
  if (!existsSync(emulatorExe)) {
    throw new Error(`Android Emulator not installed at ${emulatorExe}. Run: .\\pnpm.ps1 emulator:setup`);
  }

  const existing = listRunningEmulators(env).find((d) => d.state === 'device');
  let serial = existing?.serial || null;

  if (!serial) {
    const args = buildEmulatorLaunchArgs({ avdName, headless });
    console.log(`Starting Android Emulator (${avdName}) -> ${emulatorExe} ${args.join(' ')}`);
    const child = spawn(emulatorExe, args, {
      cwd: PROJECT_ROOT,
      env,
      detached: true,
      stdio: 'ignore',
    });
    child.unref();

    const deadline = Date.now() + 180_000;
    while (Date.now() < deadline) {
      await sleep(3000);
      const running = listRunningEmulators(env).find((d) => d.state === 'device');
      if (running) {
        serial = running.serial;
        break;
      }
    }
    if (!serial) {
      throw new Error('Timed out waiting for Android Emulator to connect to ADB.');
    }
  } else {
    console.log(`Android Emulator already running: ${serial}`);
  }

  const adb = resolveAdb();
  console.log(`Waiting for Android OS boot completion on ${serial}...`);
  const bootDeadline = Date.now() + 150_000;
  let booted = false;
  while (Date.now() < bootDeadline) {
    const prop = runBin(adb, ['-s', serial, 'shell', 'getprop', 'sys.boot_completed'], { env, stdio: 'pipe' });
    if ((prop.stdout || '').trim() === '1') {
      booted = true;
      break;
    }
    await sleep(2500);
  }
  if (!booted) {
    throw new Error(`Android Emulator ${serial} did not finish booting within timeout.`);
  }

  // Disable system animations for faster & more deterministic E2E runs
  for (const setting of ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale']) {
    runBin(adb, ['-s', serial, 'shell', 'settings', 'put', 'global', setting, '0'], { env, stdio: 'pipe' });
  }
  // Wire localhost Metro (8081) and Backend API (5080) over loopback ADB reverse
  for (const port of [8081, 5080]) {
    runBin(adb, ['-s', serial, 'reverse', `tcp:${port}`, `tcp:${port}`], { env, stdio: 'pipe' });
  }
  // Wake & dismiss lock screen
  runBin(adb, ['-s', serial, 'shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'], { env, stdio: 'pipe' });
  runBin(adb, ['-s', serial, 'shell', 'wm', 'dismiss-keyguard'], { env, stdio: 'pipe' });

  const hasExpoGo = (runBin(adb, ['-s', serial, 'shell', 'pm', 'list', 'packages', 'host.exp.exponent'], { env, stdio: 'pipe' }).stdout || '').includes('host.exp.exponent');
  console.log(`Emulator ready: ${serial} (ADB reverse 8081 & 5080 configured, animations disabled)`);
  if (!hasExpoGo) {
    console.log('Note: Expo Go (host.exp.exponent) is not installed on this AVD yet.');
    console.log('Install it automatically by starting Metro once with: .\\pnpm.ps1 exec expo start --go --android --port 8081');
  } else {
    console.log('Expo Go (host.exp.exponent): INSTALLED');
  }
}

function stopEmulators() {
  const env = buildEmulatorEnv();
  const adb = resolveAdb();
  const running = listRunningEmulators(env);
  if (running.length === 0) {
    console.log('No running Android Emulators found.');
    return;
  }
  for (const emu of running) {
    console.log(`Stopping ${emu.serial}...`);
    runBin(adb, ['-s', emu.serial, 'emu', 'kill'], { env, stdio: 'pipe' });
  }
}

function printStatus() {
  const env = buildEmulatorEnv();
  const emulatorExe = resolveBin(EMULATOR_DIR, 'emulator', '.exe');
  const avdIni = path.join(AVD_HOME, `${DEFAULT_AVD_NAME}.ini`);
  const running = listRunningEmulators(env);
  console.log(`Portable Android SDK Root: ${SDK_ROOT} (${existsSync(SDK_ROOT) ? 'OK' : 'NOT INSTALLED'})`);
  console.log(`Emulator binary: ${existsSync(emulatorExe) ? `OK (${emulatorExe})` : 'NOT INSTALLED'}`);
  console.log(`Default AVD (${DEFAULT_AVD_NAME}): ${existsSync(avdIni) ? `OK (${AVD_HOME})` : 'NOT CREATED'}`);
  console.log(`Running emulators: ${running.length > 0 ? running.map((r) => `${r.serial} (${r.state})`).join(', ') : 'none'}`);
}

const isDirectEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectEntry) {
  const [command = 'status', ...rest] = process.argv.slice(2);
  const headless = rest.includes('--headless');
  Promise.resolve()
    .then(async () => {
      if (command === 'setup') setupEmulator();
      else if (command === 'start') await startEmulator({ headless });
      else if (command === 'stop') stopEmulators();
      else if (command === 'status') printStatus();
      else {
        console.log('Usage: node scripts/android-emulator.mjs <status|setup|start|stop> [--headless]');
        process.exitCode = 1;
      }
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    });
}
