# AGRI-183 — Populated catalog QA

Follow-up on 2026-11-29, branch `AGRI-183-mobile-catalog`; related AGRI-188–191. Earlier evidence remains in the linked historical reports.

## Environment and scope

`reactNative/tests/integration/catalog_qa_environment.py` creates labelled disposable Docker containers using the exact installed project backend image and PostgreSQL 16 image. Migrations run separately. The QA database uses tmpfs, has no published DB port, and the API is published only on loopback port 15983. No project DB credentials, accounts or catalog records are copied or changed.

Synthetic fixtures contain 23 public medicines and documents plus one unpublished record each, two distinct plant/disease relationships, medicine warning/label/directions and a 40-paragraph document with an end marker and script text that must not render. These establish behavior with real HTTP/PostgreSQL, not acceptance of real medical content.

An ignored source snapshot with a separate Expo slug runs at port 8097. It avoids submitting the main app's stored session to the QA database. State, logs, screenshots and native XML remain in ignored `reactNative/dist/catalog-qa/`.

## Fresh execution

- Shared and populated HTTP suites: **14 passed, 0 failed, 0 skipped**, 784.9597 ms. Exact two-page results (20 + 3), hidden-record exclusion, plant/disease filters, new search page 1, detail warnings/directions, long readable content and relationship-ID resolution were checked.
- `pnpm.ps1 typecheck`: exit 0.
- `pnpm.ps1 lint`: exit 0.
- `pnpm.ps1 exec expo install --check`: dependencies up to date; no installation.
- `pnpm.ps1 test`: **155 passed / 28 suites**, 43.595 s. No coverage run in this follow-up; prior coverage figures are historical.
- Physical Android: **4 scenarios passed, script exit 0** (`catalog_native_qa.py`): medicine detail warning/title, medicine load-more through record 23, and long documents at 100% and 200%. At both sizes the end marker was reached, script text was absent, and the source action remained within the viewport with at least 48 logical height. Screenshots were visually inspected. This is a bounded smoke check, not complete accessibility acceptance.

Commands from `reactNative/` (through the local PowerShell wrapper):

```powershell
$env:AGRI_CATALOG_API_URL = 'http://127.0.0.1:15983'
$env:AGRI_CATALOG_QA_STATE = '<fixture state.json path>'
powershell -NoProfile -ExecutionPolicy Bypass -File ./pnpm.ps1 exec node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test tests/integration/catalogPublicApi.test.mjs tests/integration/catalogPopulatedApi.test.mjs
```

## Diagnostic history and remaining work

Initial fixture setup failed because Docker Desktop did not publish a port on an internal network; a dedicated bridge with only a loopback API port resolved it. Document relationship triggers invalidate approval: publishing after linking corrected the fixture to match the real review workflow.

Native helper false negatives exposed foreground-transition timing, ElementTree leaf truthiness and an off-screen medicine warning. The helper now waits for Expo, uses explicit node presence and scrolls to content. Changing Android font size recreated Expo Go and consumed the first route intent, leaving Welcome visible. A diagnostic confirmed that opening the same route again after recreation reached document 02 at 200%. The final complete run uses that explicit reopen and passed all four scenarios. No production-code fix was needed for these helper failures.

iOS native/VoiceOver are not run (Windows host, no connected iOS runtime). TalkBack is installed but speech/traversal acceptance has not been run. Native tree labels and touch bounds do not establish full screen-reader acceptance. GitHub Actions has not run for these uncommitted changes. No commit, push or PR action is authorized in this follow-up.

The labelled QA containers and network were removed using the ownership-checked helper. The native script restored font scale from 1.0 to 1.0 and reopened the main preview at port 8096. The real project's public medicine/document counts were checked again: both remain zero. No synthetic catalog data was inserted into the project DB.

QA Metro 8097 was stopped; main Metro 8096 remains listening. Subsequent attempts to remove only QA USB mappings 8097/15983 timed out, so mapping removal is unverified. No ADB server reset or removal of the main app's mappings was performed. The QA API and Metro are already stopped; device restoration above was confirmed by the successful native runner before ADB became unresponsive.

## Subsequent USB launch recovery — 2026-11-29

The user reported terminal commands hanging. A fresh `adb devices` also hung while Metro's `/status`, Android Expo manifest and project `/api/plants` returned HTTP 200. Restarted only SDK `adb.exe` processes; device `11046644BW001504` returned `device`. Recreated USB mappings 8096/5080. Expo retained a previous `Failed to download remote update` error; force-stopping and reopening Expo Go (without clearing storage) loaded the main Catalog screen. The native UI tree confirmed all four entries and bottom tabs. No source, dependencies, sessions or DB data changed. The earlier unverified QA mappings were removed by the ADB restart; the fresh reverse list contains only 8096/5080.
