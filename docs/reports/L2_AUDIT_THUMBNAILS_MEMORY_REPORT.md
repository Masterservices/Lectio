# Audit : miniatures PDF et cycle de vie de la mémoire

## 1. Statut

**Jalon d'audit distinct. Audit terminé sur émulateur (Android 12, 14 et 15) et sur ordinateur. Passage sur le
Huawei en attente. Aucune correction appliquée.**

Ce jalon ne clôt pas la validation globale du labo Lectio 0.2.0, qui reste ouverte.

En bref :

- **Les deux échecs ont la même cause : Android 12 et 14 ne dessinent jamais les champs ni les annotations.** Ce
  n'est pas une erreur de A, de C ou des miniatures. Les fichiers PDF sont intacts.
- **La lecture est touchée comme les miniatures**, avec A comme avec C. C'est maintenant mesuré à l'écran.
- **Aucun document PDF ni aucune image de page ne reste en mémoire** après 80 ouvertures et 220 miniatures.
- La présence du processus après fermeture est normale.

## 2. État de départ et règles suivies

Branche `claude/lectio-master-spec-9y4940`, propre, au commit `7f96b68`. L'audit vit dans `prototypes/pdf-lab/`,
séparé de Lectio.

- Moteurs A et C : aucune ligne modifiée (`PlatformPdf.kt`, `LabPageView.kt`, `engines.tsx`).
- Code de production : aucune ligne modifiée. Aucun test supprimé, aucune bibliothèque ajoutée ou remplacée.
- Les mesures de l'audit sont dans un module à part, `LabAuditModule.kt`. Le labo lui-même a reçu un écran d'audit.

Résultats du Huawei : je n'ai reçu que leur résumé (C environ 23,4 % sous A au pic, aucun retard, deux échecs de
fidélité). Le texte brut n'est pas archivé ici.

## 3. Causes

### Causes confirmées

| N° | Cause | Preuve |
| --- | --- | --- |
| 1 | Sur Android 12, la fonction `nativeRenderPage` appelle PDFium **sans** demander les annotations (`FPDF_ANNOT`) et **sans** l'appel qui dessine les champs (`FPDF_FFLDraw`) | Lecture du code d'Android 12 ; aucune des deux n'existe dans le fichier |
| 2 | Android 14 a exactement le même code | Fichiers comparés, aucune différence |
| 3 | Le mode impression change un seul réglage (`FPDF_PRINTING`), sans rapport avec ce manque | Même fonction |
| 4 | Ajouter ces deux éléments suffit à faire apparaître les champs et annotations | Démonstration sur ordinateur, avec le même appel et le même moteur PDFium |
| 5 | Android 15 dessine les champs, mais **masque volontairement** les annotations non demandées | Code d'Android 15 (`AnnotHider`), et mesures |
| 6 | Sa première version ne sait demander que surlignage, note et texte ajouté | Table `renderFlagsAnnotsMap`, et mesures |

### Fichiers et fonctions responsables

| Où | Fonction | Rôle |
| --- | --- | --- |
| Android 12 et 14, `libs/hwui/jni/pdf/PdfRenderer.cpp` | `nativeRenderPage`, lignes 72 à 110 | **Origine du manque** |
| Android 15, `pdf/framework/libs/pdfClient/page.cc` | `Page::Render`, lignes 80 à 106 | Masque les types non demandés |
| Android 15, `pdf/framework/libs/pdfClient/page.h` | `renderFlagsAnnotsMap`, ligne 44 | Liste des types possibles |
| Moteur C, `PlatformPdf.kt` | `render`, ligne 77 | Appelle Android, usage correct |
| Moteur A, `PdfRendererRecyclerView.java` | `update`, ligne 586 | Appelle la même fonction d'Android |

Code lu en lecture seule dans les miroirs publics d'Android
([frameworks/base, android-12.0.0_r1 et 14.0.0_r1](https://github.com/aosp-mirror/platform_frameworks_base/blob/android-12.0.0_r1/libs/hwui/jni/pdf/PdfRenderer.cpp),
[MediaProvider, android-15.0.0_r1](https://github.com/aosp-mirror/platform_packages_providers_mediaprovider/blob/android-15.0.0_r1/pdf/framework/libs/pdfClient/page.cc)).

### Hypothèses, non confirmées

- Le Huawei utilise le code standard d'Android 12. Très probable, car il montre les deux mêmes échecs, mais le code
  de Huawei n'est pas consultable.
- Le moteur récent d'Android peut être présent sur ce téléphone. La ligne « extension Android » de vos résultats
  le dira : il faut 13 ou plus.
- La petite hausse de mémoire liée à l'affichage vient des composants d'image de React Native (section 7).

## 4. Méthode

Trois documents d'audit contiennent 69 champs ou annotations et 20 témoins aplatis dans la page. Pour ne pas
confondre **valeur** et **apparence**, chaque apparence enregistrée est un rectangle rose qui ne contient jamais la
valeur. Un logiciel qui montre du rose dessine donc l'apparence ; un logiciel qui écrit « VALEUR 42 » reconstruit le
champ.

Le contenu réel de chaque fichier a été relu avec une autre bibliothèque avant tout dessin. Puis chaque cas a été
regardé de cinq façons : miniature, impression, écran réel de lecture avec A, avec C, et moteur récent d'Android.

## 5. Matrice : formulaires

« Aplati » veut dire dessiné dans la page elle-même. Miniature, impression, lecture A et lecture C ont donné **le
même résultat dans tous les cas**, donc une seule colonne suffit par version.

| Type | Contenu du fichier | Android 12 et 14 | Android 15 |
| --- | --- | --- | --- |
| Champ texte | Valeur + apparence | Rien | Apparence enregistrée |
| | Valeur seule | Rien | Valeur reconstruite |
| | Apparence invalide | Rien | Rien |
| Case cochée | Valeur + apparence | Rien | Apparence enregistrée |
| | Valeur seule, ou apparence invalide | Rien | **Case vide, trompeur** |
| Bouton radio choisi | Valeur + apparence | Rien | Apparence enregistrée |
| | Valeur seule, ou apparence invalide | Rien | **Bouton vide, trompeur** |
| Liste déroulante | Valeur + apparence | Rien | Apparence enregistrée |
| | Valeur seule | Rien | Valeur reconstruite |
| | Apparence invalide | Rien | Rien |
| Liste ouverte | Comme la liste déroulante | Rien | Idem |
| Bouton | Comme le champ texte | Rien | Idem |
| Case : valeur « oui », état affiché « non » | Contradiction dans le fichier | Rien | Suit l'état affiché, pas la valeur |
| Tous | Aplati | **Visible** | Visible |

Réponses à la mission 1 :

- **Sur Android 12, on ne voit ni valeur, ni apparence, ni reconstruction : rien du tout.**
- Sur Android 15, l'apparence enregistrée passe en premier. Sans elle, le moteur reconstruit à partir de la valeur.
- Certains fichiers demandent de reconstruire les apparences (`NeedAppearances`). Android 15 ignore alors
  l'apparence enregistrée et dessine la valeur, même si l'apparence était invalide.
- **Valeur modifiée mais non enregistrée :** elle n'existe que dans l'application qui la modifie. Testé sur Android
  15 : visible avant fermeture, disparue après réouverture, fichier inchangé. Une miniature lit le fichier, donc elle
  ne peut pas la montrer. Le moteur d'Android 12 ne permet aucune modification.

## 6. Matrice : annotations

Toutes sont bien présentes dans le fichier, relu avant le test.

| Type | Apparence dans le fichier | Miniature, impression, lecture A et C (Android 12, 14 et 15) | Moteur récent d'Android 15 |
| --- | --- | --- | --- |
| Surlignage | Enregistrée | Rien | **Visible** |
| Surlignage | Absente | Rien | **Reconstruit** |
| Dessin à main levée | Enregistrée ou absente | Rien | Rien, masqué |
| Texte ajouté | Enregistrée | Rien | **Visible** |
| Texte ajouté | Absente | Rien | Rien |
| Tampon | Enregistrée ou absente | Rien | Rien, masqué |
| Cadre | Enregistrée ou absente | Rien | Rien, masqué |
| Note | Enregistrée | Rien | **Visible** |
| Note | Absente | Rien | **Icône reconstruite** |
| Surlignage marqué « masqué » | Enregistrée ou absente | Rien, normal | Rien, normal |
| Tous les types | **Aplatie dans la page** | **Visible** | Visible |

L'interdiction d'imprimer une annotation ne change rien ici, puisque rien n'est dessiné. La documentation annonce
les tampons avec une version plus récente d'Android (extension 18) ; ce n'est pas testé.

### Ce que PDFium peut faire, sur ordinateur

Avec les deux appels manquants, PDFium dessine **toutes** les apparences enregistrées, sur les champs comme sur les
six types d'annotation. Limites observées : un tampon sans apparence reste invisible, et une case cochée sans
apparence semble vide.

## 7. Cycle de vie de la mémoire

Vingt cycles identiques : ouvrir 4 PDF, créer 11 miniatures, fermer les PDF, libérer les images, afficher les
miniatures, revenir à l'écran précédent, mesurer. Soit 80 ouvertures et 220 miniatures. Deux séries témoins suivent,
sans affichage puis sans PDF. Valeurs en Mo, dernière série.

| | Android 12 | Android 14 | Android 15 |
| --- | --- | --- | --- |
| Total au cycle 1 → 20 | 70 → 74 | 55 → 59 | 64 → 69 |
| Java au cycle 20 | 3 | 2 | 2 |
| Native, totale au cycle 20 | 37 | 24 | 28 |
| Native utilisée, cycle 1 → 20 | Compteur non fiable | 23,9 → 26,8 | 32,3 → 35,2 |
| Total, témoin **sans affichage** | 75 → 75 | 59 → 60 | 70 → 71 |
| Total, témoin **sans PDF** | 75 → 76 | 60 → 60 | 70 → 70 |
| Après 10, 30, 60 et 120 s | 74 partout | 59 partout | 69 partout |
| Cache d'images vidé | 59 | 56 | 59 |

Les départs diffèrent parce que l'écran d'accueil affichait parfois déjà les planches de l'audit du dessin. Seule
l'évolution compte. La première série, sans témoins, donne la même évolution.

### Ce qui reste en mémoire

| Élément | Pendant les cycles et 120 s après | Application quittée | Conclusion |
| --- | --- | --- | --- |
| PDF ouverts | **0** | 0 | Bien fermés |
| Documents encore référencés | **0 sur 80** | 0 | Bien libérés |
| Images de miniatures encore référencées | **0 sur 220** | 0 | Bien libérées |
| Cache d'images de React Native | 11 miniatures, environ 5 Mo | 0, vidé avant | **Volontaire**, stable |
| Activité (l'écran Android) | 1, au premier plan | **0, détruite** | Normal |
| Processus | Actif | Actif, puis **gelé** par Android 14 et 15 | Normal |

Chaque page est refermée par le code de C (`use`). Android refuse d'ailleurs d'ouvrir une page si la précédente est
restée ouverte, ce qui aurait arrêté le test.

### La petite hausse

Avec affichage, le total monte d'environ 0,2 Mo par cycle, dont 0,15 Mo de mémoire native réellement utilisée.

- **Le moteur PDF n'est pas en cause** : sans affichage, la native utilisée monte de 0,3 Mo en vingt cycles, comme
  sans aucun PDF.
- **La hausse est donc liée à l'affichage des onze images**, soit environ 13 Ko par image affichée.
- Après la fermeture de l'écran Android, la mémoire native utilisée retombe sous son niveau de départ, à environ 14 Mo.

Ce n'est pas une fuite de documents. À surveiller dans la future bibliothèque si des milliers de couvertures
défilent. La cause exacte dans React Native n'est pas établie.

### Limites de ces mesures

- Mémoire graphique : 0 sur émulateur, donc non mesurable ici.
- Sur Android 12, le compteur de mémoire native utilisée baisse sans fin, jusqu'à 0. Il n'est pas exploitable.
- Sur Android 14 et 15, l'application quittée est gelée. La mesure prévue à 60 s est arrivée vers 92 s, et celle à
  120 s manque.
- Le moteur A n'a pas de cycle de miniatures : elles utilisent toutes le chemin de C.

## 8. Captures comparatives

| Document | Android 12 | Android 14 | Android 15 | Ordinateur |
| --- | --- | --- | --- | --- |
| Formulaire | [voir](audit-l2-pdf/android-31-formulaire.jpg) | [voir](audit-l2-pdf/android-34-formulaire.jpg) | [voir](audit-l2-pdf/android-35-formulaire.jpg) | [voir](audit-l2-pdf/ordinateur-formulaire.jpg) |
| Formulaire à reconstruire | [voir](audit-l2-pdf/android-31-formulaire-reconstruire.jpg) | [voir](audit-l2-pdf/android-34-formulaire-reconstruire.jpg) | [voir](audit-l2-pdf/android-35-formulaire-reconstruire.jpg) | [voir](audit-l2-pdf/ordinateur-formulaire-reconstruire.jpg) |
| Annotations | [voir](audit-l2-pdf/android-31-annotations.jpg) | [voir](audit-l2-pdf/android-34-annotations.jpg) | [voir](audit-l2-pdf/android-35-annotations.jpg) | [voir](audit-l2-pdf/ordinateur-annotations.jpg) |
| Champ non enregistré | - | - | [voir](audit-l2-pdf/android-35-modification.jpg) | - |

Android 12, formulaire : seule la colonne aplatie est visible, partout.

![Android 12, formulaire](audit-l2-pdf/android-31-formulaire.jpg)

Le même fichier sur ordinateur, sans puis avec les appels manquants.

![Ordinateur, formulaire](audit-l2-pdf/ordinateur-formulaire.jpg)

Les mesures brutes des deux séries sont dans [`audit-l2-pdf/donnees-brutes`](audit-l2-pdf/donnees-brutes).

## 9. Reproduire

| Problème | Comment |
| --- | --- |
| Champs ou annotations absents | Labo sur Android 12, « Lancer l'audit du dessin ». Ou ouvrir « Audit, formulaire » et comparer A et C |
| Démonstration de la cause | `python3 scripts/audit_flags.py <dossier>` dans `prototypes/pdf-lab` (demande `pypdfium2` et Poppler) |
| Refaire les documents | `python3 scripts/make_audit_pdfs.py` |
| Mémoire | Labo, « Lancer l'audit de la mémoire » |

Vérifications : [compilation et 10 séries sur émulateur réussies](https://github.com/Masterservices/Lectio/actions/runs/52409665635),
anciens tests A/C et miniatures compris. Les deux séries donnent les mêmes 89 résultats de dessin par version
d'Android. Types, style et 108 tests de Lectio réussis. Lors de la première série, deux contrôles échouaient sur
Android 14 et 15 : mon script attendait l'arrêt d'un processus qu'Android avait gelé. Le contrôle accepte désormais
les deux cas et indique lequel.

## 10. Proposition de correction minimale, non appliquée

La cause est dans Android 12 : elle ne peut pas être réparée dans A ou C sans changer d'appel ou de moteur.

| | Proposition | Répare sur le Huawei | Risques de régression |
| --- | --- | --- | --- |
| **1** | Garder le moteur Android pour les **couvertures** et accepter le manque | Non | Aucun |
| **2** | Utiliser le moteur récent d'Android **quand il existe**, sinon l'actuel | Seulement si l'extension est à 13 ou plus | Rendu différent selon les téléphones ; dessins, tampons et cadres toujours absents |
| **3** | Dessiner les pages de **lecture** avec PDFium directement, avec les deux appels manquants | Oui, attendu | Environ 5 Mo de plus ; mémoire, vitesse et stabilité à mesurer de nouveau |
| **4** | Prévenir l'utilisateur que le document contient des éléments non affichés | Informe seulement | Il faut un moyen fiable de les détecter |

**Recommandation : 1 pour les couvertures, puis un essai isolé de 3 pour la lecture.** C'est la seule piste qui peut
montrer tous les types d'annotation sur Android 12. Elle ne réhabilite pas la bibliothèque B : elle garderait la
structure de C et changerait seulement la fonction qui dessine une page. Sa version Android n'est pas testée.

Pour une application de lecture, un surlignage qui disparaît sans avertissement est un vrai défaut. Je conseille donc
de trancher ce point **avant** d'intégrer un moteur.

Tests nécessaires avant d'accepter la proposition 3 : ces 89 cas, les quatre blocs de mémoire, les 60 pages scannées,
les PDF protégés ou abîmés et les fermetures immédiates.

## 11. Tests nécessaires sur le Huawei

1. Installer le nouveau labo par-dessus l'ancien. Vos résultats précédents sont conservés.
2. À la première ouverture, il prépare les documents. Toucher **Fermer pour lancer un audit**, attendre 15 secondes,
   rouvrir.
3. **Lancer l'audit du dessin** : environ 1 minute. Fermer, attendre 15 secondes, rouvrir.
4. **Lancer l'audit de la mémoire** : environ 6 minutes. L'application se ferme seule. Attendre 3 minutes, rouvrir.
5. **Partager l'audit**, et m'envoyer le texte. Si possible, m'envoyer aussi le texte complet des tests A/C.
6. Ouvrir un vrai formulaire rempli et un vrai PDF surligné dans votre lecteur habituel, et me dire si ces éléments
   vous sont nécessaires dans Lectio.

Empreinte SHA-256 du labo : `120564a69f00758f82d2663dc714a5ed3d2527fc9b5dc1c2adc2d843ab186415`.

## 12. Décisions attendues

1. Accepter, ou non, le moteur Android pour les couvertures malgré ce manque.
2. Dire si Lectio doit montrer les champs remplis et les annotations pendant la lecture.
3. Si oui, autoriser ou non un essai isolé de PDFium direct, dans le labo seulement.

**Arrêt ici.** Aucune correction ne sera faite sans autorisation explicite.
