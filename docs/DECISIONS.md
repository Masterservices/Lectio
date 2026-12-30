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
| D-035 | 2026-12-29 | Build `lectiobetadrive`, a separate web edition for reading text books quickly, in its own folder. It does not depend on SinusEngine for now; this can be reviewed later | Confirmed by the user |
| D-036 | 2026-12-30 | In the web edition only, the orange guide moves sideways along a sine wave that follows the words and leaves it under them, and the line being read stays at the same height. This replaces the limits on waves of D-017 and D-023 there. A finger mode highlights the words as a finger passes, and moves the text up every three lines | Confirmed by the user |
| D-037 | 2026-12-30 | Put the web edition online at a public address, with GitHub Pages and a `gh-pages` branch that holds only the built files: choosing a file does not work in the preview inside the Claude app. The mobile app is not concerned | Requested by the user |
| D-038 | 2026-12-30 | In the web edition, recognise the text of scanned PDFs (OCR) with Tesseract, compiled for the browser. It is optional and runs on the device. Chosen after measuring speed, the five languages and old browsers, as the master specification asks: scribe.js is under AGPL, PaddleOCR is much heavier. The mobile app is not concerned | Requested by the user |
| D-039 | 2026-12-30 | In the web edition, the original pages of a PDF have their own full-screen view, turned by hand, with a plain zoom or a magnifying glass. Turning pages moves the reading place, and the reader can go back | Requested by the user |
| D-040 | 2026-12-30 | In the web edition, show on the page which sentence, paragraph or section the arrows move by, and hide "Section" when a book has no titles | The user saw no difference between the three choices |
| D-041 | 2026-12-30 | In the web edition, magnifiers slide a drawing made once, without a bent edge: redrawing it on every frame was jerky and cut the letters. A sixth reading mode, "Loupe", moves a glass along the lines at the chosen speed | Requested by the user after trying it |

Reasons are in [LECTIO_ARCHITECTURE.md](LECTIO_ARCHITECTURE.md) and
[LECTIO_AUDIT.md](LECTIO_AUDIT.md). Answers to open questions are recorded here.
