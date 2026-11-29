# Detail loading over USB — 2026-11-29

User symptom: plant/disease detail displayed **“Không thể tải chi tiết”** after the photo update. Branch remains `AGRI-183-mobile-catalog`; preserve all existing uncommitted work.

## Investigation and correction

- Desktop public plant/disease collection and sample detail requests returned HTTP 200. The exact production detail adapter also passed the real HTTP regression. This did not by itself establish connectivity from the phone.
- ADB reported the phone offline. `adb reconnect offline` did not recover a usable device; the user reconnected the cable and explicitly allowed a short native test.
- Once the phone was recognized again, `adb reverse --list` was empty: neither the Metro port nor API port was forwarded. A phone using `http://127.0.0.1:5080` therefore could not reach the computer backend, even while cached/local images or an existing Expo view remained visible.
- Restored **tcp:8096 → tcp:8096** and **tcp:5080 → tcp:5080**. After restoration, the native plant detail displayed the real “Cà chua” record; native disease detail displayed the actual backend title and no detail-load error. UI evidence remains ignored under `reactNative/dist/native-qa/usb-{detail,disease}-check.xml`. Returned the device to Catalog.
- Added the reconnect instructions to `reactNative/README.md`. No production endpoint, payload, database record or application error guard was bypassed; this incident required restoring the development USB connection.

## Fresh verification

- Extended `reactNative/tests/integration/catalogPublicApi.test.mjs` with independent raw-public-collection → production-detail checks for **every** current plant/disease record, rather than only the first record. Exact record ID/title, expected section count and string content are checked.
- Real project backend `http://127.0.0.1:5080`: **8 passed / 0 failed / 2 skipped**, 10 test cases, 508.842 ms. The added cases checked all **10 plants and 44 diseases**. Populated medicine/document detail cases remain explicitly skipped for empty public catalogs; this is not full acceptance of those cases.
- Targeted ESLint for the modified integration file and `git diff --check`: passed. No production mobile code changed, so prior unit/bundle results were not rerun or presented as fresh checks for this incident. Native evidence checks the restored development connection, not a release deployment or iOS runtime.

No commit/push, DB mutation or Jira status change. USB reverse mappings are development-session state and must be restored after reconnects; the README now makes that requirement explicit.
