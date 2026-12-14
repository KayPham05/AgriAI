import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const TOOLS_ROOT = path.join(PROJECT_ROOT, '.tools');
const PORTABLE_ANDROID_SDK_DIR = path.join(TOOLS_ROOT, 'android-sdk');
const PORTABLE_AVD_HOME = path.join(TOOLS_ROOT, 'avd');
const PORTABLE_ANDROID_USER_HOME = path.join(TOOLS_ROOT, '.android');
const PORTABLE_PLATFORM_TOOLS_DIR = existsSync(path.join(PORTABLE_ANDROID_SDK_DIR, 'platform-tools'))
  ? path.join(PORTABLE_ANDROID_SDK_DIR, 'platform-tools')
  : path.join(TOOLS_ROOT, 'platform-tools');
const PORTABLE_EMULATOR_DIR = path.join(PORTABLE_ANDROID_SDK_DIR, 'emulator');
const PORTABLE_MAESTRO_BIN_DIR = path.join(TOOLS_ROOT, 'maestro', 'bin');
const PORTABLE_SCRCPY_DIR = path.join(TOOLS_ROOT, 'scrcpy');
const MAESTRO_ROOT = path.join(PROJECT_ROOT, 'tests', 'e2e', 'maestro');
const DEFAULT_REPORT_DIR = path.join(PROJECT_ROOT, 'dist', 'maestro-report');
const DEFAULT_APP_ID = 'host.exp.exponent';
const DEFAULT_RESET_EMAIL = 'e2e.reset.qa@example.invalid';
const DEFAULT_LOCAL_EXPO_URL = 'exp://127.0.0.1:8081?__expo_disable_fab=1&__expo_disable_auto_launch=1&__expo_disable_onboarding=1';

const SUITE_TAG_MAP = Object.freeze({
  all: null,
  smoke: 'smoke',
  guest: 'guest',
  authenticated: 'authenticated',
});

export function buildChildEnv(baseEnv = process.env) {
  const sdkRoot = existsSync(path.join(PORTABLE_ANDROID_SDK_DIR, 'platform-tools'))
    ? PORTABLE_ANDROID_SDK_DIR
    : existsSync(path.join(TOOLS_ROOT, 'platform-tools'))
      ? TOOLS_ROOT
      : null;
  const extraDirs = [
    path.join(PORTABLE_ANDROID_SDK_DIR, 'platform-tools'),
    path.join(TOOLS_ROOT, 'platform-tools'),
    PORTABLE_EMULATOR_DIR,
    PORTABLE_MAESTRO_BIN_DIR,
    PORTABLE_SCRCPY_DIR,
  ].filter((dir, index, arr) => existsSync(dir) && arr.indexOf(dir) === index);
  const portableAdb = path.join(PORTABLE_PLATFORM_TOOLS_DIR, process.platform === 'win32' ? 'adb.exe' : 'adb');
  const nextEnv = {
    ...baseEnv,
    MAESTRO_CLI_NO_ANALYTICS: baseEnv.MAESTRO_CLI_NO_ANALYTICS ?? '1',
    ...(sdkRoot && !baseEnv.ANDROID_HOME ? { ANDROID_HOME: sdkRoot } : {}),
    ...(sdkRoot && !baseEnv.ANDROID_SDK_ROOT ? { ANDROID_SDK_ROOT: sdkRoot } : {}),
    ...(existsSync(PORTABLE_AVD_HOME) && !baseEnv.ANDROID_AVD_HOME ? { ANDROID_AVD_HOME: PORTABLE_AVD_HOME } : {}),
    ...(existsSync(PORTABLE_ANDROID_USER_HOME) && !baseEnv.ANDROID_USER_HOME ? { ANDROID_USER_HOME: PORTABLE_ANDROID_USER_HOME } : {}),
    ...(existsSync(portableAdb) && !baseEnv.ADB ? { ADB: portableAdb } : {}),
  };
  if (extraDirs.length === 0) {
    return nextEnv;
  }
  const pathKey = Object.keys(nextEnv).find((key) => key.toLowerCase() === 'path') || (process.platform === 'win32' ? 'Path' : 'PATH');
  const currentPath = nextEnv[pathKey] || '';
  nextEnv[pathKey] = [...extraDirs, currentPath].filter(Boolean).join(path.delimiter);
  return nextEnv;
}

function quoteCmdArg(arg) {
  if (!/[\s&|<>^()%!"]/.test(arg)) return arg;
  return `"${arg.replace(/"/g, '\\"')}"`;
}

function resolveJavaExecutable(env) {
  if (env.JAVA_HOME) {
    const candidate = path.join(env.JAVA_HOME.replace(/^"|"$/g, ''), 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
    if (existsSync(candidate)) return candidate;
  }
  return process.platform === 'win32' ? 'java.exe' : 'java';
}

function spawnTool(binary, args, options) {
  // On Windows, running maestro.bat via cmd.exe breaks URLs containing '&' (such as Expo Go query params).
  // When using the local Maestro installation, invoke its JVM entrypoint directly with exact argv passing.
  if (process.platform === 'win32' && /\.(bat|cmd)$/i.test(binary)) {
    const maestroHome = path.resolve(path.dirname(binary), '..');
    const maestroLib = path.join(maestroHome, 'lib');
    if (path.basename(binary).toLowerCase() === 'maestro.bat' && existsSync(maestroLib)) {
      const javaExe = resolveJavaExecutable(options.env || process.env);
      return spawnSync(
        javaExe,
        ['-Dfile.encoding=UTF-8', '--enable-native-access=ALL-UNNAMED', '-classpath', path.join(maestroLib, '*'), 'maestro.cli.AppKt', ...args],
        options,
      );
    }
    return spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', [binary, ...args].map(quoteCmdArg).join(' ')], {
      ...options,
      windowsVerbatimArguments: true,
    });
  }
  return spawnSync(binary, args, options);
}

export function resolveExecutable(name) {
  const isWin = process.platform === 'win32';
  if (name === 'maestro') {
    const portable = path.join(PORTABLE_MAESTRO_BIN_DIR, isWin ? 'maestro.bat' : 'maestro');
    if (existsSync(portable)) return portable;
    return isWin ? 'maestro.bat' : 'maestro';
  }
  if (name === 'adb') {
    const portable = path.join(PORTABLE_PLATFORM_TOOLS_DIR, isWin ? 'adb.exe' : 'adb');
    if (existsSync(portable)) return portable;
    return isWin ? 'adb.exe' : 'adb';
  }
  if (name === 'scrcpy') {
    const portable = path.join(PORTABLE_SCRCPY_DIR, isWin ? 'scrcpy.exe' : 'scrcpy');
    if (existsSync(portable)) return portable;
    return isWin ? 'scrcpy.exe' : 'scrcpy';
  }
  return name;
}

export function parseMaestroArgs(argv, env = process.env) {
  const options = {
    suite: 'all',
    tag: null,
    excludeTag: null,
    flow: null,
    appId: env.MAESTRO_APP_ID || DEFAULT_APP_ID,
    expoUrl: env.MAESTRO_EXPO_URL || '',
    resetTestEmail: env.MAESTRO_RESET_TEST_EMAIL || DEFAULT_RESET_EMAIL,
    format: env.MAESTRO_REPORT_FORMAT || 'junit',
    outputDir: env.MAESTRO_REPORT_DIR || DEFAULT_REPORT_DIR,
    device: env.MAESTRO_DEVICE || null,
    warmStart: env.MAESTRO_WARM_START === 'true',
    usb: false,
    emulator: false,
    shards: null,
    record: false,
    recordHd: false,
    recordFile: null,
    mirror: false,
    studio: false,
    dryRun: false,
    check: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--check') {
      options.check = true;
    } else if (arg === '--studio' || arg === '--ui') {
      options.studio = true;
    } else if (arg === '--warm-start') {
      options.warmStart = true;
    } else if (arg === '--cold-start') {
      options.warmStart = false;
    } else if (arg === '--usb') {
      options.usb = true;
    } else if (arg === '--emulator') {
      options.emulator = true;
    } else if (arg === '--record') {
      options.record = true;
    } else if (arg === '--record-hd') {
      options.record = true;
      options.recordHd = true;
    } else if (arg === '--record-file' && argv[i + 1]) {
      options.record = true;
      options.recordFile = path.resolve(PROJECT_ROOT, argv[++i]);
    } else if (arg === '--mirror') {
      options.mirror = true;
    } else if (arg === '--suite' && argv[i + 1]) {
      options.suite = argv[++i];
    } else if (arg === '--tag' && argv[i + 1]) {
      options.tag = argv[++i];
    } else if (arg === '--exclude-tag' && argv[i + 1]) {
      options.excludeTag = argv[++i];
    } else if (arg === '--shards' && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (!Number.isInteger(parsed) || parsed < 1) {
        throw new Error(`Invalid --shards "${argv[i]}". Must be a positive integer.`);
      }
      options.shards = parsed;
    } else if (arg === '--flow' && argv[i + 1]) {
      options.flow = argv[++i];
    } else if (arg === '--app-id' && argv[i + 1]) {
      options.appId = argv[++i];
    } else if (arg === '--expo-url' && argv[i + 1]) {
      options.expoUrl = argv[++i];
    } else if (arg === '--format' && argv[i + 1]) {
      options.format = argv[++i];
    } else if (arg === '--output' && argv[i + 1]) {
      options.outputDir = path.resolve(PROJECT_ROOT, argv[++i]);
    } else if (arg === '--device' && argv[i + 1]) {
      options.device = argv[++i];
    } else {
      throw new Error(`Unknown or incomplete option: ${arg}`);
    }
  }

  if (options.usb && options.emulator) {
    throw new Error('Cannot combine --usb and --emulator at the same time.');
  }

  if ((options.usb || options.emulator) && !options.expoUrl && options.appId === DEFAULT_APP_ID) {
    options.expoUrl = DEFAULT_LOCAL_EXPO_URL;
  }

  if (!Object.prototype.hasOwnProperty.call(SUITE_TAG_MAP, options.suite)) {
    throw new Error(`Invalid --suite "${options.suite}". Allowed: ${Object.keys(SUITE_TAG_MAP).join(', ')}.`);
  }

  if (!['junit', 'html', 'html-detailed', 'noop'].includes(options.format)) {
    throw new Error(`Invalid --format "${options.format}". Allowed: junit, html, html-detailed, noop.`);
  }

  return options;
}

export function resolveMaestroStudioDesktop(env = process.env) {
  if (env.MAESTRO_STUDIO_PATH && existsSync(env.MAESTRO_STUDIO_PATH)) {
    return env.MAESTRO_STUDIO_PATH;
  }

  if (process.platform === 'win32') {
    const candidates = [
      env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs', 'Maestro Studio', 'Maestro Studio.exe'),
      env.ProgramFiles && path.join(env.ProgramFiles, 'Maestro Studio', 'Maestro Studio.exe'),
      path.join('D:', 'Maestro', 'Maestro Studio', 'Maestro Studio.exe'),
    ].filter(Boolean);
    for (const candidate of candidates) {
      if (existsSync(candidate)) return candidate;
    }

    const shortcutDirs = [
      env.APPDATA && path.join(env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Maestro Studio.lnk'),
      env.USERPROFILE && path.join(env.USERPROFILE, 'Desktop', 'Maestro Studio.lnk'),
    ].filter((entry) => entry && existsSync(entry));

    for (const lnk of shortcutDirs) {
      const resolved = spawnSync(
        'powershell.exe',
        ['-NoProfile', '-Command', `(New-Object -ComObject WScript.Shell).CreateShortcut('${lnk.replace(/'/g, "''")}').TargetPath`],
        { stdio: 'pipe', encoding: 'utf8' },
      );
      const targetPath = (resolved.stdout || '').trim();
      if (targetPath && existsSync(targetPath)) return targetPath;
    }
    return null;
  }

  if (process.platform === 'darwin') {
    const appPath = '/Applications/Maestro Studio.app';
    return existsSync(appPath) ? appPath : null;
  }

  return null;
}

export function buildScrcpyCommandArgs(options, { headless = true } = {}) {
  const executable = resolveExecutable('scrcpy');
  const defaultFileName = headless
    ? `maestro-${options.tag || options.suite}.mp4`
    : 'maestro-studio-recording.mp4';
  const recordFile = options.recordFile || path.join(options.outputDir, defaultFileName);

  const args = [];
  if (options.device) {
    args.push('-s', options.device);
  }
  if (headless) {
    args.push('--no-window');
  }
  if (options.recordHd) {
    args.push('--no-audio', '--max-size=1080', '--video-bit-rate=4M', '--record', recordFile);
  } else {
    // Lighter profile keeps vertical mobile video crisp while minimizing CPU/Wi-Fi overhead on budget Android devices.
    args.push('--no-audio', '--max-size=720', '--max-fps=15', '--video-bit-rate=1M', '--record', recordFile);
  }

  return { executable, args, recordFile };
}

export function buildMaestroCommandArgs(options) {
  if (options.studio) {
    const studioExe = resolveMaestroStudioDesktop();
    return {
      executable: studioExe || 'Maestro Studio',
      args: [MAESTRO_ROOT],
      target: null,
      isStudioDesktop: true,
    };
  }

  const executable = resolveExecutable('maestro');
  const target = options.flow
    ? path.resolve(PROJECT_ROOT, options.flow)
    : MAESTRO_ROOT;

  const args = [];
  if (options.device) {
    args.push('--device', options.device);
  }
  args.push('test');

  const effectiveTag = options.tag || SUITE_TAG_MAP[options.suite];
  if (effectiveTag) {
    args.push('--include-tags', effectiveTag);
  }
  if (options.excludeTag) {
    args.push('--exclude-tags', options.excludeTag);
  }
  if (options.shards && options.shards > 1) {
    args.push('--shards', String(options.shards));
  }

  if (options.format !== 'noop') {
    const ext = options.format.startsWith('html') ? 'html' : 'xml';
    const reportName = `maestro-${options.tag || options.suite}.${ext}`;
    const artifactsDir = path.join(options.outputDir, 'artifacts');
    args.push(
      '--format', options.format.toUpperCase(),
      '--output', path.join(options.outputDir, reportName),
      '--test-output-dir', artifactsDir,
    );
  }

  args.push(
    '-e', `APP_ID=${options.appId}`,
    '-e', `EXPO_URL=${options.expoUrl}`,
    '-e', `RESET_TEST_EMAIL=${options.resetTestEmail}`,
    ...(options.warmStart ? ['-e', 'WARM_START=true'] : []),
    target,
  );

  return { executable, args, target };
}

function findCommand(candidates, childEnv) {
  for (const bin of candidates) {
    const result = spawnTool(bin, ['--version'], {
      stdio: 'pipe',
      encoding: 'utf8',
      env: childEnv,
    });
    if (!result.error && result.status === 0) {
      const lines = (result.stdout || result.stderr || '')
        .trim()
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('Anonymous analytics'));
      return { binary: bin, version: lines[0] || 'installed' };
    }
  }
  return null;
}

function waitForProcessExit(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.off('exit', onExit);
      resolve(false);
    }, timeoutMs);
    function onExit() {
      clearTimeout(timer);
      resolve(true);
    }
    child.once('exit', onExit);
  });
}

async function stopScrcpyGracefully(scrcpyChild, device, childEnv) {
  if (!scrcpyChild || scrcpyChild.exitCode !== null) return;
  const adb = resolveExecutable('adb');
  const adbArgs = [...(device ? ['-s', device] : []), 'shell', 'pkill -f com.genymobile.scrcpy.Server'];
  // Stopping the Android-side scrcpy server ends the stream with EOF so scrcpy flushes MP4 moov headers cleanly on Windows.
  spawnTool(adb, adbArgs, { stdio: 'pipe', encoding: 'utf8', env: childEnv });
  const exitedCleanly = await waitForProcessExit(scrcpyChild, 10_000);
  if (!exitedCleanly) {
    try {
      scrcpyChild.kill();
    } catch {
      // Ignore already-exited child errors.
    }
  }
}

export function listConnectedAndroidDevices(childEnv = buildChildEnv()) {
  const adb = resolveExecutable('adb');
  const result = spawnTool(adb, ['devices'], { stdio: 'pipe', encoding: 'utf8', env: childEnv });
  if (result.error || result.status !== 0) return [];
  return (result.stdout || '')
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => /\tdevice$/.test(line))
    .map((line) => line.split(/\s+/)[0]);
}

export function selectDeviceForMode(devices, { usb = false, emulator = false } = {}) {
  if (emulator) {
    return devices.find((id) => id.startsWith('emulator-')) || null;
  }
  if (usb) {
    return devices.find((id) => !id.startsWith('emulator-') && !/:\d+$/.test(id)) || null;
  }
  return devices[0] || null;
}

function setupAdbReversePorts(device, childEnv, ports = [8081, 5080]) {
  const adb = resolveExecutable('adb');
  for (const port of ports) {
    const args = [...(device ? ['-s', device] : []), 'reverse', `tcp:${port}`, `tcp:${port}`];
    const res = spawnTool(adb, args, { stdio: 'pipe', encoding: 'utf8', env: childEnv });
    if (res.error || res.status !== 0) {
      console.warn(`Warning: adb reverse tcp:${port} failed for ${device || 'default device'}: ${(res.stderr || '').trim()}`);
    } else {
      console.log(`ADB reverse ready (${device || 'default'}): tcp:${port} -> tcp:${port}`);
    }
  }
}

function printUsage() {
  console.log([
    'AgriVision Mobile Maestro E2E Runner',
    '',
    'Usage: node scripts/run-maestro.mjs [options]',
    '',
    'Options:',
    '  --suite <all|smoke|guest|authenticated>  Select predefined tag suite (default: all)',
    '  --tag <tag>                              Override Maestro --include-tags filter',
    '  --exclude-tag <tag>                      Pass Maestro --exclude-tags filter (e.g. logout)',
    '  --flow <relative-path>                   Run a single flow YAML file',
    '  --warm-start                             Skip Expo Go cold relaunch between consecutive flows (~80-95s faster/flow)',
    '  --cold-start                             Force clean cold relaunch before every flow (default)',
    '  --usb                                    Auto-select USB Android device + run adb reverse 8081/5080 + localhost Expo URL',
    '  --emulator                               Auto-select running Android Emulator + run adb reverse 8081/5080 + localhost Expo URL',
    '  --shards <N>                             Run flows in parallel across N connected devices/emulators',
    '  --record                                 Record Android screen to MP4 via scrcpy (lightweight 720p/15fps/1M)',
    '  --record-hd                              Record Android screen in higher quality (1080p/4M)',
    '  --record-file <relative-path>            Custom MP4 output path (implies --record)',
    '  --mirror                                 Open live scrcpy mirror window and save MP4 (use alongside Maestro Studio)',
    '  --studio, --ui                           Launch Maestro Studio Desktop UI mode',
    '  --app-id <id>                            Target appId (default: MAESTRO_APP_ID or host.exp.exponent)',
    '  --expo-url <exp://...>                   Optional Expo Go URL (default: MAESTRO_EXPO_URL)',
    '  --device <udid>                          Target specific emulator/device ID',
    '  --format <junit|html|html-detailed|noop> Report format (default: junit)',
    '  --output <dir>                           Report output directory (default: dist/maestro-report)',
    '  --dry-run                                Print exact maestro command without executing',
    '  --check                                  Check Maestro CLI, ADB, scrcpy, devices, and config presence',
    '  -h, --help                               Show this help text',
  ].join('\n'));
}

function runEnvironmentCheck() {
  const childEnv = buildChildEnv();
  const maestroCandidates = [...new Set([resolveExecutable('maestro'), ...(process.platform === 'win32' ? ['maestro', 'maestro.bat'] : ['maestro'])])];
  const adbCandidates = [...new Set([resolveExecutable('adb'), ...(process.platform === 'win32' ? ['adb', 'adb.exe'] : ['adb'])])];
  const scrcpyCandidates = [...new Set([resolveExecutable('scrcpy'), ...(process.platform === 'win32' ? ['scrcpy', 'scrcpy.exe'] : ['scrcpy'])])];

  const maestro = findCommand(maestroCandidates, childEnv);
  const adb = findCommand(adbCandidates, childEnv);
  const scrcpy = findCommand(scrcpyCandidates, childEnv);
  const hasConfig = existsSync(path.join(MAESTRO_ROOT, 'config.yaml'));

  console.log(`Maestro workspace config: ${hasConfig ? 'OK' : 'MISSING'} (${MAESTRO_ROOT})`);
  console.log(`Maestro CLI: ${maestro ? `OK (${maestro.version}) [${maestro.binary}]` : 'NOT FOUND — see tests/e2e/maestro/README.md'}`);
  console.log(`ADB CLI: ${adb ? `OK (${adb.version}) [${adb.binary}]` : 'NOT FOUND (required for Android emulator/device)'}`);
  console.log(`scrcpy CLI: ${scrcpy ? `OK (${scrcpy.version}) [${scrcpy.binary}]` : 'NOT FOUND (optional; needed for --record / --mirror)'}`);

  if (adb) {
    const devices = spawnTool(adb.binary, ['devices', '-l'], {
      stdio: 'pipe',
      encoding: 'utf8',
      env: childEnv,
    });
    if (!devices.error && devices.status === 0) {
      console.log('\nConnected Android devices:');
      console.log((devices.stdout || '').trim());
    }
  }

  if (!hasConfig || !maestro) {
    process.exitCode = 1;
  }
}

async function main() {
  const options = parseMaestroArgs(process.argv.slice(2));
  if (options.help) {
    printUsage();
    return;
  }
  if (options.check) {
    runEnvironmentCheck();
    return;
  }

  const childEnv = buildChildEnv();

  if (!options.dryRun && !options.studio && (options.usb || options.emulator)) {
    const connected = listConnectedAndroidDevices(childEnv);
    if (!options.device) {
      const matched = selectDeviceForMode(connected, { usb: options.usb, emulator: options.emulator });
      if (!matched) {
        console.error(
          options.emulator
            ? 'No running Android Emulator found (emulator-*). Start one first with: .\\pnpm.ps1 emulator:start'
            : 'No USB Android device found. Plug in your phone with USB Debugging enabled and accept the RSA prompt.',
        );
        process.exitCode = 1;
        return;
      }
      options.device = matched;
    }
    setupAdbReversePorts(options.device, childEnv);
  }

  if (options.mirror) {
    const scrcpyCmd = buildScrcpyCommandArgs(options, { headless: false });
    if (options.dryRun) {
      console.log([scrcpyCmd.executable, ...scrcpyCmd.args].join(' '));
      return;
    }
    const scrcpy = findCommand([...new Set([scrcpyCmd.executable, 'scrcpy'])], childEnv);
    if (!scrcpy) {
      console.error('scrcpy is not installed. Put portable scrcpy in reactNative/.tools/scrcpy/ or on PATH.');
      process.exitCode = 1;
      return;
    }
    mkdirSync(path.dirname(scrcpyCmd.recordFile), { recursive: true });
    console.log(`Starting live scrcpy mirror & recording to: ${scrcpyCmd.recordFile}`);
    console.log('Close the scrcpy window when done to finalize the MP4, then run: .\\pnpm.ps1 test:e2e:maestro:gallery');
    const mirrorResult = spawnTool(scrcpy.binary, scrcpyCmd.args, {
      cwd: PROJECT_ROOT,
      env: childEnv,
      stdio: 'inherit',
    });
    process.exitCode = mirrorResult.status ?? 0;
    return;
  }

  const { executable, args, target, isStudioDesktop } = buildMaestroCommandArgs(options);
  if (target && !existsSync(target)) {
    throw new Error(`Maestro target does not exist: ${target}`);
  }

  const renderedCommand = [executable, ...args].join(' ');
  if (options.dryRun) {
    console.log(renderedCommand);
    if (options.record) {
      const scrcpyCmd = buildScrcpyCommandArgs(options, { headless: true });
      console.log(`# record: ${[scrcpyCmd.executable, ...scrcpyCmd.args].join(' ')}`);
    }
    return;
  }

  if (isStudioDesktop) {
    if (!existsSync(executable)) {
      console.error('Maestro Studio desktop app was not found.');
      console.error('Maestro 2.x moved UI mode out of the CLI into Maestro Studio Desktop (https://studio.maestro.dev/MaestroStudio.exe).');
      console.error('Install it or set MAESTRO_STUDIO_PATH to your Maestro Studio executable.');
      process.exitCode = 1;
      return;
    }
    console.log(`Launching Maestro Studio Desktop: ${executable}`);
    console.log(`Workspace folder: ${MAESTRO_ROOT}`);
    console.log(`ANDROID_HOME (process-only): ${childEnv.ANDROID_HOME || '(system default)'}`);
    const child = process.platform === 'darwin'
      ? spawn('open', ['-a', executable], { cwd: PROJECT_ROOT, env: childEnv, detached: true, stdio: 'ignore' })
      : spawn(executable, [], { cwd: PROJECT_ROOT, env: childEnv, detached: true, stdio: 'ignore' });
    child.unref();
    return;
  }

  const maestroCandidates = [...new Set([executable, ...(process.platform === 'win32' ? ['maestro', 'maestro.bat'] : ['maestro'])])];
  const maestro = findCommand(maestroCandidates, childEnv);
  if (!maestro) {
    console.error('Maestro CLI is not installed or not on PATH.');
    console.error('Install Maestro (https://maestro.mobile.dev) and verify with: node scripts/run-maestro.mjs --check');
    process.exitCode = 1;
    return;
  }

  if (options.format !== 'noop' || options.record) {
    mkdirSync(options.outputDir, { recursive: true });
  }

  let scrcpyChild = null;
  let recordFile = null;
  if (options.record) {
    const scrcpyCmd = buildScrcpyCommandArgs(options, { headless: true });
    const scrcpy = findCommand([...new Set([scrcpyCmd.executable, 'scrcpy'])], childEnv);
    if (!scrcpy) {
      console.error('scrcpy is required for --record but was not found in reactNative/.tools/scrcpy/ or on PATH.');
      process.exitCode = 1;
      return;
    }
    recordFile = scrcpyCmd.recordFile;
    mkdirSync(path.dirname(recordFile), { recursive: true });
    console.log(`Starting background screen recording (scrcpy) -> ${recordFile}`);
    scrcpyChild = spawn(scrcpy.binary, scrcpyCmd.args, {
      cwd: PROJECT_ROOT,
      env: childEnv,
      stdio: 'ignore',
    });
  }

  try {
    console.log(`Running: ${maestro.binary} ${args.join(' ')}`);
    const child = spawnTool(maestro.binary, args, {
      cwd: PROJECT_ROOT,
      env: childEnv,
      stdio: 'inherit',
    });

    if (child.error) {
      throw child.error;
    }
    process.exitCode = child.status ?? 1;
  } finally {
    if (scrcpyChild) {
      console.log('Finalizing MP4 recording via scrcpy...');
      await stopScrcpyGracefully(scrcpyChild, options.device, childEnv);
      if (recordFile && existsSync(recordFile) && statSync(recordFile).size > 0) {
        const sizeMb = (statSync(recordFile).size / (1024 * 1024)).toFixed(2);
        console.log(`Saved video recording (${sizeMb} MB): ${recordFile}`);
      } else {
        console.warn(`Warning: video file was not finalized or is empty (${recordFile}).`);
      }
    }
  }
}

const isDirectEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectEntry) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
