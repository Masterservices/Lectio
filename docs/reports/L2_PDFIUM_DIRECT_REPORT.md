# Essai isolé : A, C et PDFium direct

## 1. Statut

**Essai terminé sur émulateurs (Android 12, 14 et 15) et sur ordinateur. Aucun résultat physique : le passage sur le
Huawei est en attente. Aucune intégration dans Lectio.**

En bref :

- **PDFium direct affiche les 33 apparences enregistrées qui doivent apparaître telles quelles**, sur les trois
  versions d'Android. A et C : aucune sur Android 12 et 14, sept sur Android 15.
- **Mémoire proche de C, nettement sous A**, après un remède trouvé pendant l'essai (section 6).
- **Vitesse proche de C.** Un plan très chargé se dessine 2 à 3 fois plus vite sur Android 12 et 14.
- **Aucun plantage** et aucun document resté ouvert.
- **Prix : 6,7 Mo de plus par téléphone**, et des mises à jour de sécurité à notre charge.

Les couvertures gardent le moteur Android actuel, comme décidé. Rien n'a été changé dans A, dans C, ni dans Lectio.

## 2. Ce qui a été construit

Un module à part, `prototypes/pdf-lab/modules/lab-pdfium`, avec son propre écran. Les tests 0.2.0, l'audit et leurs
résultats restent accessibles dans le labo.

| Élément | Choix |
| --- | --- |
| Moteur | PDFium 8230, sans JavaScript ni XFA, de [pdfium-binaries](https://github.com/bblanchon/pdfium-binaries) |
| Vérification | Version et empreintes fixées dans `get_pdfium.sh` ; un autre fichier est refusé |
| Notre code | Environ 100 lignes de C (`core.c`), un lien Android (`jni.c`) et `Pdfium.kt` |
| Affichage | Copie de la liste de C : seule la fonction qui dessine change |

La bibliothèque B n'est pas réintroduite : aucune enveloppe extérieure n'est utilisée.

## 3. Méthode

Mêmes documents, même écran et mêmes gestes pour les trois moteurs. Chaque mesure de mémoire a son propre
processus. Le dessin et le temps ont été mesurés deux fois par version d'Android ; la mémoire, quatre fois par moteur, dont
deux avec le remède pour PDFium.

- **Fidélité :** la première page affichée à l'écran est copiée puis comparée à une image faite par MuPDF, un logiciel
  sans code commun avec PDFium. 119 champs, annotations et témoins sont ensuite vérifiés un par un.
- **Pixels :** pourcentage de pixels dont une couleur s'écarte de plus de 48 niveaux sur 255. Une petite valeur
  reste normale : chaque logiciel lisse les lettres à sa façon.
- **A n'offre pas de miniature ni de mode impression.** Ces deux lignes ne concernent que C et PDFium.

## 4. Fidélité

### Champs et annotations, pendant la lecture

| Contenu du PDF | A et C, Android 12 et 14 | A et C, Android 15 | PDFium direct, partout |
| --- | --- | --- | --- |
| Champs avec apparence enregistrée (7) | 0 | 7 | **7** |
| Les six annotations de l'audit, avec apparence (12) | 0 | 0 | **12** |
| Quatorze autres types d'annotation, avec apparence (14) | 0 | 0 | **14** |
| Contenu aplati dans la page (20) | 20 | 20 | 20 |

Chacune des six annotations de l'audit est testée avec et sans droit d'impression, d'où 12 cas.

Douze autres cas ont une apparence enregistrée qui n'est pas montrée telle quelle :

| Cas | Nombre | Ce que fait PDFium | Conforme à votre demande ? |
| --- | --- | --- | --- |
| Annotation marquée « masquée » | 2 | Rien | Oui |
| Case dont l'état enregistré est « non » | 2 | Suit l'état enregistré | Oui |
| Fichier qui demande de reconstruire ses champs | 6 | **Redessine à partir de la valeur** | À décider : voir section 9 |
| Même fichier, champ sans valeur | 1 | Rien | À décider, idem |
| Fenêtre associée à une note | 1 | Rien | Non : limite de PDFium |

### Apparence absente ou invalide

| Élément | PDFium direct |
| --- | --- |
| Texte, liste déroulante, liste ouverte, bouton : apparence absente | Valeur reconstruite |
| Mêmes champs : apparence invalide | Rien, sauf si le fichier demande la reconstruction |
| **Case cochée et bouton radio, apparence absente ou invalide** | **Cadre vide : l'utilisateur croit que rien n'est coché** |
| Surlignage, dessin, cadre, note, soulignement, texte barré, ligne ondulée, ellipse | Reconstruits |
| Texte ajouté | Fond coloré reconstruit, texte non dessiné dans notre cas |
| Tampon, ligne, polygone, ligne brisée, insertion, fichier joint, lien, filigrane, caviardage, son, écran | Rien |

### Écart de pixels avec la référence, pendant la lecture

Les valeurs sont en %. Les deux séries ont donné exactement les mêmes nombres.

| Document | A, Android 12 | C, Android 12 | PDFium, Android 12 | A, Android 15 | C, Android 15 | PDFium, Android 15 |
| --- | --- | --- | --- | --- | --- | --- |
| Formulaire rempli | 4,47 | 4,51 | **0,30** | 0,28 | 0,30 | 0,30 |
| Annotations | 5,31 | 5,08 | **1,26** | 5,05 | 5,08 | **1,26** |
| Audit, formulaire | 7,17 | 7,01 | **2,85** | 2,58 | 2,84 | 2,85 |
| Audit, à reconstruire | 3,28 | 3,11 | 3,11 | 2,87 | 3,11 | 3,11 |
| Audit, annotations | 10,56 | 10,87 | **1,69** | 10,56 | 10,87 | **1,69** |
| Autres annotations, 1 | 7,31 | 7,23 | **1,55** | 7,38 | 7,23 | **1,55** |
| Autres annotations, 2 | 3,18 | 3,08 | **1,40** | 3,24 | 3,08 | **1,40** |
| Texte français | 1,64 | 2,69 | 2,39 | 1,64 | 2,69 | 2,39 |
| Texte arabe | 1,08 | 1,26 | 0,92 | 1,08 | 1,26 | 0,92 |
| Transparence | 2,20 | 2,79 | 2,81 | 2,21 | 2,79 | 2,81 |
| Page scannée | 0,01 | 0 | 0 | 0,01 | 0 | 0 |
| Plan de 30 000 traits | 4,19 | 7,79 | 7,79 | 4,18 | 7,79 | 7,79 |
| Polices non incluses | 1,07 | 1,08 | 1,08 | 1,08 | 1,08 | 1,07 |

À savoir :

- L'écart restant des documents d'audit vient surtout des éléments **sans** apparence : MuPDF et PDFium les
  inventent chacun à leur façon.
- Sur « à reconstruire », PDFium n'a pas un meilleur chiffre que C, car ce fichier contient aussi beaucoup d'éléments
  que MuPDF dessine autrement. L'examen case par case montre pourtant les champs absents avec C et présents avec PDFium.
- **Contrôle :** PDFium réglé comme Android 12 redonne les mêmes manques que C. La différence vient bien des
  réglages, pas de la version.

### Miniatures et impression

- **Miniatures :** mêmes éléments visibles que pendant la lecture, sur les 119 cas.
- **Impression :** idem, sauf les six annotations qui interdisent l'impression. PDFium les cache, ce qui est voulu.

## 5. Captures

De gauche à droite : référence, A, écart de A, C, écart de C, PDFium, écart de PDFium. Le rouge marque une différence.

Annotations de l'audit, Android 12 :

![Annotations, Android 12](essai-pdfium-direct/captures/android-31-audit-annotations.jpg)

Formulaire rempli, Android 12 :

![Formulaire, Android 12](essai-pdfium-direct/captures/android-31-formulaire.jpg)

Formulaire rempli, Android 15 :

![Formulaire, Android 15](essai-pdfium-direct/captures/android-35-formulaire.jpg)

Les treize documents d'Android 12 et cinq d'Android 15 sont dans
[`captures`](essai-pdfium-direct/captures). Les mesures complètes sont dans
[`donnees-brutes`](essai-pdfium-direct/donnees-brutes).

## 6. Mémoire

En Mo, pour ce processus seulement. Moyenne puis maximum, relevés deux fois par seconde : un pic plus court peut
échapper. L'écart entre deux nombres montre la dispersion des passages.

| Test | Moteur | Android 12 | Android 14 | Android 15 |
| --- | --- | --- | --- | --- |
| 20 cycles de lecture, 4 documents | A | 86 à 102 ; max 123 à 137 | 83 à 85 ; max 117 à 123 | 85 à 88 ; max 114 à 138 |
| | C | 83 à 85 ; max 100 à 105 | 83 ; max 98 à 112 | 81 à 82 ; max 95 à 101 |
| | **PDFium** | 82 à 83 ; max 96 à 99 | 80 à 81 ; max 94 à 99 | 78 à 79 ; max 91 à 94 |
| Lecture de 60 pages scannées | A | 136 à 138 ; max 170 à 172 | 134 à 136 ; max 162 à 170 | 156 à 157 ; max 200 à 213 |
| | C | 88 à 89 ; max 110 à 121 | 88 à 91 ; max 114 à 126 | 106 à 107 ; max 142 à 150 |
| | PDFium, sans remède | 107 ; max 144 à 145 | 106 à 108 ; max 142 à 144 | 104 à 105 ; max 141 à 147 |
| | **PDFium, avec remède** | 90 ; max 114 à 118 | 87 à 90 ; max 112 à 113 | 85 à 86 ; max 107 à 120 |
| 20 cycles de miniatures | C | 60 à 65 ; max 105 à 118 | 62 à 65 ; max 115 à 117 | 59 à 62 ; max 68 à 75 |
| | **PDFium** | 59 à 61 ; max 61 à 65 | 58 à 60 ; max 63 à 70 | 56 à 58 ; max 59 à 72 |

### Le problème trouvé, et son remède

PDFium garde en mémoire les données de **chaque page déjà lue** tant que le document reste ouvert. Sur ordinateur, 30
pages scannées font passer la mémoire utilisée de 7 à 33 Mo, avec ou sans annotations. Un livre scanné de 500 pages
pourrait donc approcher 450 Mo (estimation, non mesurée).

- **Remède essayé :** rouvrir le document toutes les 8 pages. La mémoire reste alors entre 7 et 13 Mo sur ordinateur, et
  revient au niveau de C sur émulateur. Rouvrir prend environ 1 ms ou moins avec nos fichiers.
- **A et C montrent la même hausse sur Android 15.** L'explication probable est la version plus récente de PDFium
  fournie par Android 15 ; je n'ai pas vérifié son code.

### Après les cycles

- PDF restés ouverts : **0** pour les trois moteurs. Images de miniatures retenues : **0 sur 220**, avec C et PDFium.
- PDFium : 0 document, 0 formulaire et 0 page encore ouverts à la fin.
- Au repos, le total monte de 1 à 6 Mo en 20 cycles, **de la même façon pour les trois moteurs**. L'audit avait déjà
  relié cette petite hausse à l'affichage.

## 7. Temps

En millisecondes, valeur médiane des deux séries.

| Mesure | Moteur | Android 12 | Android 14 | Android 15 |
| --- | --- | --- | --- | --- |
| Première page visible, 1 000 pages | A | 162 | 112 | 112 |
| | C | 164 | 77 | 100 |
| | PDFium | 127 | 95 | 105 |
| Saut à la page 500 | A | 112 | 96 | 86 |
| | C | 144 | 112 | 130 |
| | PDFium | 149 | 141 | 123 |
| Première page visible, scan | A | 275 | 208 | 177 |
| | C | 188 | 134 | 135 |
| | PDFium | 182 | 129 | 133 |
| Dessin seul, page scannée | C | 62 | 48 | 41 |
| | PDFium | 56 | 40 | 39 |
| Dessin seul, plan de 30 000 traits | C | 730 | 496 | 204 |
| | PDFium | 273 | 210 | 202 |

Un écart de moins de 50 ms entre deux moteurs n'est pas significatif ici : la vitesse des machines d'essai varie. A est un
peu plus rapide pour sauter à une page. **Pages en retard sur 60 : 0 pour les trois moteurs.**

## 8. Stabilité, taille et limites

### Stabilité

| Test | A | C | PDFium |
| --- | --- | --- | --- |
| 24 documents ouverts dans le lecteur, dont faux, vide, tronqué, protégé et abîmé | 20 ouverts, 4 refus propres | Idem | Idem |
| 60 fermetures immédiates, puis nouvelle ouverture | Réussi | Réussi | Réussi |
| Toutes les pages, dont 1 000 pages et 100 pages scannées | Pas de fonction pour ce test | 0 échec | 0 échec |
| Plantages, 12 passages par moteur | 0 | 0 | 0 |

Sur ordinateur, le code C du module a aussi été exécuté trois fois sur 23 de ces documents (40 premières pages au plus)
avec un détecteur d'erreurs mémoire : aucune
erreur et aucune fuite.

### Taille ajoutée, pour un téléphone comme le vôtre (arm64)

| Moteur | Sur le téléphone | À télécharger, environ |
| --- | --- | --- |
| A | Négligeable | Négligeable |
| C | Négligeable | Négligeable |
| PDFium direct | **6,7 Mo**, dont 9 Ko pour notre code | 3,4 Mo |

### Limites

| | A et C | PDFium direct |
| --- | --- | --- |
| Champs et annotations | Selon la version d'Android | Identiques partout |
| Mises à jour de sécurité | Par le système du téléphone | **À publier par nous** : un PDF piégé vise d'abord le moteur |
| Formulaires XFA (ancien format Adobe) | Non testés | Non affichés |
| Calculs et scripts des formulaires | Non exécutés | Non exécutés, choix volontaire |
| Remplir un champ ou annoter | Non testé | Non testé |
| Polices non incluses dans le PDF | Celles du téléphone | Celles du téléphone : le Huawei peut différer |
| Téléphones 32 bits | Compatibles en principe | Non compilé, non testé |
| Zoom | Non comparé | Non comparé |

## 9. Appels PDFium et options

| Moment | Appel | Rôle |
| --- | --- | --- |
| Démarrage | `FPDF_InitLibraryWithConfig` | Une fois, seulement si PDFium est utilisé |
| Ouverture | `FPDF_LoadDocument` | Lit le fichier au besoin |
| | `FPDFDOC_InitFormFillEnvironment` | **Active les champs** |
| | `FPDF_SetFormFieldHighlightAlpha(0)` | Pas de teinte ajoutée sur les champs |
| Page | `FPDF_LoadPage`, `FORM_OnAfterLoadPage` | Prépare la page et ses champs |
| Dessin | `FPDF_RenderPageBitmap` avec `FPDF_ANNOT` | **Page et annotations** |
| | `FPDF_FFLDraw` | **Champs de formulaire** |
| Fermeture | `FORM_OnBeforeClosePage`, `FPDF_ClosePage`, `FPDFDOC_ExitFormFillEnvironment`, `FPDF_CloseDocument` | Libère tout |

| Mode | Options |
| --- | --- |
| Lecture et miniature | `FPDF_ANNOT`, `FPDF_LCD_TEXT`, `FPDF_REVERSE_BYTE_ORDER` |
| Impression | `FPDF_ANNOT`, `FPDF_PRINTING`, `FPDF_REVERSE_BYTE_ORDER` |
| Contrôle « comme Android 12 » | `FPDF_LCD_TEXT`, `FPDF_REVERSE_BYTE_ORDER`, sans champs |

- Un seul fil d'exécution : PDFium n'accepte pas deux appels en même temps.
- Un champ semi-transparent n'est dessiné qu'une fois malgré les deux appels de dessin (vérifié).
- `FORM_DoDocumentOpenAction` n'est jamais appelé : aucune action du document n'est lancée.
- **Fichiers qui demandent la reconstruction (`NeedAppearances`) :** PDFium remplace alors l'apparence enregistrée par
  la valeur du champ. Android 15 fait de même. Garder l'apparence enregistrée demanderait un travail en plus.

### Différences entre versions d'Android

| | Android 12 et 14 | Android 15 |
| --- | --- | --- |
| A et C, champs | Jamais dessinés | Dessinés |
| A et C, annotations | Jamais dessinées | Pas dessinées avec leurs appels actuels |
| A et C, mémoire en lecture longue | Plus basse | Plus élevée |
| **PDFium direct** | **119 cas identiques** | **119 cas identiques** |

## 10. Avis, avant votre essai physique

**PDFium direct est le meilleur candidat pour la lecture**, car lui seul respecte votre priorité de fidélité sur
Android 12. C reste le plus léger à maintenir, et le moteur Android reste adapté aux couvertures.

Cet avis dépend du Huawei. Il changerait en cas de plantage, de mémoire nettement supérieure à C ou de pages en retard.

Points à prévoir si vous autorisez un jour l'intégration :

1. Un suivi des versions de PDFium, pour la sécurité.
2. Un avertissement pour les cases sans apparence, qui semblent non cochées.
3. Une couverture peut montrer un formulaire vide alors que la lecture le montre rempli.
4. Un essai du zoom et de vrais PDF, non couverts ici. Tous les documents actuels sont fabriqués pour le test.
5. L'ajout des licences de PDFium et de ses composants.

## 11. Test sur le Huawei

Environ 30 minutes, en cinq étapes. L'ancien labo peut être remplacé : ses résultats sont conservés.

1. Installer, ouvrir et attendre la fin de la préparation. Si **Fermer le labo** apparaît, le toucher, attendre
   15 secondes et rouvrir.
2. Toucher **Lancer : 1. Dessin**. Ne pas toucher l'écran.
3. À la fin, toucher **Fermer le labo**, attendre 15 secondes, rouvrir et lancer l'étape suivante. Faire ainsi les cinq.
4. Toucher **Partager la comparaison** et m'envoyer le texte.
5. Dans « Regarder un document », comparer A, C et PDFium sur « Formulaire » et « Annotations ».

## 12. Vérifications

- [Compilation et 22 groupes de tests réussis](https://github.com/Masterservices/Lectio/actions/runs/52474037165), dont
  les dix anciens groupes A/C, miniatures et audit.
- Première série : toutes les mesures abouties, mais mon bouton de partage restait caché tant que l'étape 1 n'était pas
  faite. Corrigé, et contrôlé dans la seconde.
- Empreinte SHA-256 du labo 0.3.0 : `1677b863bdf8b031ba5b78df72a91751805e22e49b01e21db71288f2c24c8c97`.

**Arrêt ici.** Aucune intégration ne sera proposée ni commencée sans votre autorisation explicite.
