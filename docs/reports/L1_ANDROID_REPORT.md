# L1 report: Android validation

> **Final status: VALIDÉ — tests physiques Huawei réussis.** Recorded on 2026-12-28 in the
> [user validation report](L1_USER_VALIDATION_REPORT.md). The text below describes the state when it was
> written.

> **Later correction.** The owner's phone test found that reader text was cut on both sides. The
> 118 checks below did not measure this. See the [reader fix report](L1_READER_FIX_REPORT.md) for
> the cause, the fix and the current application file.

## 1. Status

**Awaiting the owner's validation. L1 is not completed.**

| Where | State |
| --- | --- |
| **Emulator** (Android 14, on GitHub servers) | Tested: 118 of 118 checks passed |
| **Physical Android phone** | First test by the owner: reader text cut, since fixed. New file to be tested |
| **iPhone or iOS simulator** | **Not tested, not compiled.** Postponed by the owner (D-021) |

An emulator pass does not replace a test on a phone.

## 2. Objective

Apply the owner's decisions of 2026-12-28 and verify the real Android app in five languages,
right to left, in both themes, with navigation and accessibility.

## 3. Work performed

- Restored four tabs: Home, Library, Progress, Settings. Progress shows only counts and
  positions taken from documents. Reading time and speed wait for measured sessions.
- Replaced the name "Bionic Reading" in all five languages.
- Proposed the reading wave: progress drawn as a sine wave up to the orange mark.
- Added a workflow that compiles an installable preview and checks it on an emulator.

## 4. Files affected

- **Created:** `.github/workflows/android.yml`, `scripts/android_check.py`,
  `.github/workflows/verify-android.yml`, `scripts/check_screenshots.py`,
  `src/components/ReadingWave.tsx`, `src/utils/wave.ts`, `app/(tabs)/progress.tsx`,
  `src/features/progress/ProgressScreen.tsx`, this report
- **Modified:** tab layout, home, settings, document cards, icons, empty illustration, reader
  settings, sample switch, five message files, tests, `package.json`, documentation, images in
  `docs/testing/`
- **Moved:** the statistics route and screen became Progress

## 5. Technical decisions

D-013 to D-022 in [DECISIONS.md](../DECISIONS.md). New dependency: `react-native-svg`, for the
wave.

## 6. Tests

### 6.1 Emulator: tested

Android 14, 360 x 640 points, release build with sample documents, commit
`88b3905`. **118 of 118 checks passed.**
[Run and downloads](https://github.com/Masterservices/Lectio/actions/runs/52303748760)

| Check on the emulator | Result |
| --- | --- |
| Compiles, installs and starts | Pass |
| All four tabs, resume, next page, Android back button | Pass |
| Five languages in light and dark: every screen opens with translated text | Pass |
| Arabic: tabs run right to left; left to right in the other four | Pass |
| German chosen in Settings, kept after a full restart (real SQLite) | Pass |
| Every control has a spoken name and a large enough target | Pass, light theme |
| No crash, JavaScript error or freeze | Pass |

Targets are 48 points, or 40 for filter chips, which accept touches 4 points above and below.

### 6.2 Files to download: checked

Both files of the run above were downloaded and checked on GitHub's servers.
[Verification](https://github.com/Masterservices/Lectio/actions/runs/52307017225)

| Check | Result |
| --- | --- |
| `lectio-preview-apk` and `android-check` | Available until 2027-01-11, download works |
| Application file | Valid signature; Android 7.0 or later; 64-bit ARM phones and x86_64 |
| Match with the code | Compiled from `2bb2c58`. Later commits change no application file |
| Screenshots | 70, all readable and all different |
| Coverage | 60: 5 languages x 2 themes x 6 screens; plus 4 without documents, 6 at 200% text |
| Themes | Brightness confirms light or dark in all 60 |
| Arabic | Active tab at 315, 225, 135, 45 points; the other languages show the reverse |

SHA-256 of `lectio-preview.apk`:
`dce3ef7a1d5dc73dd35d14cadca79628558c84bed5e80a6d4539f9c9346c8fa6`

**Nobody has reviewed the screenshots by eye yet.** The development environment cannot reach
the server that stores them. These checks do not judge appearance. The six images at 200% text
are for the owner to judge. The images in `docs/testing/` come from a browser.

### 6.3 Other automated checks

| Check | Result |
| --- | --- |
| Types, lint, 101 automated tests | Pass |
| Browser: 325 screens | Pass, before the later change to spoken icon names |
| GitHub Actions CI on `c722ec0` | Pass |
| Production bundle contains no sample documents | Confirmed |

### 6.4 Physical Android phone: not tested

To check on the phone:

- [ ] Installs and opens; all four tabs work
- [ ] Reading comfort, colors and fonts, in light and dark
- [ ] Arabic layout, and the other four languages
- [ ] The wave stays discreet
- [ ] Smooth animations, touch feel, speed and battery
- [ ] Notch and gesture navigation
- [ ] Language and appearance kept after closing the app
- [ ] TalkBack: reading order and pronunciation
- [ ] Large system text; tablet if available

### 6.5 iOS: not tested, known limits

Only the iOS JavaScript bundle and the project files were generated. Unknown until tested:

- compilation, launch and saved preferences
- safe areas and the system font
- swipe-back in Arabic, which may keep the device direction
- VoiceOver and Dynamic Type

Lectio must not be presented as working on iPhone until this is done. It needs a Mac, a macOS
build server or Expo's build service (Q-002).

## 7. Problems and risks

1. **Fixed:** Android included the icon's raw character in each tab name. The browser had not
   shown this.
2. **Unexplained failure:** the second of three runs did not find Lectio on screen. The third
   passed with the same application file, so the app itself did not change. A system message
   covering the app is likely but not proven. The check now hides such messages, reports
   freezes and describes what is on screen if it happens again.
3. The preview is signed with a test key. It is for testing, not for a store.
4. The repository is public, so signed-in GitHub users can download the preview for 14 days.

## 8. Questions

Q-009: final approval of the design, after the phone test. Q-006 is needed before L2.

## 9. Next milestone

L2 has not been started. L1 closes only when the owner has reviewed the screenshots, tested
the phone and given final approval. Until then its functions do not change without the owner's
agreement (D-022).

## 10. Git status

- **Branch:** `claude/lectio-master-spec-9y4940`
- **Commits:** `7c0af80` (Progress, wave, Android check), `8e50093` (decisions), `2bb2c58`
  (spoken names), `88b3905` (clearer check), `c722ec0` (first version of this report),
  `c536172` and `b763c3f` (file verification). This update is in the commit after them.
- **Push status:** all seven were pushed and verified on GitHub.
- **Working tree:** only documentation was uncommitted when this was written.
- **Pull request:** None.
