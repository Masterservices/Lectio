# Labo PDF

Prototype jetable qui compare des moteurs PDF sur Android. Il est **séparé de Lectio** : autre application
(`com.masterservices.lectio.pdflab`), autres dépendances, autre workflow. Lectio n'importe rien d'ici.

- Essai de PDFium isolé : [rapport](../../docs/reports/L2_PDFIUM_ISOLATED_PROCESS_REPORT.md), `src/safe/`,
  `Safe*.kt`, `fonts.c`, `plugins/`, `scripts/pdfium/make_fallback_fonts.py`, `make_safe_pdfs.py`
- Audit final de PDFium : [rapport](../../docs/reports/L2_PDFIUM_FINAL_AUDIT_REPORT.md), `src/final/`,
  `LabFinalModule.kt`, `scripts/pdfium/`
- Essai de PDFium direct : [rapport](../../docs/reports/L2_PDFIUM_DIRECT_REPORT.md), module indépendant
  `modules/lab-pdfium/` (`get_pdfium.sh` télécharge le moteur), `src/pdfium/`, `scripts/make_pdfium_pdfs.py`,
  `scripts/pdfium/core_test.c`
- Audit des miniatures et de la mémoire : [rapport](../../docs/reports/L2_AUDIT_THUMBNAILS_MEMORY_REPORT.md),
  `src/audit.ts`, `LabAuditModule.kt`, `scripts/make_audit_pdfs.py`, `scripts/audit_flags.py`
- Résultats : [retest isolé de A et C](../../docs/reports/L2_PDF_ISOLATED_RETEST_REPORT.md),
  [première comparaison](../../docs/reports/L2_PDF_PROTOTYPE_REPORT.md)
- `src/` : application d'essai ; `src/measure.ts` contient les tests
- `modules/lab-probe/` : mesures à l'écran, et candidat C (`PlatformPdf.kt`, `LabPageView.kt`)
- `scripts/make_pdfs.py`, `scripts/make_complex_pdfs.py` : fabriquent les PDF de test et les références ;
  `scripts/lab_check.py` : lance tout sur émulateur

Compilation : workflow « PDF lab » sur GitHub. À supprimer quand la décision sera prise.
