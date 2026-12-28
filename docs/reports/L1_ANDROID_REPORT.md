# L1 report: Android validation

## 1. Status

**Emulator check passed. L1 is still partially completed**: a real phone and iOS remain.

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
  `src/components/ReadingWave.tsx`, `src/utils/wave.ts`, `app/(tabs)/progress.tsx`,
  `src/features/progress/ProgressScreen.tsx`, this report
- **Modified:** tab layout, home, settings, document cards, icons, empty illustration, reader
  settings, sample switch, five message files, tests, `package.json`, documentation, images in
  `docs/testing/`
- **Moved:** the statistics route and screen became Progress

## 5. Technical decisions

D-013 to D-020 in [DECISIONS.md](../DECISIONS.md). New dependency: `react-native-svg`, for the
wave.

## 6. Tests

Emulator: Android 14, 360 x 640 points, release build with sample documents, commit
`88b3905`. **118 of 118 checks passed.**
[Run and downloads](https://github.com/Masterservices/Lectio/actions/runs/52303748760)

| Check on Android | Result |
| --- | --- |
| Compiles, installs and starts | Pass |
| All four tabs, resume, next page, Android back button | Pass |
| Five languages in light and dark: every screen opens with translated text | Pass |
| Arabic: tabs run right to left; left to right in the other four | Pass |
| German chosen in Settings, kept after a full restart (real SQLite) | Pass |
| Every control has a spoken name and a large enough target | Pass, light theme |
| No crash, JavaScript error or freeze | Pass |

Targets are 48 points, or 40 for filter chips, which accept touches 4 points above and below.

| Other checks | Result |
| --- | --- |
| Types, lint, 101 automated tests | Pass |
| Browser: 325 screens | Pass, before the later change to spoken icon names |
| GitHub Actions CI on `88b3905` | Pass |
| Production bundle contains no sample documents | Confirmed |

**Android screenshots were taken but have not been reviewed.** The development environment
cannot reach the server that stores them. The checks prove that text and controls are present
and placed correctly, not that each screen looks right. Text at 200% was captured only, not
checked automatically. The images in `docs/testing/` come from a browser.

## 7. Problems and risks

1. **Fixed:** Android included the icon's raw character in each tab name. The browser had not
   shown this.
2. **Unexplained failure:** the second of three runs did not find Lectio on screen. The third
   passed with the same application file, so the app itself did not change. A system message
   covering the app is likely but not proven. The check now hides such messages, reports
   freezes and describes what is on screen if it happens again.
3. The preview is signed with a test key. It is for testing, not for a store.
4. The repository is public, so signed-in GitHub users can download the preview for 14 days.

### Needs a real device

- Comfort of reading, colors and fonts on a real screen; manufacturer fonts
- Smoothness of animations, touch feel, speed and battery
- Notches and gesture navigation from several manufacturers
- TalkBack used by a person: reading order and pronunciation in the five languages
- Text at 200%, and tablets
- Everything on iPhone, including swipe-back in Arabic and VoiceOver

## 8. Questions

Q-009 (does the wave suit you?) and Q-002 (phone tests). Q-006 is needed before L2.

## 9. Next milestone

L2 has not been started and needs explicit authorization. To close L1: review the Android
screenshots, try the preview on a phone, and decide whether iPhone tests can wait.

## 10. Git status

- **Branch:** `claude/lectio-master-spec-9y4940`
- **Commits:** `7c0af80` (Progress, wave, Android check), `8e50093` (decisions), `2bb2c58`
  (spoken names), `88b3905` (clearer check). This report is in the commit after them.
- **Push status:** all four were pushed and verified on GitHub.
- **Working tree:** only documentation and images were uncommitted when this was written.
- **Pull request:** None.
