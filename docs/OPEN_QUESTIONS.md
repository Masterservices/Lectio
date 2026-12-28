# Open questions

No question blocks starting L1. Q-002 blocks **completing** L1.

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
- **Blocked:** No. L1 can use a development placeholder. Needed before L8.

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

- **Milestone:** L1 for the interface, L4 to L6 for text processing
- **Why it matters:** Sentence splitting and phrase grouping need rules per language.
  Right-to-left languages also affect layout, ORP and Bionic Reading.
- **Options:**
  - A. English only. Simplest; narrowest audience.
  - B. English and French. Two rule sets; moderate extra testing.
  - C. Include Arabic or another right-to-left language. Broader; significant layout
    and typography work.
- **Recommendation:** B, with interface text kept in translation files from the start.
- **Blocked:** No. L1 can start in English with translation files.

## Q-004: Should the repository stay public, and under which license?

- **Milestone:** Any
- **Why it matters:** The code is visible to everyone. Without a license, others have
  no general permission to reuse it, but they can read it.
- **Options:**
  - A. Make it private. Protects a commercial product; no outside contributions.
  - B. Public without a license. Visible, rights reserved; unclear to contributors.
  - C. Public with an open-source license. Encourages reuse; competitors may reuse it.
- **Recommendation:** A if Lectio is commercial.
- **Blocked:** No.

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
