# Decisions

| ID | Date | Decision | Status |
| --- | --- | --- | --- |
| D-001 | 2026-12-28 | Use Expo SDK 58 with the versions Expo pins, TypeScript strict mode and Expo Router | Accepted with L1 |
| D-002 | 2026-12-28 | Keep the reading engine as pure TypeScript, independent of React Native | Accepted with L1 |
| D-003 | 2026-12-28 | Put PDF libraries behind `src/integrations/pdf/` | Accepted with L1 |
| D-004 | 2026-12-28 | Store reading positions as raw-text offsets, not word indexes | Proposed, applies in L3/L4 |
| D-005 | 2026-12-28 | Support French, English and Arabic, with right-to-left layout for Arabic (answers Q-003) | Superseded by D-011 |
| D-006 | 2026-12-28 | The repository must be private (answers Q-004) | Confirmed by the user, **not applied yet**: see Q-004 |
| D-007 | 2026-12-28 | Lectio is independent of SinusEngine; integration waits for L7, after its API is verified | Confirmed by the user |
| D-008 | 2026-12-28 | Start L1; L2 requires separate authorization | Confirmed by the user |
| D-009 | 2026-12-28 | Set layout direction on the root view, so language changes need no restart | Accepted in L1 |
| D-010 | 2026-12-28 | Use a small typed message catalog instead of a translation library | Accepted in L1; revisit if plurals become complex |
| D-011 | 2026-12-28 | Support exactly five languages: French, English, Arabic, Russian and German. Right-to-left for Arabic only. Save the chosen language | Confirmed by the user; replaces D-005 |
| D-012 | 2026-12-28 | Save preferences with the key-value store of `expo-sqlite`: it reads synchronously, so the first screen is already in the right language, and L2 needs the package anyway. Appearance is saved the same way | Accepted in L1 |
| D-013 | 2026-12-28 | Visual direction: neutral surfaces, violet actions, orange reading mark, Literata and Noto Naskh Arabic for titles and reading | Approved by the user **as a working base, not as the final design**. Extended by D-017 |
| D-014 | 2026-12-28 | Three tabs: Home, Library, Settings. Statistics opens from Settings | Rejected by the user; replaced by D-018 |
| D-015 | 2026-12-28 | Sample documents exist only in development and preview builds; production shows real empty states | Accepted in L1 |
| D-016 | 2026-12-28 | Use Reanimated for sheets, page changes and reader controls, because it honors the reduce-motion setting | Accepted in L1 |
| D-017 | 2026-12-28 | Keep the violet and orange identity, fonts by language, both themes, and an immersive interface compatible with SinusEngine's mathematical concept | Confirmed by the user. Sine wave accepted **on Home and Progress only**, discreet and decorative |
| D-018 | 2026-12-28 | Four tabs: Home, Library, Progress, Settings. Statistics are reached directly in Progress | Confirmed by the user; replaces D-014 |
| D-019 | 2026-12-28 | Do not use the name "Bionic Reading". The feature is "Mise en évidence des débuts de mots" (English: "Word-start emphasis"). It stays independent of the other modes and customizable (answers Q-008) | Confirmed by the user; built in L6 |
| D-020 | 2026-12-28 | Build an Android preview on GitHub Actions and check it on an emulator after each interface change | Accepted in L1 |
| D-021 | 2026-12-28 | Finish L1 on Android. iPhone tests wait; iOS limits are documented | Confirmed by the user |
| D-022 | 2026-12-28 | L1 is not validated until the user has reviewed the Android screenshots and tested the app on a phone. Its functions do not change without the user's agreement | Confirmed by the user |
| D-023 | 2026-12-28 | Keep the small static wave in empty-screen illustrations; no wave on a reading page | Confirmed by the user |
| D-024 | 2026-12-28 | Check reader layout on an Android emulator, not only in a browser: the two compute widths differently | Accepted in L1 |
| D-025 | 2026-12-28 | L1 is validated after the owner's tests on a Huawei phone. This also approves the visual direction shown (answers Q-009) and meets the condition of D-022 | Confirmed by the user |
| D-026 | 2026-12-28 | Write the L2 specification only. L2 development waits for the answers to Q-006, Q-010 to Q-013 and an explicit authorization | Confirmed by the user |
| D-027 | 2026-12-28 | Full text extraction stays in L3. L2 may prepare the ground but not L3's architecture (answers Q-010) | Confirmed by the user |
| D-028 | 2026-12-28 | Imported PDFs are copied to Lectio's private storage, chosen with Android's picker, without general storage access (answers Q-006). Permissions stay minimal | Confirmed by the user |
| D-029 | 2026-12-28 | L2 includes renaming, categories and resuming at the last page (answers Q-013) | Confirmed by the user |
| D-030 | 2026-12-28 | Only an isolated prototype comparing PDF engines is authorized. A dependency is kept only if really needed. The engine choice and L2a wait for the user's Huawei test and approval | Confirmed by the user |
| D-031 | 2026-12-28 | Remove engine B (`react-native-pdf`) for good, without trying to repair it | Confirmed by the user |
| D-032 | 2026-12-28 | Retest engines A and C in the isolated prototype, one engine per process. No engine is integrated and L2a does not start before the user's phone tests and authorization | Confirmed by the user |
| D-033 | 2026-12-28 | Test Android's own engine for thumbnails, subject to checks on complex documents | Confirmed by the user; final choice pending |
| D-034 | 2026-12-29 | Audit the missing form fields and annotations and the thumbnail memory, as a separate milestone. No correction and no production change without explicit authorization | Confirmed by the user |
| D-035 | 2026-12-29 | Covers keep Android's current engine for now, unchanged | Confirmed by the user |
| D-036 | 2026-12-29 | Reading must show form fields and annotations whose appearance is saved in the PDF. Fidelity to the document comes first | Confirmed by the user |
| D-037 | 2026-12-29 | Direct PDFium may be tried in the lab only, as an independent module. No integration in Lectio is authorized | Confirmed by the user |
| D-038 | 2026-12-29 | Direct PDFium 162.0.8230 becomes the priority candidate for the reading engine after the Huawei run of lab 0.3.0. Production integration stays forbidden until the user reads the final audit and authorizes it | Confirmed by the user |
| D-039 | 2026-12-30 | One last trial, lab only: PDFium in a separate process with a time limit, fuller fallback fonts, and images erased at once. No production integration | Confirmed by the user |

Reasons are in [LECTIO_ARCHITECTURE.md](LECTIO_ARCHITECTURE.md) and
[LECTIO_AUDIT.md](LECTIO_AUDIT.md). Answers to open questions are recorded here.
