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
| D-013 | 2026-12-28 | Visual direction: neutral surfaces, violet actions, orange reading mark, Literata and Noto Naskh Arabic for titles and reading | **Proposed, awaiting approval (Q-009)** |
| D-014 | 2026-12-28 | Three tabs: Home, Library, Settings. Statistics opens from Settings | **Proposed, awaiting approval (Q-009)** |
| D-015 | 2026-12-28 | Sample documents exist only in development builds; production shows real empty states | Accepted in L1 |
| D-016 | 2026-12-28 | Use Reanimated for sheets, page changes and reader controls, because it honors the reduce-motion setting | Accepted in L1 |

Reasons are in [LECTIO_ARCHITECTURE.md](LECTIO_ARCHITECTURE.md) and
[LECTIO_AUDIT.md](LECTIO_AUDIT.md). Answers to open questions are recorded here.
