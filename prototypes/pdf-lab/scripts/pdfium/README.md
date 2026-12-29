# Outils de l'audit PDFium

- `core_test.c` : exécute le code C du labo sur ordinateur, avec contrôle de la mémoire
- `core.py` : appelle ce même code depuis Python ; `forms_check.py` : liste les valeurs qu'un lecteur ne voit pas
- `compare_corpus.py` : compare PDFium, MuPDF et Poppler sur de nombreux PDF et trie les écarts
- `make_final_pdfs.py` : fabrique les cas réels de formulaires et d'annotations
