# Roadmap status

Last updated: 2026-12-30

| Milestone | Status | Report |
| --- | --- | --- |
| L0 Repository audit | Completed | [L0 report](reports/L0_AUDIT_REPORT.md) |
| L1 Application foundation | **VALIDÉ — tests physiques Huawei réussis** (Android). iOS postponed, not tested | [User validation](reports/L1_USER_VALIDATION_REPORT.md), [Foundation](reports/L1_FOUNDATION_REPORT.md), [UI/UX](reports/L1_UI_UX_REPORT.md), [Android](reports/L1_ANDROID_REPORT.md), [Reader fix](reports/L1_READER_FIX_REPORT.md) |
| L2 Document library and PDF import | Not started; isolated A/C retest done on emulators and on the owner's Huawei; engine choice and authorization are awaited | [Specification](specs/L2_SPECIFICATION.md), [PDF prototype](reports/L2_PDF_PROTOTYPE_REPORT.md), [memory analysis](reports/L2_PDF_MEMORY_ANALYSIS.md), [isolated retest](reports/L2_PDF_ISOLATED_RETEST_REPORT.md) |
| L2 audit: PDF thumbnails and memory | Audit completed on emulators; Huawei run and decisions awaited. No correction applied. Separate from the overall validation of lab 0.2.0, which stays open | [Audit](reports/L2_AUDIT_THUMBNAILS_MEMORY_REPORT.md) |
| L2 trial: direct PDFium, lab only | Final audit completed on a computer, emulators and the owner's Huawei (0.3.1, no anomaly). Conditional integration recommended; authorization awaited. Nothing integrated | [Trial](reports/L2_PDFIUM_DIRECT_REPORT.md), [final audit](reports/L2_PDFIUM_FINAL_AUDIT_REPORT.md) |
| L2 trial: PDFium in a separate process, lab only | Huawei run of 0.3.2 passed. Later analysis found two defects, not corrected. Decision awaited. Nothing integrated | [Report](reports/L2_PDFIUM_ISOLATED_PROCESS_REPORT.md), [analysis](reports/L2_PDFIUM_P_VS_S_ANALYSIS_REPORT.md) |
| L3 PDF extraction and structure | Not started | |
| L4 Reading engine and navigation | Not started | |
| L5 RSVP and ORP | Not started | |
| L6 Advanced reading assistance | Not started | |
| L7 SinusEngine integration | Not started | |
| L8 Optimization and beta release | Not started | |

L1 includes the interface in five languages (French, English, Arabic, Russian, German) with
the chosen language saved. Milestones L2 to L8 must deliver their interface text in all five.
Text-processing rules in L3 to L6 must also be planned for these five languages.

Allowed statuses: Not started, Partially completed, Blocked, Completed. `VALIDÉ` means completed and
accepted by the owner.
Each milestone report uses the ten sections in section 14 of
[the master specification](../LECTIO_MASTER_SPEC.md).
