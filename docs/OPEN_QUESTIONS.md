# Open questions

L1 is validated. Q-011 and Q-012 must be answered before L2a. Details are in the
[L2 specification](specs/L2_SPECIFICATION.md), section 13.

## Q-001: What is the permanent application identifier?

- **Milestone:** L1
- **Why it matters:** It identifies the app in both stores and cannot be changed
  after publication.
- **Options:**
  - A. A domain you own, reversed, such as `com.yourdomain.lectio`. Clear ownership;
    requires a domain.
  - B. A name based on your organization, such as `com.masterservices.lectio`. No
    setup; you may not own the matching domain.
- **Recommendation:** A if you own a domain, otherwise B.
- **Current state:** `com.masterservices.lectio` is used as a placeholder.
- **Blocked:** No. Needed before L8.

## Q-002: How will Lectio be run on Android and iOS?

- **Milestone:** L1 onward
- **Why it matters:** "Application launches" must be verified on a device or
  simulator. iOS cannot be built on Linux.
- **Options:**
  - A. Your own phones with Expo Go. Quickest for L1; the Expo Go version must
    support SDK 58, and native PDF modules will not work in it.
  - B. Your own Mac with Xcode and Android Studio. Full local control; needs the
    hardware.
  - C. Expo's cloud build service (EAS). No Mac needed; needs an Expo account, sends
    source code to Expo, and device builds for iOS need a paid Apple account.
- **Recommendation:** A for L1, then B if you have a Mac, otherwise C.
- **Progress 2026-12-28:** an Android preview is built on GitHub, passes on an emulator and
  can be installed on an Android phone. iOS is
  postponed (D-021).
- **Blocked:** L1, no. Needed before any claim that Lectio works on iPhone.

## Q-003: Which languages should be supported first?

**Answered 2026-12-28:** French, English, Arabic, Russian and German, with right-to-left
layout for Arabic only. See D-011.

## Q-004: Should the repository stay public, and under which license?

**Answered 2026-12-28:** Private. See D-006.

**Action needed from the owner:** the repository is still public. The development
environment is not permitted to change GitHub repository settings. On GitHub, open
Settings, General, Danger Zone, then Change visibility.

## Q-005: Which PDF text extraction approach should Lectio use?

- **Milestone:** L3
- **Why it matters:** Columns, headings and source links depend on text positions,
  which no surveyed native package provides for a full page.
- **Options:**
  - A. PDF.js in a hidden web view. Provides positions and one implementation for
    both platforms; memory use and speed on phones are untested.
  - B. A small Lectio native module using PDFKit on iOS and a PDF library on Android.
    Potentially faster; two implementations to maintain, and iOS work needs a Mac or
    cloud builds.
  - C. An existing plain-text package. Fastest to add; weak on columns, headings and
    source links.
- **Recommendation:** Prototype A first at the start of L3, measure it on real phones,
  and move to B if it is too slow. Do not use C as the main solution.
- **Blocked:** No. Decide with prototype data.

## Q-006: Should importing a PDF copy it into Lectio?

**Answered 2026-12-28:** one private copy per imported PDF. See D-028.

## Q-007: Who will review the translations?

- **Milestone:** L1, before any release
- **Why it matters:** The messages were written during development. None has been checked by
  a native speaker; Arabic, Russian and German need it most.
- **Options:**
  - A. You or people you know review the files in `src/i18n/`. Free and quick (70 messages
    per language).
  - B. A professional translator. More reliable; has a cost.
- **Recommendation:** A now, B before a public release if the text has grown.
- **Blocked:** No.

## Q-008: What should the Bionic Reading feature be called in the app?

**Answered 2026-12-28:** "Mise en évidence des débuts de mots", with an equivalent in each
language. See D-019.

## Q-009: Is the visual direction final?

**Answered 2026-12-28:** L1, including its design, is validated after the owner's phone test. See
D-025. Later changes to the design remain possible with the owner's agreement.

## Q-010: Where does text extraction belong?

**Answered 2026-12-28:** full extraction stays in L3. See D-027.

## Q-011: Which libraries display PDFs and make covers?

- **Milestone:** L2
- **Why it matters:** They are native code and determine what works on Huawei phones.
- **Options:** A. `react-native-pdf-renderer`. C. A small Lectio native module. B was removed (D-031).
- **Recommendation after the [isolated retest](reports/L2_PDF_ISOLATED_RETEST_REPORT.md):** C, with A as
  the fallback. On the owner's Huawei, C peaks about 23 % below A. Android's engine is enough for covers.
- **Decided 2026-12-29:** covers keep Android's engine for now, and reading must show saved appearances
  (D-035, D-036).
- **Still open:** the reading engine. The [direct PDFium trial](reports/L2_PDFIUM_DIRECT_REPORT.md) shows every
  field and annotation on emulators, for 6.7 MB more, and the Huawei run was encouraging (D-038).
- **Recommendation after the [final audit](reports/L2_PDFIUM_FINAL_AUDIT_REPORT.md):** integrate PDFium only
  under seven conditions, first of all a separate process with a time limit. The Huawei run of 0.3.1 meets the
  first one; six remain. The user's decision is awaited.
- **After the [isolated process trial](reports/L2_PDFIUM_ISOLATED_PROCESS_REPORT.md) (D-039):** the separate
  process and the fonts work in the lab on emulators. The Huawei run of 0.3.2 and the user's decision are awaited.
- **After the [comparison of P and S](reports/L2_PDFIUM_P_VS_S_ANALYSIS_REPORT.md):** the Huawei run of 0.3.2 passed, but
  the isolated engine has two known defects, not corrected. The most serious leaves blank pages when Android ends the
  isolated process while nobody asks for a page. Not to be integrated as it is.
- **Cause:** on Android 12 and 14, this engine does not draw form fields or annotations. This
  also affects reading with A and C. The [audit](reports/L2_AUDIT_THUMBNAILS_MEMORY_REPORT.md)
  confirms the cause and lists four options.
- **Blocked:** L2a, yes.

## Q-012: Which Android permissions and backup behavior?

- **Milestone:** L2
- **Why it matters:** Android backup could copy private PDFs to a cloud account.
- **Permissions, answered 2026-12-28:** keep the minimum. See D-028.
- **Backup, open:** consequences and options are in [this note](specs/L2_BACKUP_OPTIONS.md).
- **Recommendation:** Back up settings only; allow direct phone-to-phone transfer.
- **Blocked:** L2a, yes.

## Q-013: Which library functions belong in L2?

**Answered 2026-12-28:** renaming, categories and resuming at the last page. See D-029.
