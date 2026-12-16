import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildEmulatorLaunchArgs, DEFAULT_AVD_NAME } from '../../scripts/android-emulator.mjs';
import { groupScreenshotsByFlow, parseScreenshotFilename, renderGalleryHtml } from '../../scripts/build-maestro-gallery.mjs';
import { buildMaestroCommandArgs, buildScrcpyCommandArgs, parseMaestroArgs, selectDeviceForMode } from '../../scripts/run-maestro.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const SRC_ROOT = path.join(PROJECT_ROOT, 'src');
const MAESTRO_ROOT = path.join(__dirname, 'maestro');
const FLOWS_DIR = path.join(MAESTRO_ROOT, 'flows');
const SUBFLOWS_DIR = path.join(MAESTRO_ROOT, 'subflows');

function walkFiles(dir, predicate) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...walkFiles(fullPath, predicate));
    } else if (predicate(fullPath)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function collectSourceTestIds() {
  const sourceFiles = walkFiles(SRC_ROOT, (filePath) => /\.(ts|tsx)$/.test(filePath));
  const staticIds = new Set();
  const dynamicPatterns = [];

  for (const filePath of sourceFiles) {
    const content = readFileSync(filePath, 'utf8');

    for (const match of content.matchAll(/testID="([^"]+)"/g)) {
      staticIds.add(match[1]);
    }
    for (const match of content.matchAll(/testID=\{[^}]*['"]([a-z0-9-]+)['"][^}]*\}/g)) {
      const inner = match[0];
      for (const lit of inner.matchAll(/['"]([a-z0-9-]+)['"]/g)) {
        staticIds.add(lit[1]);
      }
    }
    for (const match of content.matchAll(/testID=\{`([^`]+)`\}/g)) {
      const template = match[1];
      const regexText = `^${template.replace(/\$\{[^}]+\}/g, '[a-z0-9-]+')}$`;
      dynamicPatterns.push(new RegExp(regexText));
    }
    // SupportScreen defaults testID = 'support-screen'
    for (const match of content.matchAll(/testID\s*=\s*'([a-z0-9-]+)'/g)) {
      staticIds.add(match[1]);
    }
  }

  return {
    has(id) {
      if (staticIds.has(id)) return true;
      return dynamicPatterns.some((pattern) => pattern.test(id));
    },
    staticIds,
  };
}

function parseFlowSections(filePath) {
  const raw = readFileSync(filePath, 'utf8');
  const separatorIndex = raw.indexOf('\n---');
  assert.notEqual(separatorIndex, -1, `${path.basename(filePath)} must contain a "---" Maestro header separator`);
  const header = raw.slice(0, separatorIndex);
  const body = raw.slice(separatorIndex + 4);
  return { raw, header, body };
}

function extractReferencedIds(body) {
  const ids = [];
  for (const match of body.matchAll(/\bid:\s*["']([^"'${}]+)["']/g)) {
    // Skip OS-level regex selectors (e.g., Android system photo picker thumbnails)
    if (match[1].includes('.*')) continue;
    ids.push(match[1]);
  }
  for (const match of body.matchAll(/\b(?:TAB_ID|SCREEN_ID):\s*["']([^"'${}]+)["']/g)) {
    ids.push(match[1]);
  }
  return ids;
}

function extractSubflowPaths(filePath, body) {
  const paths = [];
  for (const match of body.matchAll(/runFlow:\s*([^\s#]+\.ya?ml)/g)) {
    paths.push(path.resolve(path.dirname(filePath), match[1]));
  }
  for (const match of body.matchAll(/file:\s*([^\s#]+\.ya?ml)/g)) {
    paths.push(path.resolve(path.dirname(filePath), match[1]));
  }
  return paths;
}

describe('Maestro E2E suite contracts', () => {
  const flowFiles = walkFiles(FLOWS_DIR, (filePath) => filePath.endsWith('.yaml'));
  const subflowFiles = walkFiles(SUBFLOWS_DIR, (filePath) => filePath.endsWith('.yaml'));

  it('keeps config.yaml flowsOrder in exact 1:1 parity with flows/*.yaml', () => {
    const configPath = path.join(MAESTRO_ROOT, 'config.yaml');
    assert.ok(existsSync(configPath), 'config.yaml must exist');
    const configText = readFileSync(configPath, 'utf8');
    const orderedFlowNames = [...configText.matchAll(/^\s*-\s+([0-9]{2}_[a-z0-9_]+)\s*$/gm)].map((m) => m[1]);
    const diskFlowNames = flowFiles.map((filePath) => path.basename(filePath, '.yaml'));

    assert.equal(orderedFlowNames.length, 15, 'Expected 15 E2E flows in config.yaml');
    assert.deepEqual(
      orderedFlowNames,
      diskFlowNames,
      'config.yaml executionOrder.flowsOrder must match tests/e2e/maestro/flows/*.yaml exactly',
    );
  });

  it('gives every flow valid appId, unique MOB-E2E ID, auth-mode tag, and priority tag', () => {
    const seenIds = new Set();

    for (const filePath of flowFiles) {
      const fileName = path.basename(filePath);
      const { header, body } = parseFlowSections(filePath);

      assert.match(header, /^appId:\s*(\$\{APP_ID\}|host\.exp\.exponent)\s*$/m, `${fileName} must declare a valid appId`);

      const nameMatch = header.match(/^name:\s*"((MOB-E2E-(\d{2})) - [^"]+)"$/m);
      assert.ok(nameMatch, `${fileName} must declare Windows-safe name: "MOB-E2E-XX - ..."`);
      assert.doesNotMatch(nameMatch[1], /[<>:"/\\|?*]/, `${fileName} flow name must not contain Windows-illegal path characters`);
      assert.equal(fileName.slice(0, 2), nameMatch[3], `${fileName} prefix must match ${nameMatch[2]}`);
      assert.ok(!seenIds.has(nameMatch[2]), `Duplicate flow ID ${nameMatch[2]}`);
      seenIds.add(nameMatch[2]);

      const tags = [...header.matchAll(/^\s*-\s+([a-z0-9-]+)\s*$/gm)].map((m) => m[1]);
      const hasGuest = tags.includes('guest');
      const hasAuth = tags.includes('authenticated');
      assert.notEqual(hasGuest, hasAuth, `${fileName} must be tagged with exactly one of "guest" or "authenticated"`);
      assert.ok(tags.includes('p0') || tags.includes('p1'), `${fileName} must include priority tag p0 or p1`);
      assert.ok(body.trim().length > 0, `${fileName} must contain Maestro steps`);
    }
  });

  it('resolves every referenced subflow path and validates subflow headers', () => {
    assert.ok(subflowFiles.length >= 5, 'Expected reusable subflows in tests/e2e/maestro/subflows/');
    for (const subflowPath of subflowFiles) {
      const { header } = parseFlowSections(subflowPath);
      assert.match(header, /^appId:\s*(\$\{APP_ID\}|host\.exp\.exponent)\s*$/m, `${path.basename(subflowPath)} must declare a valid appId`);
    }

    for (const filePath of [...flowFiles, ...subflowFiles]) {
      const { body } = parseFlowSections(filePath);
      for (const referencedPath of extractSubflowPaths(filePath, body)) {
        assert.ok(
          existsSync(referencedPath),
          `${path.basename(filePath)} references missing subflow ${path.relative(MAESTRO_ROOT, referencedPath)}`,
        );
      }
    }
  });

  it('verifies every Maestro id selector exists as a testID in reactNative/src', () => {
    const sourceTestIds = collectSourceTestIds();
    const missing = [];

    for (const filePath of [...flowFiles, ...subflowFiles]) {
      const { body } = parseFlowSections(filePath);
      for (const id of extractReferencedIds(body)) {
        if (!sourceTestIds.has(id)) {
          missing.push(`${path.basename(filePath)} -> id "${id}"`);
        }
      }
    }

    assert.deepEqual(missing, [], `Maestro references testIDs missing from reactNative/src:\n${missing.join('\n')}`);
  });

  it('enforces no CAPTCHA solving/bypass and no hardcoded wait/sleep anti-patterns', () => {
    for (const filePath of [...flowFiles, ...subflowFiles]) {
      const fileName = path.basename(filePath);
      const content = readFileSync(filePath, 'utf8');
      assert.doesNotMatch(content, /copyTextFrom[\s\S]*login-captcha-code/, `${fileName} must never extract CAPTCHA text`);
      assert.doesNotMatch(content, /\bwaitForAnimationToEnd:\s*\n\s*timeout:/, `${fileName} uses unsafe animation wait`);
      assert.doesNotMatch(content, /password123|admin@agrivision/i, `${fileName} must not contain real/seeded credentials`);
    }
  });
});

describe('Maestro runner CLI', () => {
  it('builds standard maestro test arguments for suites, tags, and custom flows', () => {
    const smokeOptions = parseMaestroArgs(['--suite', 'smoke', '--format', 'junit'], {
      MAESTRO_APP_ID: 'com.agrivision.mobile',
      MAESTRO_EXPO_URL: '',
    });
    const smokeCmd = buildMaestroCommandArgs(smokeOptions);
    assert.ok(smokeCmd.args.includes('test'));
    assert.ok(smokeCmd.args.includes('--include-tags'));
    assert.equal(smokeCmd.args[smokeCmd.args.indexOf('--include-tags') + 1], 'smoke');
    assert.ok(smokeCmd.args.includes('APP_ID=com.agrivision.mobile'));
    assert.ok(smokeCmd.args.includes('--format'));
    assert.equal(smokeCmd.args[smokeCmd.args.indexOf('--format') + 1], 'JUNIT');

    const flowOptions = parseMaestroArgs(
      ['--flow', 'tests/e2e/maestro/flows/01_startup_welcome_guest.yaml', '--format', 'html', '--device', 'emulator-5554'],
      {},
    );
    const flowCmd = buildMaestroCommandArgs(flowOptions);
    assert.ok(flowCmd.args.includes('--device'));
    assert.equal(flowCmd.args[flowCmd.args.indexOf('--device') + 1], 'emulator-5554');
    assert.equal(flowCmd.args[flowCmd.args.indexOf('--format') + 1], 'HTML');
    assert.ok(flowCmd.target.endsWith(path.join('flows', '01_startup_welcome_guest.yaml')));

    const studioOptions = parseMaestroArgs(['--studio'], {});
    const studioCmd = buildMaestroCommandArgs(studioOptions);
    assert.equal(studioCmd.isStudioDesktop, true);
    assert.equal(studioCmd.target, null);
    assert.ok(studioCmd.args[0].endsWith(path.join('tests', 'e2e', 'maestro')));

    const recordOptions = parseMaestroArgs(['--suite', 'smoke', '--record', '--device', '192.0.2.10:5555'], {});
    assert.equal(recordOptions.record, true);
    const scrcpyHeadless = buildScrcpyCommandArgs(recordOptions, { headless: true });
    assert.ok(scrcpyHeadless.args.includes('--no-window'));
    assert.ok(scrcpyHeadless.args.includes('--max-size=720'));
    assert.ok(scrcpyHeadless.args.includes('--max-fps=15'));
    assert.ok(scrcpyHeadless.args.includes('--record'));
    assert.equal(scrcpyHeadless.args[scrcpyHeadless.args.indexOf('-s') + 1], '192.0.2.10:5555');
    assert.ok(scrcpyHeadless.recordFile.endsWith('maestro-smoke.mp4'));

    const fastUsbOptions = parseMaestroArgs(['--suite', 'authenticated', '--usb', '--warm-start', '--exclude-tag', 'logout', '--shards', '2'], {});
    assert.equal(fastUsbOptions.warmStart, true);
    assert.equal(fastUsbOptions.usb, true);
    assert.match(fastUsbOptions.expoUrl, /^exp:\/\/127\.0\.0\.1:8081/);
    const fastUsbCmd = buildMaestroCommandArgs(fastUsbOptions);
    assert.ok(fastUsbCmd.args.includes('WARM_START=true'));
    assert.ok(fastUsbCmd.args.includes('--exclude-tags'));
    assert.equal(fastUsbCmd.args[fastUsbCmd.args.indexOf('--exclude-tags') + 1], 'logout');
    assert.ok(fastUsbCmd.args.includes('--shards'));
    assert.equal(fastUsbCmd.args[fastUsbCmd.args.indexOf('--shards') + 1], '2');

    assert.equal(selectDeviceForMode(['192.0.2.10:5555', 'MOCK_USB_DEVICE_01', 'emulator-5554'], { usb: true }), 'MOCK_USB_DEVICE_01');
    assert.equal(selectDeviceForMode(['192.0.2.10:5555', 'MOCK_USB_DEVICE_01', 'emulator-5554'], { emulator: true }), 'emulator-5554');

    const emuArgs = buildEmulatorLaunchArgs({ headless: true });
    assert.ok(emuArgs.includes(DEFAULT_AVD_NAME));
    assert.ok(emuArgs.includes('-no-window'));
    assert.ok(emuArgs.includes('-no-boot-anim'));

    const mirrorOptions = parseMaestroArgs(['--mirror', '--device', '192.0.2.10:5555'], {});
    const scrcpyMirror = buildScrcpyCommandArgs(mirrorOptions, { headless: false });
    assert.ok(!scrcpyMirror.args.includes('--no-window'));
    assert.ok(scrcpyMirror.recordFile.endsWith('maestro-studio-recording.mp4'));
  });

  it('rejects invalid suite, shards, mode, and report format arguments', () => {
    assert.throws(() => parseMaestroArgs(['--suite', 'unknown'], {}), /Invalid --suite/);
    assert.throws(() => parseMaestroArgs(['--format', 'csv'], {}), /Invalid --format/);
    assert.throws(() => parseMaestroArgs(['--shards', '0'], {}), /Invalid --shards/);
    assert.throws(() => parseMaestroArgs(['--usb', '--emulator'], {}), /Cannot combine --usb and --emulator/);
  });

  it('executes --dry-run cleanly via scripts/run-maestro.mjs', () => {
    const output = execFileSync(
      process.execPath,
      [path.join(PROJECT_ROOT, 'scripts', 'run-maestro.mjs'), '--suite', 'guest', '--dry-run'],
      { cwd: PROJECT_ROOT, encoding: 'utf8' },
    );
    assert.match(output, /maestro(\.bat)? test --include-tags guest/);
    assert.match(output, /-e APP_ID=host\.exp\.exponent/);
  });
});

describe('Maestro visual storyboard gallery', () => {
  it('parses numbered screenshot filenames, orders by flow and step, and renders slideshow HTML', () => {
    const sample = [
      { fileName: '03_02_login_controls_toggled.png', relativeSrc: 'gallery-assets/03_02.png', capturedAt: '21:00:02' },
      { fileName: '01_01_welcome_initial.png', relativeSrc: 'gallery-assets/01_01.png', capturedAt: '21:00:00' },
      { fileName: '03_01_login_screen_initial.png', relativeSrc: 'gallery-assets/03_01.png', capturedAt: '21:00:01' },
    ].map((entry) => ({ ...entry, meta: parseScreenshotFilename(entry.fileName) }));

    const { sorted, groups } = groupScreenshotsByFlow(sample);
    assert.deepEqual(
      sorted.map((item) => item.fileName),
      ['01_01_welcome_initial.png', '03_01_login_screen_initial.png', '03_02_login_controls_toggled.png'],
    );
    assert.equal(groups.length, 2);
    assert.equal(groups[0].flowId, 'MOB-E2E-01');
    assert.equal(groups[1].flowId, 'MOB-E2E-03');
    assert.equal(groups[1].items.length, 2);

    const html = renderGalleryHtml({
      groups,
      sorted,
      sourceDir: 'synthetic',
      generatedAt: '2026-12-12 21:20',
      video: {
        fileName: 'maestro-smoke.mp4',
        relativeSrc: 'gallery-assets/maestro-smoke.mp4',
        sizeLabel: '4.25 MB',
        capturedAt: '2026-12-12 21:20',
      },
    });
    assert.match(html, /AgriVision Mobile E2E — Visual Storyboard/);
    assert.match(html, /Tự phát \(Slideshow\)/);
    assert.match(html, /Màn hình Chào mừng sau khởi động lạnh/);
    assert.match(html, /MOB-E2E-03/);
    assert.match(html, /<video controls playsinline preload="metadata" src="gallery-assets\/maestro-smoke\.mp4"><\/video>/);

    // Ensure embedded script JSON escapes `<` to prevent script breakout / local XSS
    const xssHtml = renderGalleryHtml({
      groups,
      sorted: [{ ...sorted[0], fileName: '</script><img onerror=alert(1)>' }],
      sourceDir: 'synthetic',
      generatedAt: '2026-12-12 21:20',
      video: {
        fileName: '</script>.mp4',
        relativeSrc: 'gallery-assets/test.mp4',
        sizeLabel: '1.00 MB',
        capturedAt: '2026-12-12 21:20',
      },
    });
    assert.doesNotMatch(xssHtml, /const slides = .*<\/script>/);
    assert.doesNotMatch(xssHtml, /const videos = .*<\/script>/);
    assert.match(xssHtml, /\\u003c\/script>/);
  });
});
