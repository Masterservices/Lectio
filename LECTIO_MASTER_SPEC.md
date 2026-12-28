# LECTIO — MASTER SPECIFICATION

**Project:** Lectio  
**Repository:** `lectio`  
**Product:** Intelligent mobile reading application  
**Platform:** Android + iOS  
**Primary technology:** React Native + Expo + TypeScript  
**Engine integration:** SinusEngine  
**Development approach:** Milestone-based, incremental, documented and testable  
**Status:** Initial development

---

# 1. PRODUCT VISION

Lectio is a mobile application designed to improve the reading experience of digital documents.

Its first objective is to transform PDF documents into an interactive and customizable reading experience.

The application must allow users to:

- Import PDF documents.
- Read normally or use assisted reading modes.
- Adjust reading speed.
- Navigate by sentence, paragraph and section.
- Use RSVP and ORP reading.
- Activate word-start emphasis.
- Use syntax-aware text chunking.
- Customize typography and reading presentation.
- Track reading progress.
- Resume reading where they stopped.

Lectio must prioritize reading comfort, comprehension, performance and simplicity.

It must not assume that faster reading automatically means better reading.

The application should help users find the reading method that works best for them.

# 2. RELATIONSHIP WITH SINUSENGINE

SinusEngine is an independent universal mathematical engine.

Lectio is a product that may use SinusEngine for wave-based typography and other future capabilities.

The repositories are independent:

- `sinusengine`: universal mathematical engine.
- `lectio`: mobile reading application.

Do not merge the two repositories.

Do not duplicate the complete SinusEngine source code inside Lectio.

## Integration strategy

Lectio must be able to develop without waiting for SinusEngine to be completed.

Create a dedicated integration layer:

`src/integrations/sinus/`

This layer must define an interface for future SinusEngine functionality.

If SinusEngine is not yet available as a stable package:

- Implement a temporary adapter.
- Keep the adapter isolated.
- Clearly mark experimental functionality.
- Do not pretend that the real SinusEngine is already integrated.
- Make it possible to replace the temporary adapter without rewriting the reading application.

Before integration, inspect the real SinusEngine API and verify compatibility.

Never invent API functions that do not exist.

# 3. TECHNOLOGY AND ARCHITECTURE

Preferred stack:

- React Native
- Expo
- TypeScript
- Expo Router, if appropriate
- React Native Reanimated, if justified
- Local storage suitable for document metadata and reading progress
- A suitable PDF rendering and extraction solution

These are architectural preferences, not permission to install every package immediately.

First inspect the repository and current Expo compatibility.

Choose PDF libraries only after verifying their support for the required platforms and Expo workflow.

Do not introduce a backend in the first version unless a concrete requirement justifies it.

## Proposed folder structure

Adapt this structure to the existing repository. Do not force a rewrite if a good structure already exists.

```text
lectio/
├── app/
│   ├── index.tsx
│   ├── library/
│   ├── reader/
│   ├── settings/
│   └── statistics/
├── src/
│   ├── components/
│   ├── features/
│   │   ├── library/
│   │   ├── documents/
│   │   ├── reader/
│   │   ├── reading-modes/
│   │   ├── settings/
│   │   └── statistics/
│   ├── core/
│   │   ├── reading/
│   │   ├── timing/
│   │   ├── navigation/
│   │   └── text-processing/
│   ├── integrations/
│   │   └── sinus/
│   ├── storage/
│   ├── hooks/
│   ├── types/
│   └── utils/
├── assets/
├── docs/
│   ├── reports/
│   ├── architecture/
│   ├── decisions/
│   └── testing/
├── tests/
├── LECTIO_MASTER_SPEC.md
└── README.md
```

# 4. PRODUCT INTERFACE

## Visual identity

Initial design direction:

- Modern and minimal interface.
- Main color: purple.
- Secondary accent: orange.
- Clean white reading surfaces.
- Dark mode support.
- Rounded cards and controls.
- Smooth but restrained animations.
- Clear typography and spacing.
- Avoid unnecessary visual effects during reading.

The reading area must remain visually calm.

The ORP pivot may use orange as its visual reference.

The application must be responsive to different mobile screen sizes.

## Main screens

### A. Home / Library

Display:

- Recently opened documents.
- Reading progress.
- Import document action.
- Document list.
- Search or filtering when useful.
- Resume reading action.

### B. PDF Reader

Display:

- Current document.
- Reading content.
- Current page or section.
- Reading progress.
- Reading mode.
- Speed controls.
- Pause and resume.
- Previous and next navigation.
- Context restoration.

### C. Reading settings

Allow configuration of:

- Reading mode.
- Speed.
- Font size.
- Line spacing.
- Background.
- Text contrast.
- Word-start emphasis.
- Syntax chunking.
- Sinus typography when available.

### D. Statistics

Display useful measurements:

- Reading time.
- Documents completed.
- Reading progress.
- Nominal WPM.
- Effective reading speed.
- Reading sessions.

Do not display misleading performance statistics.

## Interface languages

*Requirement added by the product owner on 2026-12-28 (decision D-011).*

The application supports exactly five interface languages:

| Language | Code | Direction |
| --- | --- | --- |
| French | `fr` | Left-to-right |
| English | `en` | Left-to-right |
| Arabic | `ar` | Right-to-left |
| Russian | `ru` | Left-to-right |
| German | `de` | Left-to-right |

Requirements:

- Every interface message must exist in all five languages.
- The language selector must offer all five languages.
- The language chosen by the user must be saved and restored.
- Right-to-left layout applies to Arabic only.

# 5. PDF IMPORT AND PROCESSING

The document processing pipeline must preserve the original document.

## Import

Allow users to select PDF documents using the platform's document picker.

Handle:

- Permission errors.
- Cancelled selection.
- Invalid documents.
- Large documents.
- Duplicate imports.
- Missing files.
- Storage errors.

## Extraction

Investigate suitable libraries for:

- PDF text extraction.
- Page structure.
- Text positions.
- Paragraph reconstruction.
- Reading order.

The extraction pipeline should attempt to handle:

- Multiple columns.
- Headers and footers.
- Page numbers.
- Broken line endings.
- Hyphenation.
- Titles.
- Lists.
- Tables.
- Technical blocks.
- Mathematical formulas.

Do not silently remove content.

Keep the original PDF accessible.

If a PDF is scanned and contains no extractable text, identify the need for OCR.

OCR must be optional and implemented only after evaluating its performance, language support and mobile compatibility.

## Text structure

Create a structured internal representation.

Possible entities:

- Document
- Page
- Section
- Paragraph
- Sentence
- Reading unit
- Text block

Keep the original extracted text and its source location when possible.

Never destroy the original content to create a reading-friendly representation.

# 6. READING ENGINE

The reading engine must be independent of the interface.

It should receive structured text and provide reading units, timing and navigation.

## Normal reading

Display the document in a conventional reading layout.

Preserve:

- Paragraphs.
- Titles.
- Lists.
- Tables.
- Code.
- Formulas.
- Document structure.

## RSVP

Rapid Serial Visual Presentation.

Display one word or a suitable reading unit at a time.

Requirements:

- Adjustable speed.
- Pause.
- Resume.
- Previous and next word.
- Sentence-level context.
- Paragraph-level context.
- Punctuation-aware timing.
- Correct handling of numbers and technical terms.

## ORP

Implement an Optimal Recognition Point-style visual pivot.

The pivot must remain stable in the reading layout.

Do not confuse the visual pivot with a guarantee of improved comprehension.

Test different pivot positions and support different word lengths.

## Word-start emphasis

Implement configurable visual emphasis of the beginning of words. It is independent of the
other reading modes. Do not call it "Bionic Reading", which is a trademark (decision D-019).

Requirements:

- Do not force uppercase letters.
- Preserve accents and Unicode.
- Allow emphasis intensity.
- Allow complete deactivation.
- Avoid excessive visual weight.

## Syntax-aware chunking

Group words into meaningful units.

Examples:

- Subject + verb.
- Verb + complement.
- Prepositional phrase.
- Short expressions.
- Punctuation boundaries.

Do not split phrases in ways that damage their meaning.

Use deterministic rules initially.

AI-based semantic analysis may be considered later, but must not be required for the first functional version.

## Reading window and pacer

Provide an optional visual guide for continuous reading.

The user must be able to:

- Adjust its size.
- Adjust its position.
- Activate or deactivate it.
- Change its appearance.

## Gradient reading assistance

Allow a subtle gradient near line beginnings or endings.

The effect must be configurable and must not reduce text contrast.

# 7. ADAPTIVE READING TIMING

Base interval:

\[
T_0=\frac{60000}{WPM}
\]

Possible adaptive interval:

\[
T_i=T_0\times F_L\times F_P\times F_R\times F_S
\]

Where:

- `FL`: word length.
- `FP`: punctuation.
- `FR`: estimated familiarity or difficulty.
- `FS`: document structure.

Use initial values as experimental parameters.

Do not present them as scientifically validated constants.

The timing engine must:

- Support manual speed.
- Support adaptive speed.
- Avoid abrupt changes.
- Respect sentence boundaries.
- Allow the user to disable adaptation.
- Handle long words and technical expressions.
- Avoid excessive pauses.
- Keep navigation synchronized with reading position.

Calculate phrase timing where possible, then distribute the available time between reading units.

Display nominal WPM separately from effective WPM.

The effective speed must be calculated from actual reading duration and completed content, accounting for pauses.

# 8. READING CONTEXT AND NAVIGATION

Context is essential.

When the user pauses, display or make immediately accessible:

- Current sentence.
- Previous sentence.
- Next sentence.
- Current paragraph.
- Document section.

The user must be able to return to normal reading without losing their position.

Support:

- Previous sentence.
- Next sentence.
- Previous paragraph.
- Next paragraph.
- Previous section.
- Next section.
- Return to current PDF page.

Do not flatten tables, formulas, code or complex structured content into ordinary RSVP words without an appropriate fallback.

# 9. SINUS TYPOGRAPHY INTEGRATION

This feature depends on the availability and validation of SinusEngine.

Create a Sinus adapter interface.

Potential capabilities:

- Wave-based glyph transformations.
- Soft manuscript rendering.
- Reading typography profiles.
- Controlled local deformation.
- Adjustable amplitude and frequency.

Initial reading profiles:

### Soft Manuscript

Subtle wave-based visual transformation.

### Guided Reading

Reduced manuscript transformation combined with subtle visual emphasis.

### RSVP

Stable and simple typography.

Sinus typography must never be enabled automatically if it makes text difficult to read.

Provide a conventional typography fallback.

Preserve original Unicode text independently from all visual transformations.

# 10. STORAGE AND PRIVACY

The first version should prioritize local document handling.

Investigate local storage for:

- Document metadata.
- Reading position.
- Reading history.
- User settings.
- Reading statistics.

Avoid storing unnecessary copies of imported PDFs.

Do not upload user documents to a server without explicit user consent and a clearly documented reason.

Do not introduce analytics or tracking that collects document content.

Consider encrypted storage for sensitive metadata if justified.

The application must handle document deletion and storage errors correctly.

# 11. PERFORMANCE

Priorities:

- Fast application startup.
- Fast document opening.
- Smooth reading.
- Stable animation.
- Efficient text processing.
- Low memory usage.
- Long-document support.
- No unnecessary rerenders.

Investigate background processing for expensive operations.

Do not perform heavy PDF processing on the UI thread if it causes visible freezing.

Measure performance instead of making unsupported claims.

# 12. TESTING AND QUALITY

Test:

- PDF import.
- Text extraction.
- Navigation.
- Reading position persistence.
- RSVP timing.
- ORP placement.
- Word-start emphasis rendering.
- Chunking.
- Context restoration.
- Sinus adapter fallback.
- Large documents.
- Invalid documents.
- Small screens.
- Android and iOS compatibility.

Use unit tests for the reading engine.

Use integration tests for important user journeys.

Use visual tests when they provide meaningful coverage.

Never claim that a platform is supported without verifying it.

# 13. MILESTONE ROADMAP

Every milestone must have:

- Objective.
- Tasks.
- Deliverables.
- Acceptance criteria.
- Test report.
- Open questions.
- Next steps.

## L0 — Repository Audit

Objective: Understand the existing Lectio repository.

Tasks:

- Inspect files and folders.
- Identify existing code.
- Identify framework and versions.
- Inspect dependencies.
- Verify build scripts.
- Check Android and iOS configuration.
- Identify existing UI and prototypes.
- Identify compatibility risks.
- Run existing tests and build when possible.

Deliverables:

- `docs/LECTIO_AUDIT.md`
- `docs/LECTIO_ARCHITECTURE.md`
- `docs/ROADMAP_STATUS.md`
- `docs/reports/L0_AUDIT_REPORT.md`

Acceptance criteria:

- Existing project state documented.
- Technical stack verified.
- Risks identified.
- No unnecessary rewrite performed.

Stop and report before major implementation.

## L1 — Application Foundation

Objective: Establish the mobile application.

Tasks:

- Configure the application.
- Configure navigation.
- Establish design tokens.
- Create the main screens.
- Implement basic reusable components.
- Establish theme and dark mode foundations.

Deliverables:

- Working mobile application shell.
- Home screen.
- Library screen.
- Settings screen.
- Navigation.
- UI documentation.

Acceptance criteria:

- Application launches.
- Navigation works.
- UI is responsive.
- No major build errors.

## L2 — Document Library and PDF Import

Objective: Import and manage documents.

Tasks:

- Implement document picker.
- Handle imported PDF files.
- Create document metadata.
- Display the library.
- Support document opening and removal.
- Handle errors and duplicates.

Deliverables:

- PDF import.
- Document library.
- Document management.
- Tests.

Acceptance criteria:

- Valid PDFs can be imported.
- Invalid files are handled.
- Documents can be reopened.
- Library state persists.

## L3 — PDF Extraction and Structure

Objective: Extract usable text.

Tasks:

- Evaluate PDF extraction options.
- Implement extraction.
- Reconstruct paragraphs.
- Detect page boundaries.
- Handle headings and lists.
- Preserve source references.
- Identify unsupported scanned documents.

Deliverables:

- PDF processing pipeline.
- Structured text model.
- Extraction tests.
- Known limitation report.

Acceptance criteria:

- Text can be extracted from supported PDFs.
- Content is not silently discarded.
- Original document remains accessible.
- Extraction failures are reported.

## L4 — Reading Engine and Navigation

Objective: Create the core reading experience.

Tasks:

- Implement structured reading units.
- Implement sentence and paragraph navigation.
- Implement context restoration.
- Implement reading position persistence.
- Implement normal reading view.

Deliverables:

- Reading engine.
- Reader interface.
- Navigation controls.
- Tests.

Acceptance criteria:

- User can read extracted text.
- Navigation works.
- Context can be restored.
- Reading position persists.

## L5 — RSVP and ORP

Objective: Implement controlled rapid reading.

Tasks:

- Implement RSVP.
- Implement ORP pivot.
- Add WPM control.
- Add pause and resume.
- Add previous and next navigation.
- Implement punctuation-aware timing.
- Calculate effective WPM.

Deliverables:

- RSVP reader.
- ORP positioning.
- Timing engine.
- Tests.

Acceptance criteria:

- Reading speed is adjustable.
- Pause and resume work.
- Navigation is synchronized.
- Effective speed is not confused with nominal speed.

## L6 — Advanced Reading Assistance

Objective: Add the remaining reading modes.

Tasks:

- Implement word-start emphasis.
- Implement syntax-aware chunking.
- Implement reading window.
- Implement pacer.
- Implement gradient assistance.
- Add independent settings.
- Define reading profiles.

Deliverables:

- Advanced reading modes.
- Settings.
- Functional tests.

Acceptance criteria:

- Each feature can be enabled or disabled independently.
- Features do not corrupt original text.
- Reading context is preserved.
- Visual effects remain configurable.

## L7 — SinusEngine Integration

Objective: Connect Lectio to the actual SinusEngine.

Tasks:

- Inspect the real SinusEngine repository.
- Verify its current API.
- Identify a compatible integration method.
- Evaluate package or Git dependency.
- Implement the real adapter.
- Test rendering compatibility.
- Preserve conventional typography fallback.

Deliverables:

- `docs/SINUS_INTEGRATION.md`
- Sinus adapter implementation.
- Integration tests.
- Compatibility report.

Acceptance criteria:

- Integration is based on verified SinusEngine capabilities.
- No invented API.
- Lectio remains functional if Sinus features are unavailable.
- The integration can be upgraded independently.

If SinusEngine is not sufficiently mature, keep the adapter isolated and report the blocker rather than creating a fake integration.

## L8 — Optimization and Beta Release

Objective: Prepare a stable beta.

Tasks:

- Test long documents.
- Test Android and iOS.
- Optimize performance.
- Fix critical defects.
- Verify storage and privacy behavior.
- Evaluate reading modes.
- Prepare release notes.

Deliverables:

- `docs/LECTIO_TEST_REPORT.md`
- `docs/LECTIO_BENCHMARK.md`
- `docs/LECTIO_RELEASE_NOTES.md`
- Beta release candidate.

Acceptance criteria:

- Critical tests pass.
- Known limitations are documented.
- No critical unresolved defects.
- Platform compatibility is verified.
- Beta readiness is explicitly evaluated.

# 14. MILESTONE REPORTING

Create and maintain:

```text
docs/
├── reports/
├── architecture/
├── decisions/
├── testing/
├── ROADMAP_STATUS.md
├── DECISIONS.md
└── OPEN_QUESTIONS.md
```

Every milestone must produce a separate report.

Example:

`docs/reports/L0_AUDIT_REPORT.md`

`docs/reports/L1_FOUNDATION_REPORT.md`

`docs/reports/L2_PDF_IMPORT_REPORT.md`

And so on.

## Required report format

### 1. Status

- Completed.
- Partially completed.
- Blocked.
- Not started.

### 2. Objective

What the milestone was supposed to achieve.

### 3. Work performed

Describe actual work.

### 4. Files affected

List important files created, modified and deleted.

### 5. Technical decisions

Explain choices and justifications.

### 6. Tests

Report:

- Tests executed.
- Tests passed.
- Tests failed.
- Tests not executed.
- Build result.
- Platform tested.

Never claim tests passed if they were not run.

### 7. Problems and risks

List remaining issues.

### 8. Questions

List decisions requiring user input.

### 9. Next milestone

Explain readiness and prerequisites.

### 10. Git status

Report:

- Branch.
- Commit hashes.
- Working tree status.
- Push status.
- Pull request status if applicable.

Never claim a commit or push succeeded without verification.

# 15. USER CLARIFICATION PROTOCOL

Claude Code must distinguish between:

- Technical decisions that it can safely make.
- Product decisions that require the user's approval.
- Architecture decisions that materially affect future compatibility.

Create `docs/OPEN_QUESTIONS.md`.

Each question must include:

- Unique ID.
- Related milestone.
- Exact question.
- Why it matters.
- Available options.
- Advantages and disadvantages.
- Recommended option when justified.
- Whether development is blocked.

Do not interrupt the user for minor implementation details.

Continue all independent tasks that can safely proceed.

When a decision is necessary:

1. Record it.
2. Explain the consequences.
3. Present concrete choices.
4. Give a recommendation when possible.
5. Stop only the work that depends on the answer.

After the user answers:

- Record the decision in `docs/DECISIONS.md`.
- Update documentation.
- Resume the affected work.
- Include the decision in the next report.

# 16. GITHUB AND DEVELOPMENT RULES

- Work in the `lectio` repository only.
- Do not modify the `sinusengine` repository from this project.
- Do not copy the entire SinusEngine codebase.
- Do not rewrite the repository without auditing it.
- Do not delete existing working functionality without authorization.
- Keep milestones small and reviewable.
- Keep the application buildable.
- Run tests after significant changes.
- Document dependencies and versions.
- Never hide errors or incomplete functionality.
- Never report simulated functionality as a completed integration.

Use commits that clearly describe the milestone and changes.

Do not automatically publish a public application or deploy production services.

# 17. FIRST INSTRUCTION TO CLAUDE CODE

You are working in the GitHub repository `lectio`.

Read this complete master specification before modifying the project.

Start with L0 — Repository Audit.

Do not begin by implementing all the application features.

First:

1. Inspect the repository.
2. Identify the existing framework and code.
3. Verify Expo and React Native compatibility.
4. Inspect the current project structure.
5. Identify missing foundations.
6. Run available tests and build checks.
7. Document the architecture and risks.
8. Create the milestone reporting system.
9. Identify any important product or architecture questions.

Do not assume the repository is empty.

Do not impose a new stack without checking what is already present.

Do not begin a major rewrite before the audit report.

At the end of L0, provide:

- Complete audit report.
- Current project status.
- Recommended architecture.
- Technical risks.
- Files inspected and created.
- Build and test results.
- Open questions.
- Exact proposal for L1.

Stop after presenting the L0 report.

The goal is to build Lectio as a reliable mobile reading product, progressively, with measurable progress and a clean future integration with SinusEngine.
