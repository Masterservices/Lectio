# L0 report: Repository audit

## 1. Status

Completed. L1 has not been started.

## 2. Objective

Understand the existing repository, verify the preferred stack, identify risks and
create the reporting system before any major implementation.

## 3. Work performed

- Inspected the local repository, remote branches, issues and pull requests. The
  repository was empty.
- Checked the preferred stack with the official Expo template in a temporary folder.
- Surveyed five PDF packages from their published contents.
- Tested PDF.js text positions in Node.js on a generated two-column PDF.
- Wrote the architecture proposal, risks, decisions and open questions.

## 4. Files affected

Inspected: none existed.

Created:

- `LECTIO_MASTER_SPEC.md` (the supplied specification, unchanged)
- `docs/LECTIO_AUDIT.md`
- `docs/LECTIO_ARCHITECTURE.md`
- `docs/ROADMAP_STATUS.md`
- `docs/DECISIONS.md`
- `docs/OPEN_QUESTIONS.md`
- `docs/reports/L0_AUDIT_REPORT.md`
- Placeholders for `docs/architecture/`, `docs/decisions/` and `docs/testing/`

Modified or deleted: none.

## 5. Technical decisions

Four proposals, D-001 to D-004, are in [DECISIONS.md](../DECISIONS.md). They take
effect only when the related milestone is approved.

## 6. Tests

Lectio has no code, so there are no Lectio tests or builds. These results are for the
temporary Expo SDK 58 scaffold.

- **Passed:** Android and iOS JavaScript bundles; native project generation; TypeScript
  after adding the generated type file; one trivial test on each of Jest 29 and 30.
- **Failed:** TypeScript on the fresh scaffold (2 errors, cause found and fix verified).
- **Incomplete:** `expo-doctor`, 18 of 20 checks. Two need Expo servers.
- **Environment limit:** The Android SDK host (`dl.google.com`) and Expo API host
  (`api.expo.dev`) are blocked here, so an Android app cannot be compiled yet.
- **Findings:** `npm audit` reports 3 moderate findings in Expo's tooling.
- **Not executed:** Compiled Android app; compiled iOS app; launch on any device,
  emulator or simulator; any PDF package on a phone.
- **Platform tested:** Linux only. Android and iOS support is **not** verified.

Details are in [LECTIO_AUDIT.md](../LECTIO_AUDIT.md).

## 7. Problems and risks

The most important are:

1. No surveyed native PDF package returns positions for all page text (R1).
2. iOS needs a Mac or a cloud build service (R2).
3. Rebuilding columns, tables and formulas will be imperfect (R5).
4. SinusEngine has not been inspected (R6).

## 8. Questions

Six questions are in [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). None blocks starting
L1. Q-002 (how to run the app) must be answered to complete L1.

## 9. Next milestone

L1 is ready to start once approved. Exact proposal:

1. Create the Expo SDK 58 project in this repository, with template demo content
   removed and strict TypeScript.
2. Add linting, Jest, a `check` command that creates `expo-env.d.ts` first, and a
   GitHub Actions workflow running those checks and both JavaScript bundles.
3. Add design tokens: purple primary, orange accent, spacing, type sizes and radii,
   with light and dark themes and contrast tests.
4. Add tabs for Home, Library, Statistics and Settings, plus a Reader route.
5. Add shared components: screen, text, button, card, progress bar and empty state.
6. Show honest empty states. No fake documents or statistics. Import stays disabled
   until L2.
7. Add a working appearance setting: system, light or dark. It lasts for the session
   only; storage arrives in L2.
8. Add `README.md`, UI documentation and the L1 report.

Out of scope for L1: PDF import, extraction, reading modes, SinusEngine and storage.

L1 acceptance: all checks pass, navigation works, layouts hold on small and large
phones, and the app launches on at least one real device or simulator per platform.
If a platform cannot be tested, L1 will be reported as partially completed.

## 10. Git status

- **Branch:** `claude/lectio-master-spec-9y4940`
- **Commit:** `a17f763` contains the specification, audit and planning documents. This
  report is in the commit that follows it.
- **Push status:** `a17f763` was pushed and verified on GitHub.
- **Working tree:** Only this report was uncommitted when this section was written.
- **Default branch:** GitHub made this branch the default because it was the first one
  pushed to the empty repository. `main` does not exist yet and should be created from
  this branch when L0 is accepted.
- **Pull request:** None.
