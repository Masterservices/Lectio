# Open questions

Q-002 and Q-009 block **completing** L1. Q-006 must be answered before L2.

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
- **Blocked:** Starting L1, no. Completing L1, yes.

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

- **Milestone:** L2
- **Why it matters:** The specification requires reopening documents but also asks to
  avoid unnecessary copies.
- **Options:**
  - A. Keep one private copy. Reliable even if the original moves; uses storage.
  - B. Keep only a reference. Saves storage; access can be lost and behavior differs
    between platforms.
- **Recommendation:** A, one copy per unique file, deleted when the document is removed.
- **Blocked:** No for L1. Needed before L2.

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

- **Milestone:** L6, but the name is already visible as a planned mode
- **Why it matters:** "Bionic Reading" is a trademark of its owner. Using it as a feature name
  in a published app may require permission. This is not legal advice.
- **Options:**
  - A. A descriptive name, such as "Emphasized word starts". No permission needed; less known.
  - B. Keep the name and contact its owner. Recognizable; may cost money or be refused.
- **Recommendation:** A before publication.
- **Blocked:** No.

## Q-009: Do you approve the visual direction?

- **Milestone:** L1
- **Why it matters:** Later screens will be built from these colors, fonts and components.
- **Options:**
  - A. Approve as shown. L1 can be closed after phone tests.
  - B. Approve with changes, for example to color, fonts, density or the icon.
  - C. Ask for a different direction. Tokens and components make this possible without
    rebuilding the screens.
- **Recommendation:** Look at it on a phone before deciding.
- **Blocked:** Completing L1, yes.
