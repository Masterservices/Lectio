# Labo PDF

Prototype jetable qui compare des moteurs PDF sur Android. Il est **séparé de Lectio** : autre application
(`com.masterservices.lectio.pdflab`), autres dépendances, autre workflow. Lectio n'importe rien d'ici.

- Résultats : [rapport comparatif](../../docs/reports/L2_PDF_PROTOTYPE_REPORT.md)
- `src/` : application d'essai ; `src/steps.ts` contient tous les tests
- `modules/lab-probe/` : mesures à l'écran, et candidat C (`PlatformPdf.kt`, `LabPageView.kt`)
- `scripts/make_pdfs.py` : fabrique les PDF de test ; `scripts/lab_check.py` : lance tout sur émulateur

Compilation : workflow « PDF lab » sur GitHub. À supprimer quand la décision sera prise.
