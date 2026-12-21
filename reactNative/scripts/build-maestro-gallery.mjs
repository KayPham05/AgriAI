import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DEFAULT_OUTPUT_DIR = path.join(PROJECT_ROOT, 'dist', 'maestro-report');
const DEFAULT_GALLERY_FILE = path.join(DEFAULT_OUTPUT_DIR, 'maestro-gallery.html');

const FLOW_TITLES = Object.freeze({
  '01': 'MOB-E2E-01 — Startup, Welcome & Device Settings (Guest)',
  '02': 'MOB-E2E-02 — Guest Diagnosis Trial Camera',
  '03': 'MOB-E2E-03 — Auth Login & Registration Validation',
  '04': 'MOB-E2E-04 — Forgot Password & Recovery',
  '05': 'MOB-E2E-05 — Guest Catalog Access Gate',
  '06': 'MOB-E2E-06 — Authenticated Home & 5-Tab Navigation',
  '07': 'MOB-E2E-07 — History List & Filter Sheet',
  '08': 'MOB-E2E-08 — Agricultural Profiles CRUD',
  '09': 'MOB-E2E-09 — Catalog Search & Bookmarks',
  '10': 'MOB-E2E-10 — Account Settings & Notifications',
  '11': 'MOB-E2E-11 — Real AI Tomato Leaf Diagnosis End-to-End',
  '12': 'MOB-E2E-12 — History Prediction Detail & Deletion',
  '13': 'MOB-E2E-13 — Catalog Detail & Bookmark Persistence',
  '14': 'MOB-E2E-14 — Help FAQ, Profile Edit & Notifications Read',
  '15': 'MOB-E2E-15 — Diagnosis Error Recovery & Session Logout',
});

const STEP_LABELS = Object.freeze({
  '01_01_welcome_initial': 'Màn hình Chào mừng sau khởi động lạnh',
  '01_02_device_settings_top': 'Mở Cài đặt thiết bị từ header',
  '01_03_device_settings_system_btn': 'Hiển thị nút Mở cài đặt hệ thống',
  '01_04_welcome_returned': 'Quay lại màn hình Chào mừng',
  '02_01_welcome_before_trial': 'Màn Chào mừng trước khi quét thử',
  '02_02_trial_camera_screen': 'Màn Quét lá AI (Camera / Fallback quyền)',
  '02_03_welcome_after_trial_back': 'Quay lại màn hình Chào mừng',
  '03_01_login_screen_initial': 'Màn Đăng nhập ban đầu',
  '03_02_login_controls_toggled': 'Bật Lưu đăng nhập, hiện mật khẩu & đổi CAPTCHA',
  '03_03_login_captcha_error': 'Cảnh báo khi gửi thiếu mã CAPTCHA',
  '03_04_register_tab_opened': 'Chuyển sang tab Đăng ký tài khoản',
  '03_05_register_password_mismatch': 'Cảnh báo mật khẩu nhập lại không khớp',
  '03_06_register_consent_error': 'Cảnh báo chưa đồng ý điều khoản',
  '04_01_forgot_password_screen': 'Màn hình Quên mật khẩu',
  '04_02_empty_email_error': 'Cảnh báo bỏ trống Email',
  '04_03_invalid_email_error': 'Cảnh báo sai định dạng Email',
  '04_04_recovery_code_step': 'Màn Kiểm tra email nhập mã khôi phục',
  '04_05_back_to_login': 'Quay lại màn Đăng nhập',
  '05_01_welcome_before_catalog': 'Màn Chào mừng trước khi bấm Tra cứu',
  '05_02_guest_catalog_login_gate': 'Chuyển hướng khách sang màn Đăng nhập',
  '05_03_welcome_after_back': 'Quay lại màn Chào mừng',
  '06_01_home_tab': 'Tab Trang chủ (Authenticated)',
  '06_02_catalog_tab': 'Tab Tra cứu',
  '06_03_diagnosis_tab': 'Tab Chẩn đoán',
  '06_04_history_tab': 'Tab Lịch sử',
  '06_05_account_tab': 'Tab Tài khoản',
  '07_01_history_screen': 'Danh sách Lịch sử chẩn đoán',
  '07_02_history_filter_sheet': 'Mở bảng Bộ lọc (FilterSheet)',
  '08_01_profiles_list': 'Danh sách Hồ sơ nông nghiệp',
  '08_02_profile_name_validation': 'Cảnh báo bỏ trống tên hồ sơ',
  '08_03_profile_discard_dialog': 'Hộp thoại xác nhận Bỏ thay đổi',
  '08_04_profile_detail_created': 'Chi tiết hồ sơ mới tạo',
  '08_05_profile_delete_confirm': 'Hộp thoại xác nhận Xóa hồ sơ',
  '08_06_profiles_after_delete': 'Danh sách Hồ sơ sau khi xóa thành công',
  '09_01_catalog_home': 'Trang chính Tra cứu',
  '09_02_catalog_search_tomato': 'Kết quả tìm kiếm "Cà chua"',
  '09_03_catalog_search_empty': 'Thông báo không có kết quả phù hợp',
  '09_04_catalog_saved': 'Màn hình Mục đã lưu',
  '10_01_account_overview': 'Trang tổng quan Tài khoản',
  '10_02_account_personal_info': 'Màn Thông tin cá nhân',
  '10_03_account_security': 'Màn Bảo mật tài khoản',
  '10_04_notifications_inbox': 'Hộp thư Thông báo',
  '11_01_diagnosis_entry': 'Tab Chẩn đoán trước khi chọn ảnh',
  '11_02_image_preview_ready': 'Xem trước ảnh lá cà chua đạt chuẩn',
  '11_03_diagnosis_result': 'Kết quả chẩn đoán AI thực tế (DINOv2)',
  '11_04_diagnosis_returned': 'Quay lại màn chính sau khi lưu lịch sử',
  '12_01_history_with_prediction': 'Lịch sử hiển thị kết quả chẩn đoán mới',
  '12_02_prediction_detail': 'Chi tiết kết quả chẩn đoán trong Lịch sử',
  '12_03_prediction_delete_confirm': 'Hộp thoại xác nhận Xóa kết quả chẩn đoán',
  '12_04_history_after_delete': 'Lịch sử sau khi xóa + thông báo hoàn tác',
  '13_01_catalog_plants_list': 'Danh sách Cây trồng trong Tra cứu',
  '13_02_catalog_detail_unsaved': 'Chi tiết Cà chua trước khi lưu',
  '13_03_catalog_detail_bookmarked': 'Chi tiết Cà chua sau khi bấm Lưu',
  '13_04_catalog_saved_with_item': 'Màn Đã lưu hiển thị Cà chua vừa lưu',
  '13_05_catalog_bookmark_removed': 'Sau khi bấm Bỏ lưu mục này',
  '14_01_help_faq_expanded': 'Màn Trợ giúp mở mục hướng dẫn chẩn đoán',
  '14_02_help_terms_expanded': 'Mở rộng Điều khoản sử dụng AgriAI',
  '14_03_account_name_updated': 'Cập nhật tên hiển thị thành công',
  '14_04_notifications_checked': 'Kiểm tra và đánh dấu đã đọc Thông báo',
  '15_01_non_tomato_preview': 'Xem trước ảnh không phải cà chua',
  '15_02_unsupported_species_error': 'Cảnh báo lỗi API cho ảnh ngoài phạm vi',
  '15_03_error_recovered_preview': 'Quay lại Xem trước vẫn giữ nguyên ảnh chọn',
  '15_04_account_before_logout': 'Trang Tài khoản trước khi bấm Đăng xuất',
  '15_05_welcome_after_logout': 'Về màn hình Chào mừng sau khi Đăng xuất',
});

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function parseScreenshotFilename(fileName) {
  const baseName = path.basename(fileName, path.extname(fileName));
  const numbered = baseName.match(/^(\d{2})_(\d{2})_(.+)$/);
  if (numbered) {
    const [, flowNum, stepNum, slug] = numbered;
    return {
      flowNum,
      flowId: `MOB-E2E-${flowNum}`,
      flowTitle: FLOW_TITLES[flowNum] || `MOB-E2E-${flowNum}`,
      stepOrder: Number(stepNum),
      baseName,
      label: STEP_LABELS[baseName] || slug.replace(/_/g, ' '),
    };
  }
  const simple = baseName.match(/^(\d{2})_(.+)$/);
  if (simple) {
    const [, flowNum, slug] = simple;
    return {
      flowNum,
      flowId: `MOB-E2E-${flowNum}`,
      flowTitle: FLOW_TITLES[flowNum] || `MOB-E2E-${flowNum}`,
      stepOrder: 99,
      baseName,
      label: STEP_LABELS[baseName] || slug.replace(/_/g, ' '),
    };
  }
  return {
    flowNum: '99',
    flowId: 'OTHER',
    flowTitle: 'Other Captured Screenshots',
    stepOrder: 999,
    baseName,
    label: baseName.replace(/_/g, ' '),
  };
}

function collectPngsRecursive(dir, filterTakeScreenshot = false) {
  if (!existsSync(dir)) return [];
  const results = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    let stat;
    try {
      stat = statSync(fullPath);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      results.push(...collectPngsRecursive(fullPath, filterTakeScreenshot));
    } else if (/\.png$/i.test(entry)) {
      const normalized = fullPath.replace(/\\/g, '/');
      if (!filterTakeScreenshot || normalized.includes('/takeScreenshot/')) {
        results.push({ fullPath, fileName: entry, mtimeMs: stat.mtimeMs, sizeBytes: stat.size });
      }
    }
  }
  return results;
}

export function findLatestScreenshotSource(explicitDir = null) {
  if (explicitDir) {
    const resolved = path.resolve(PROJECT_ROOT, explicitDir);
    const pngs = collectPngsRecursive(resolved, false);
    return { sourceDir: resolved, files: pngs };
  }

  const candidateRoots = [];
  const cliArtifacts = path.join(DEFAULT_OUTPUT_DIR, 'artifacts');
  if (existsSync(cliArtifacts)) {
    candidateRoots.push(cliArtifacts);
  }

  const maestroTestsRoot = path.join(os.homedir(), '.maestro', 'tests');
  if (existsSync(maestroTestsRoot)) {
    const runDirs = readdirSync(maestroTestsRoot)
      .map((name) => path.join(maestroTestsRoot, name))
      .filter((dir) => {
        try {
          return statSync(dir).isDirectory();
        } catch {
          return false;
        }
      });
    candidateRoots.push(...runDirs);
  }

  let best = { sourceDir: null, files: [], newestMtime: 0 };
  for (const root of candidateRoots) {
    const pngs = collectPngsRecursive(root, true);
    if (pngs.length === 0) continue;
    const newestMtime = Math.max(...pngs.map((file) => file.mtimeMs));
    if (newestMtime > best.newestMtime) {
      best = { sourceDir: root, files: pngs, newestMtime };
    }
  }

  return { sourceDir: best.sourceDir, files: best.files };
}

export function groupScreenshotsByFlow(entries) {
  const sorted = [...entries].sort((a, b) => {
    if (a.meta.flowNum !== b.meta.flowNum) return a.meta.flowNum.localeCompare(b.meta.flowNum);
    if (a.meta.stepOrder !== b.meta.stepOrder) return a.meta.stepOrder - b.meta.stepOrder;
    return a.fileName.localeCompare(b.fileName);
  });

  const groupsMap = new Map();
  sorted.forEach((item, globalIndex) => {
    const key = item.meta.flowId;
    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        flowId: item.meta.flowId,
        flowNum: item.meta.flowNum,
        flowTitle: item.meta.flowTitle,
        items: [],
      });
    }
    groupsMap.get(key).items.push({ ...item, globalIndex });
  });

  return { sorted, groups: [...groupsMap.values()] };
}

export function findRecordingVideos(explicitVideo = null, outputDir = DEFAULT_OUTPUT_DIR) {
  if (explicitVideo) {
    const resolved = path.resolve(PROJECT_ROOT, explicitVideo);
    if (!existsSync(resolved)) return [];
    const stat = statSync(resolved);
    return stat.size > 0
      ? [{ fullPath: resolved, fileName: path.basename(resolved), mtimeMs: stat.mtimeMs, sizeBytes: stat.size }]
      : [];
  }
  if (!existsSync(outputDir)) return [];
  return readdirSync(outputDir)
    .filter((name) => /\.(mp4|mkv)$/i.test(name) && !name.startsWith('_'))
    .map((name) => {
      const fullPath = path.join(outputDir, name);
      try {
        const stat = statSync(fullPath);
        return stat.isFile() && stat.size > 0
          ? { fullPath, fileName: name, mtimeMs: stat.mtimeMs, sizeBytes: stat.size }
          : null;
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
}

export function findLatestRecordingVideo(explicitVideo = null, outputDir = DEFAULT_OUTPUT_DIR) {
  return findRecordingVideos(explicitVideo, outputDir)[0] || null;
}

function safeScriptJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

export function renderGalleryHtml({ groups, sorted, sourceDir, generatedAt, video = null, videos = null }) {
  const videoList = Array.isArray(videos) && videos.length > 0 ? videos : video ? [video] : [];
  const activeVideo = videoList[0] || null;
  const slidesJson = safeScriptJson(
    sorted.map((item, idx) => ({
      index: idx,
      src: item.relativeSrc,
      flowId: item.meta.flowId,
      flowTitle: item.meta.flowTitle,
      label: item.meta.label,
      fileName: item.fileName,
      capturedAt: item.capturedAt,
    })),
  );
  const videosJson = safeScriptJson(videoList);

  const filterButtons = [
    `<button class="pill active" data-flow="ALL">Tất cả (${sorted.length})</button>`,
    ...groups.map(
      (group) =>
        `<button class="pill" data-flow="${escapeHtml(group.flowId)}">${escapeHtml(group.flowId)} (${group.items.length})</button>`,
    ),
  ].join('\n        ');

  const sectionsHtml = groups
    .map(
      (group) => `
      <section class="flow-section" data-flow="${escapeHtml(group.flowId)}">
        <div class="flow-header">
          <span class="flow-badge">${escapeHtml(group.flowId)}</span>
          <h2>${escapeHtml(group.flowTitle)}</h2>
          <span class="flow-count">${group.items.length} ảnh</span>
        </div>
        <div class="grid">
          ${group.items
            .map(
              (item, localIdx) => `
          <button type="button" class="shot-card" data-index="${item.globalIndex}">
            <div class="shot-thumb-wrap">
              <img src="${escapeHtml(item.relativeSrc)}" alt="${escapeHtml(item.meta.label)}" loading="lazy" />
              <span class="step-pill">#${localIdx + 1}</span>
            </div>
            <div class="shot-meta">
              <div class="shot-label">${escapeHtml(item.meta.label)}</div>
              <div class="shot-file">${escapeHtml(item.fileName)} · ${escapeHtml(item.capturedAt)}</div>
            </div>
          </button>`,
            )
            .join('')}
        </div>
      </section>`,
    )
    .join('\n');

  const videoSelectorHtml =
    videoList.length > 1
      ? `
      <div class="video-tabs" role="tablist" aria-label="Chọn video lượt chạy">
        ${videoList
          .map(
            (v, idx) =>
              `<button type="button" class="pill video-pill${idx === 0 ? ' active' : ''}" data-video-index="${idx}">${escapeHtml(v.fileName)} (${escapeHtml(v.sizeLabel)})</button>`,
          )
          .join('\n        ')}
      </div>`
      : '';

  const videoSectionHtml = activeVideo
    ? `
    <section class="video-panel" aria-label="Video quay màn hình lượt chạy">
      <div class="video-header">
        <div>
          <span class="flow-badge">VIDEO RECORDING (scrcpy)</span>
          <h2>Video toàn bộ lượt chạy trên thiết bị thật</h2>
          <p class="stage-sub" id="video-meta">${escapeHtml(activeVideo.fileName)} · ${escapeHtml(activeVideo.sizeLabel)} · ${escapeHtml(activeVideo.capturedAt)}</p>
        </div>
        <a class="btn btn-primary" id="video-download" href="${escapeHtml(activeVideo.relativeSrc)}" download="${escapeHtml(activeVideo.fileName)}">⬇ Tải video MP4</a>
      </div>
      ${videoSelectorHtml}
      <div class="video-wrap">
        <video controls playsinline preload="metadata" src="${escapeHtml(activeVideo.relativeSrc)}"></video>
      </div>
    </section>`
    : '';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AgriVision Mobile E2E — Visual Storyboard & Slideshow</title>
  <style>
    :root {
      --bg: #f5f4f1;
      --card: #ffffff;
      --ink: #1e2421;
      --muted: #5d6762;
      --border: #e1dfd8;
      --green: #1e603d;
      --green-soft: #e7f3ec;
      --tomato: #d9523b;
      --shadow: 0 10px 28px rgba(30, 36, 33, 0.08);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      background: var(--bg);
      color: var(--ink);
      line-height: 1.5;
    }
    .page { max-width: 1280px; margin: 0 auto; padding: 24px 20px 64px; }
    .hero {
      display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between;
      gap: 16px; margin-bottom: 20px;
    }
    .hero h1 { margin: 0; font-size: 28px; color: var(--ink); }
    .hero p { margin: 6px 0 0; color: var(--muted); font-size: 14px; }
    .stats { display: flex; gap: 10px; flex-wrap: wrap; }
    .stat {
      background: var(--card); border: 1px solid var(--border); border-radius: 14px;
      padding: 10px 16px; min-width: 112px;
    }
    .stat strong { display: block; font-size: 22px; color: var(--green); }
    .stat span { font-size: 12px; color: var(--muted); }

    .stage {
      background: var(--card); border: 1px solid var(--border); border-radius: 22px;
      box-shadow: var(--shadow); padding: 20px; margin-bottom: 26px;
      display: grid; grid-template-columns: minmax(260px, 340px) 1fr; gap: 24px; align-items: center;
    }
    @media (max-width: 820px) { .stage { grid-template-columns: 1fr; } }
    .phone-frame {
      background: #171918; border-radius: 30px; padding: 12px;
      box-shadow: 0 16px 36px rgba(0, 0, 0, 0.22);
      display: flex; align-items: center; justify-content: center;
      min-height: 440px; max-height: 66vh;
    }
    .phone-frame img {
      max-width: 100%; max-height: calc(66vh - 24px); border-radius: 20px;
      display: block; object-fit: contain;
    }
    .stage-info { display: flex; flex-direction: column; gap: 14px; }
    .stage-kicker {
      display: inline-flex; align-items: center; gap: 8px;
      font-size: 13px; font-weight: 700; color: var(--green);
    }
    .stage-kicker .counter {
      background: var(--green-soft); padding: 3px 10px; border-radius: 999px;
    }
    .stage-title { margin: 0; font-size: 24px; line-height: 1.3; }
    .stage-sub { margin: 0; font-size: 14px; color: var(--muted); word-break: break-all; }
    .controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 6px; }
    .btn {
      border: 1px solid var(--border); background: var(--card); color: var(--ink);
      border-radius: 999px; padding: 9px 16px; font-size: 14px; font-weight: 600;
      cursor: pointer; transition: transform 0.12s ease, background 0.12s ease;
    }
    .btn:hover { background: #efede7; }
    .btn:active { transform: scale(0.98); }
    .btn-primary { background: var(--green); color: #fff; border-color: var(--green); }
    .btn-primary:hover { background: #174b2f; }
    .btn-playing { background: var(--tomato); color: #fff; border-color: var(--tomato); }
    .btn-playing:hover { background: #bd402b; }
    .speed-select {
      border: 1px solid var(--border); background: var(--card); color: var(--ink);
      border-radius: 999px; padding: 8px 12px; font-size: 13px; font-weight: 600;
    }
    .progress-bar {
      width: 100%; height: 6px; background: #e8e6df; border-radius: 999px; overflow: hidden;
    }
    .progress-fill { height: 100%; width: 0%; background: var(--green); transition: width 0.2s ease; }
    .kbd-hint { font-size: 12px; color: var(--muted); }

    .filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
    .pill {
      border: 1px solid var(--border); background: var(--card); color: var(--ink);
      border-radius: 999px; padding: 7px 14px; font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .pill.active { background: var(--green); color: #fff; border-color: var(--green); }

    .flow-section { margin-bottom: 28px; }
    .flow-section.hidden { display: none; }
    .flow-header {
      display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px;
    }
    .flow-badge {
      background: var(--green-soft); color: var(--green); font-weight: 700; font-size: 12px;
      padding: 4px 10px; border-radius: 999px;
    }
    .flow-header h2 { margin: 0; font-size: 18px; }
    .flow-count { margin-left: auto; font-size: 13px; color: var(--muted); }
    .grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 14px;
    }
    .shot-card {
      text-align: left; background: var(--card); border: 2px solid var(--border);
      border-radius: 16px; overflow: hidden; padding: 0; cursor: pointer;
      transition: border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
    }
    .shot-card:hover { transform: translateY(-2px); box-shadow: var(--shadow); }
    .shot-card.active { border-color: var(--tomato); box-shadow: 0 0 0 3px rgba(217, 82, 59, 0.18); }
    .shot-thumb-wrap {
      position: relative; background: #171918; aspect-ratio: 9 / 16;
      display: flex; align-items: center; justify-content: center; overflow: hidden;
    }
    .shot-thumb-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .step-pill {
      position: absolute; top: 8px; left: 8px; background: rgba(23, 25, 24, 0.82); color: #fff;
      font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 999px;
    }
    .shot-meta { padding: 10px 12px; }
    .shot-label { font-size: 13px; font-weight: 700; color: var(--ink); margin-bottom: 3px; }
    .shot-file { font-size: 11px; color: var(--muted); word-break: break-all; }

    .video-panel {
      background: var(--card); border: 1px solid var(--border); border-radius: 22px;
      box-shadow: var(--shadow); padding: 20px; margin-bottom: 26px;
    }
    .video-header {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 12px; margin-bottom: 14px;
    }
    .video-header h2 { margin: 6px 0 4px; font-size: 20px; }
    .video-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .video-wrap {
      background: #171918; border-radius: 18px; padding: 12px;
      display: flex; align-items: center; justify-content: center;
    }
    .video-wrap video {
      max-width: 100%; max-height: 62vh; border-radius: 12px; display: block;
    }
  </style>
</head>
<body>
  <main class="page">
    <header class="hero">
      <div>
        <h1>AgriVision Mobile E2E — Visual Storyboard</h1>
        <p>Nguồn ảnh: <code>${escapeHtml(sourceDir || 'N/A')}</code> · Tạo lúc ${escapeHtml(generatedAt)}</p>
      </div>
      <div class="stats">
        <div class="stat"><strong>${groups.length}</strong><span>Flow có ảnh</span></div>
        <div class="stat"><strong>${sorted.length}</strong><span>Ảnh từng bước</span></div>
        ${videoList.length > 0 ? `<div class="stat"><strong>${videoList.length}</strong><span>Video MP4</span></div>` : ''}
      </div>
    </header>

    ${videoSectionHtml}

    <section class="stage" aria-label="Trình chiếu từng bước">
      <div class="phone-frame">
        <img id="stage-img" src="" alt="Ảnh màn hình kiểm thử" />
      </div>
      <div class="stage-info">
        <div class="stage-kicker">
          <span id="stage-flow-id"></span>
          <span class="counter" id="stage-counter"></span>
        </div>
        <h2 class="stage-title" id="stage-label"></h2>
        <p class="stage-sub" id="stage-flow-title"></p>
        <p class="stage-sub" id="stage-file"></p>
        <div class="progress-bar"><div class="progress-fill" id="stage-progress"></div></div>
        <div class="controls">
          <button type="button" class="btn" id="btn-first">⏮ Đầu</button>
          <button type="button" class="btn" id="btn-prev">◀ Trước</button>
          <button type="button" class="btn btn-primary" id="btn-play">▶ Tự phát (Slideshow)</button>
          <button type="button" class="btn" id="btn-next">Sau ▶</button>
          <button type="button" class="btn" id="btn-last">⏭ Cuối</button>
          <select id="speed-select" class="speed-select" aria-label="Tốc độ phát">
            <option value="1200">1.2 giây / ảnh</option>
            <option value="2000" selected>2.0 giây / ảnh</option>
            <option value="3500">3.5 giây / ảnh</option>
          </select>
        </div>
        <div class="kbd-hint">Phím tắt: <code>←</code> / <code>→</code> chuyển bước · <code>Space</code> bật/tắt tự động phát · Bấm bất kỳ thẻ ảnh nào bên dưới để nhảy tới bước đó.</div>
      </div>
    </section>

    <nav class="filters" aria-label="Lọc theo flow">
        ${filterButtons}
    </nav>

    ${sectionsHtml}
  </main>

  <script>
    const slides = ${slidesJson};
    const videos = ${videosJson};
    let current = 0;
    let timer = null;

    const imgEl = document.getElementById('stage-img');
    const flowIdEl = document.getElementById('stage-flow-id');
    const counterEl = document.getElementById('stage-counter');
    const labelEl = document.getElementById('stage-label');
    const flowTitleEl = document.getElementById('stage-flow-title');
    const fileEl = document.getElementById('stage-file');
    const progressEl = document.getElementById('stage-progress');
    const playBtn = document.getElementById('btn-play');
    const speedSelect = document.getElementById('speed-select');
    const cards = Array.from(document.querySelectorAll('.shot-card'));
    const sections = Array.from(document.querySelectorAll('.flow-section'));
    const pills = Array.from(document.querySelectorAll('.pill:not(.video-pill)'));
    const videoPills = Array.from(document.querySelectorAll('.video-pill'));
    const videoEl = document.querySelector('.video-wrap video');
    const videoMetaEl = document.getElementById('video-meta');
    const videoDownloadEl = document.getElementById('video-download');

    videoPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        const chosen = videos[Number(pill.dataset.videoIndex)];
        if (!chosen || !videoEl) return;
        videoPills.forEach((p) => p.classList.toggle('active', p === pill));
        videoEl.pause();
        videoEl.src = chosen.relativeSrc;
        videoEl.load();
        if (videoMetaEl) videoMetaEl.textContent = chosen.fileName + ' · ' + chosen.sizeLabel + ' · ' + chosen.capturedAt;
        if (videoDownloadEl) {
          videoDownloadEl.href = chosen.relativeSrc;
          videoDownloadEl.setAttribute('download', chosen.fileName);
        }
      });
    });

    function render(index) {
      if (!slides.length) return;
      current = (index + slides.length) % slides.length;
      const item = slides[current];
      imgEl.src = item.src;
      imgEl.alt = item.label;
      flowIdEl.textContent = item.flowId;
      counterEl.textContent = 'Bước ' + (current + 1) + ' / ' + slides.length;
      labelEl.textContent = item.label;
      flowTitleEl.textContent = item.flowTitle;
      fileEl.textContent = item.fileName + ' · ' + item.capturedAt;
      progressEl.style.width = (((current + 1) / slides.length) * 100).toFixed(1) + '%';
      cards.forEach((card) => {
        card.classList.toggle('active', Number(card.dataset.index) === current);
      });
    }

    function stopPlay() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      playBtn.textContent = '▶ Tự phát (Slideshow)';
      playBtn.classList.remove('btn-playing');
      playBtn.classList.add('btn-primary');
    }

    function togglePlay() {
      if (timer) {
        stopPlay();
        return;
      }
      playBtn.textContent = '⏸ Tạm dừng';
      playBtn.classList.remove('btn-primary');
      playBtn.classList.add('btn-playing');
      timer = setInterval(() => render(current + 1), Number(speedSelect.value));
    }

    document.getElementById('btn-first').addEventListener('click', () => { stopPlay(); render(0); });
    document.getElementById('btn-prev').addEventListener('click', () => { stopPlay(); render(current - 1); });
    document.getElementById('btn-next').addEventListener('click', () => { stopPlay(); render(current + 1); });
    document.getElementById('btn-last').addEventListener('click', () => { stopPlay(); render(slides.length - 1); });
    playBtn.addEventListener('click', togglePlay);
    speedSelect.addEventListener('change', () => { if (timer) { stopPlay(); togglePlay(); } });

    cards.forEach((card) => {
      card.addEventListener('click', () => {
        stopPlay();
        render(Number(card.dataset.index));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    pills.forEach((pill) => {
      pill.addEventListener('click', () => {
        const selected = pill.dataset.flow;
        pills.forEach((p) => p.classList.toggle('active', p === pill));
        sections.forEach((sec) => {
          sec.classList.toggle('hidden', selected !== 'ALL' && sec.dataset.flow !== selected);
        });
        const firstMatch = slides.find((s) => selected === 'ALL' || s.flowId === selected);
        if (firstMatch) render(firstMatch.index);
      });
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') { stopPlay(); render(current + 1); }
      else if (event.key === 'ArrowLeft') { stopPlay(); render(current - 1); }
      else if (event.key === ' ') { event.preventDefault(); togglePlay(); }
    });

    render(0);
  </script>
</body>
</html>
`;
}

function parseArgs(argv) {
  const options = { dir: null, video: null, out: DEFAULT_GALLERY_FILE, open: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--open') options.open = true;
    else if (arg === '--no-open') options.open = false;
    else if (arg === '--dir' && argv[i + 1]) options.dir = argv[++i];
    else if (arg === '--video' && argv[i + 1]) options.video = argv[++i];
    else if (arg === '--out' && argv[i + 1]) options.out = path.resolve(PROJECT_ROOT, argv[++i]);
    else throw new Error(`Unknown or incomplete option: ${arg}`);
  }
  return options;
}

function openInBrowser(filePath) {
  if (process.platform === 'win32') {
    const child = spawn('cmd.exe', ['/d', '/c', 'start', '""', filePath], { detached: true, stdio: 'ignore' });
    child.unref();
  } else if (process.platform === 'darwin') {
    const child = spawn('open', [filePath], { detached: true, stdio: 'ignore' });
    child.unref();
  } else {
    const child = spawn('xdg-open', [filePath], { detached: true, stdio: 'ignore' });
    child.unref();
  }
}

export function generateGallery(options = {}) {
  const outFile = options.out || DEFAULT_GALLERY_FILE;
  const outDir = path.dirname(outFile);
  const assetsDir = path.join(outDir, 'gallery-assets');
  const { sourceDir, files } = findLatestScreenshotSource(options.dir || null);

  if (files.length === 0) {
    throw new Error(
      'No takeScreenshot PNGs found. Run a Maestro suite first (e.g. Run All Tests in Maestro Studio or pnpm test:e2e:maestro:smoke).',
    );
  }

  rmSync(assetsDir, { recursive: true, force: true });
  mkdirSync(assetsDir, { recursive: true });

  // Deduplicate by basename keeping the newest capture if multiple runs exist in the same root
  const newestByName = new Map();
  for (const file of files) {
    const existing = newestByName.get(file.fileName);
    if (!existing || file.mtimeMs > existing.mtimeMs) {
      newestByName.set(file.fileName, file);
    }
  }

  const entries = [...newestByName.values()].map((file) => {
    const destPath = path.join(assetsDir, file.fileName);
    copyFileSync(file.fullPath, destPath);
    return {
      fileName: file.fileName,
      relativeSrc: `gallery-assets/${encodeURIComponent(file.fileName)}`,
      capturedAt: new Date(file.mtimeMs).toLocaleTimeString('vi-VN'),
      meta: parseScreenshotFilename(file.fileName),
    };
  });

  const foundVideos = findRecordingVideos(options.video || null, outDir);
  const videoModels = foundVideos.map((v) => {
    const videoDest = path.join(assetsDir, v.fileName);
    copyFileSync(v.fullPath, videoDest);
    return {
      fileName: v.fileName,
      relativeSrc: `gallery-assets/${encodeURIComponent(v.fileName)}`,
      sizeLabel: `${(v.sizeBytes / (1024 * 1024)).toFixed(2)} MB`,
      capturedAt: new Date(v.mtimeMs).toLocaleString('vi-VN'),
    };
  });

  const { sorted, groups } = groupScreenshotsByFlow(entries);
  const html = renderGalleryHtml({
    groups,
    sorted,
    sourceDir,
    generatedAt: new Date().toLocaleString('vi-VN'),
    videos: videoModels,
  });

  mkdirSync(outDir, { recursive: true });
  writeFileSync(outFile, html, 'utf8');

  return {
    outFile,
    sourceDir,
    count: sorted.length,
    flowCount: groups.length,
    videoFile: videoModels[0]?.fileName || null,
    videoFiles: videoModels.map((v) => v.fileName),
  };
}

const isDirectEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectEntry) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const result = generateGallery(options);
    console.log(`Generated Maestro visual storyboard (${result.count} screenshots across ${result.flowCount} flows${result.videoFile ? `, + video ${result.videoFile}` : ''}):`);
    console.log(result.outFile);
    console.log(`Source: ${result.sourceDir}`);
    if (options.open) {
      openInBrowser(result.outFile);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
