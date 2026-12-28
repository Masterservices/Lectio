# L1 report: reader overflow and crash

> **Final status: VALIDÉ — tests physiques Huawei réussis.** Recorded on 2026-12-28 in the
> [user validation report](L1_USER_VALIDATION_REPORT.md). The text below describes the state when it was
> written.

## 1. Status

**Both defects fixed and verified on an Android emulator. L1 is not validated**: the owner's test
of the new file on a Huawei phone remains.

| Where | State |
| --- | --- |
| Owner's phone (reported as "Nova i11") | Overflow seen on the **old** file. New file not tested yet |
| Android 14 emulator | Old file: both defects reproduced. New file: all checks pass |
| iPhone | Not compiled, not tested (D-021) |

## 2. Objective

Fix the text cut on both sides of the reader, explain and fix four unexpected returns to the
phone's home screen, translate the sample switch, and change nothing else.

## 3. Defect 1: text wider than the screen

**Cause.** The page asked for 100% of its parent, up to 640 points. Its parent, an animated layer
inside a centering container, had no width. Android sized that layer from the text instead of the
screen. Browsers resolve the same rules differently, so the browser checks did not show it.

**Fix.** The animated layer now carries `width: '100%'` and `maxWidth: 640`.

| Real position on a 360-point screen | Before | After |
| --- | --- | --- |
| Animated layer | -140 to 500 | 0 to 360 |
| Text | -116 to 476 | 24 to 336 |

## 4. Defect 2: return to the home screen

**It was a crash**, not a recreated activity and not a navigation error.

- Android log: `am_crash`, `JavascriptException: TypeError: Cannot read property 'map' of
  undefined`, at `ReaderView`, then `Process com.masterservices.lectio has died`.
- **Cause.** When another document is opened while the reader is open, Android reuses the reader.
  It kept its page number. Page 3 of the French sample was then requested from an English sample
  with one page.
- **The language change was a coincidence.** Alone it causes nothing: same process, same activity.
- **Fix.** `ReaderScreen` gives the reader the document as its key, so each document starts a new
  reader at page 1.

| Scenario on Android, light and dark | Before | After |
| --- | --- | --- |
| Change page, then language | Works, page kept | Works, page kept |
| Change page, then document | **Crash** (4 of 4) | Opens at page 1 (4 of 4) |
| Change page, then language and document | **Crash** (4 of 4) | Opens at page 1 (4 of 4) |
| Language and document, from page 1 | Works | Works |

With the current screens, people return to the library before opening another document, so the
crash was reached through direct links to a document. It would have mattered for opening files
from other apps.

## 5. Tests

The same tests ran on the old and new files. Each paragraph is measured three ways: accessibility
position, real native position, and pixels in the margins and at the start of lines.

| Reader checks | Before | After |
| --- | --- | --- |
| All pages, 5 languages, light and dark | 0 of 16 | 16 of 16 |
| Text sizes 16 to 30, Android text at 200%, both together | 0 of 21 | 21 of 21 |
| Widths 320, 393, 412, 600 and 820 | 3 of 15 | 15 of 15 |
| Landscape and return to portrait | 12 of 14 | 14 of 14 |
| **Total** | **15 of 66** | **66 of 66** |
| Page, language and document scenarios | 6 of 14 | 14 of 14 |

The 15 that already passed have 640 points or more, where the defect does not appear.

The first run on the old file showed 0 of 66. One of the three measurements then failed on every
page because class names are shortened in release files, and some sizes were carried over from the
previous check. The test was corrected and **run again on the old file**; the table uses that run.

| Other checks | Result |
| --- | --- |
| General Android checks on the new file | 119 of 119 |
| Crashes or JavaScript errors in the final run | None in any group |
| Screens other than the reader | 38 images identical; 12 changed, all Settings, as intended |
| Types, lint, 108 automated tests | Pass |
| Production bundle contains no sample documents | Confirmed |

Runs:
[old file](https://github.com/Masterservices/Lectio/actions/runs/52333019930),
[new file](https://github.com/Masterservices/Lectio/actions/runs/52337424087),
[verification and before/after images](https://github.com/Masterservices/Lectio/actions/runs/52339411683).
Files stay available until 2027-01-11.

New `lectio-preview.apk`, SHA-256:
`0d144f9a894480dd7cbed8a6c60a6bf427900d628af73f048d68c9729f32e2f1`

It is compiled from the application code of `2fa6beb`; later commits change no application file.

## 6. Files affected

- **Application:** `src/features/reader/ReaderView.tsx`, `src/features/reader/ReaderScreen.tsx`,
  `src/dev/SampleLibrary.tsx`, the five message files in `src/i18n/`
- **Tests:** `tests/app.test.tsx`, `scripts/reader_layout_check.py`,
  `scripts/compare_screenshots.py`, `scripts/android_device.py`, `scripts/android_check.py`,
  `.github/workflows/android.yml`, `.github/workflows/verify-android.yml`
- **Documentation:** this report, L1 Android report, roadmap, decisions, open questions, `UI.md`

## 7. Limits

1. Nobody has reviewed the Android images by eye. The development environment cannot download them.
2. The emulator is not a Huawei phone. Its fonts, display settings and system may differ.
3. **Side navigation bar in landscape is not tested.** The check did not detect any side bar. The
   text accounts for one, but the reader's top and bottom buttons do not, so they could sit under
   it. Nothing was changed, because this was not confirmed or authorized.
4. At very large sizes, a long word can be split between two lines. The checks do not look for it.
5. Reading settings are kept only while the same document is open, as planned until L4.
6. iPhone is untested. The width fix should also apply there, but this is not verified.

## 8. Questions

Q-009: final approval after the phone test.

## 9. Next milestone

L2 has not been started. SinusEngine was not touched.

## 10. Git status

- **Branch:** `claude/lectio-master-spec-9y4940`, no pull request
- **Commits:** `0497039` (test reproducing the overflow), `325fe6f` (width fix, translations),
  `1bbb819` (diagnostics), `2fa6beb` (crash fix), `5a2b1d8` (crash counting), `3607434` and
  `6d0e822` (before/after comparison). This report is in the commit after them.
- **Push status:** all seven were pushed; the checks above ran on them.
