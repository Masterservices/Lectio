# Analyse complémentaire : mémoire, retest isolé et miniatures

> **Suite.** Le retest a été autorisé pour A et C, puis exécuté sur émulateur :
> [rapport du retest isolé](L2_PDF_ISOLATED_RETEST_REPORT.md).

## 1. Statut

**Analyse terminée. Aucun code modifié, ni dans Lectio ni dans le prototype.** Le retest décrit ici n'a pas été
exécuté : il demande une autorisation.

Sources : résultats du Huawei transmis par le propriétaire, journaux des quatre séries d'émulateur et lecture
du code du prototype. Ce document complète le [rapport comparatif](L2_PDF_PROTOTYPE_REPORT.md).

## 2. Diagnostic mémoire

### Que mesure le chiffre affiché ?

**Uniquement l'application d'essai, pas le téléphone entier.** Le prototype lit le total « PSS » de son propre
processus avec `Debug.getMemoryInfo`. Ce total comprend la mémoire Java, native, graphique, le code chargé et
une part des bibliothèques partagées avec les autres applications
([documentation d'Android](https://developer.android.com/reference/android/os/Debug.MemoryInfo)).

Mais il couvre **toute** l'application d'essai : l'interface et tout ce que les tests précédents ont laissé. Ce
n'est donc pas la mémoire d'un seul moteur.

### Pourquoi les départs sont-ils différents ?

Sur le Huawei, les 78 tests s'enchaînent sans redémarrer l'application. Chaque test commence avec les restes
des précédents :

| Moment | Mémoire | Explication |
| --- | --- | --- |
| Premier test | 89 Mo | Application presque neuve |
| Après la fermeture imprévue pendant B, 1 000 pages | 78 Mo | L'application redémarre, la mémoire repart de bas |
| B, scans | 114 → 300 Mo | B garde environ 186 Mo après fermeture |
| C, scans, juste après | **316** → 301 Mo | C hérite des restes de B |
| Miniatures | 301 à 325 Mo | Presque stable |
| A, endurance | **316** → 429 Mo | Départ élevé à cause de B |
| B, endurance | **345** → 870 Mo | A a rendu 84 Mo entre-temps ; B en garde 525 |
| C, endurance | **878** → 857 Mo | C hérite des 870 Mo de B |

« Avant » est relevé après l'ouverture et la fermeture d'un petit document, puis une attente de 0,5 seconde.
Cette attente est courte : la mémoire de A, rendue plus tard, compte alors comme gardée.

### Ce que ces chiffres prouvent, ou non

| Affirmation | Verdict |
| --- | --- |
| B garde beaucoup de mémoire après fermeture | **Confirmé** sur Huawei et sur émulateur isolé |
| A a une fuite de 113 Mo (316 → 429) | **Non démontré** : 84 Mo sont rendus avant le test suivant |
| C ne fuit pas, car 878 → 857 | **Non démontré par ce chiffre** : C a pu réutiliser la mémoire laissée par B |
| Le pic de 959 Mo vient de C | **Faux** : 878 Mo étaient déjà occupés au départ |

**Correction de mon rapport précédent.** J'y comparais la « mémoire ajoutée » sur Huawei : 162 Mo pour A,
620 Mo pour B et 81 Mo pour C. Pour C, ce chiffre peut être trop bas, pour la même raison. Il ne doit pas servir
de preuve.

### Une mesure isolée existe déjà sur émulateur

L'application y était relancée avant l'endurance de chaque moteur. Fourchettes des quatre séries, sur Android
12 et 14, soit huit exécutions par moteur :

| | Avant | Pic | Après | Gardé |
| --- | --- | --- | --- | --- |
| **A** | 47 à 49 Mo | 168 à 183 Mo | 50 à 54 Mo | 3 à 5 Mo |
| **B**, 6 exécutions | 50 à 53 Mo | 536 à 816 Mo | 457 à 732 Mo | **406 à 680 Mo** |
| **B**, 2 exécutions | - | - | - | Application fermée |
| **C** | 47 à 50 Mo | 102 à 123 Mo | 54 à 57 Mo | 7 à 8 Mo |

La première série utilisait un scénario un peu plus dur, avec des fermetures immédiates. Les trois premières
séries sur Android 12 utilisaient un écran trop petit, ce qui réduit surtout les pics.

Conclusions prudentes :

- Le défaut de B n'est pas un effet de l'ordre des tests. Sa cause exacte dans la bibliothèque n'est pas connue.
- A et C ne montrent pas de fuite importante. Les 7 à 8 Mo de C, comme les 3 à 5 Mo de A, peuvent être un cache
  ou une petite fuite : seul un test plus long peut trancher.
- Le classement C, puis A, puis B tient sans les chiffres du Huawei. **Il reste à confirmer isolément sur ce
  téléphone.**

### Fermeture de B sur le document de 1 000 pages

Le fait est établi, pas la cause. L'application n'a pas enregistré la raison donnée par Android. Sur émulateur,
la même bibliothèque a planté avec une erreur identifiée, mais lors de fermetures immédiates.

## 3. Protocole de retest isolé

### Règles

- **Un moteur par lancement.** L'application se ferme complètement entre deux moteurs. Un lancement ne charge
  jamais deux moteurs.
- Mêmes PDF, même ordre, mêmes durées. Une page lente n'allonge pas le test : elle est comptée comme manquée.
- Téléphone chargé à plus de 50 %, autres applications fermées, écran allumé, pas de manipulation.
- Deux passages, dans l'ordre A, B, C puis C, B, A, pour repérer un effet de chaleur.

### Déroulement pour chaque moteur

| Phase | Action | Durée |
| --- | --- | --- |
| 0. Froid | Application neuve, aucun moteur utilisé | 10 s |
| 1. Échauffement | Ouvrir puis fermer « Cinq langues » | 5 s |
| 2. Cycles | 4 blocs de 12 ouvertures : court, 1 000 pages, scans, cinq langues. 3 s ouvert, 1 s fermé | 4 × 48 s |
| 3. Repos | Après chaque bloc, attente puis mesure | 4 × 10 s |
| 4. Lecture | 60 pages scannées, une toutes les 0,5 s | 30 s |
| 5. Après | Document fermé, mesures à 10, 30 et 60 s | 60 s |

Environ 6 minutes par moteur, soit 35 minutes pour les deux passages des trois moteurs. Les fermetures
immédiates restent un test séparé, car elles peuvent fermer l'application et couper la mesure.

### Valeurs relevées

| Valeur | Utilité | Mesurable ? |
| --- | --- | --- |
| Total de l'application | Comparaison générale | Oui |
| Java | Objets de l'application non libérés | Oui |
| Native | Moteur PDF et images des pages | Oui |
| Mémoire native réellement utilisée | Distinguer une fuite d'une réserve gardée par Android | Oui |
| Graphique | Affichage à l'écran | Selon le téléphone : certains renvoient 0 |
| Fichiers ouverts | Un PDF non refermé se voit directement | Oui |
| Raison de fermeture donnée par Android | Plantage, manque de mémoire ou fermeture manuelle | Oui, depuis Android 11 |

Relevé avant, toutes les 0,5 s pendant, et après. Les images de pages sont comptées dans la mémoire native
depuis Android 8.

### Reconnaître une fuite

Seuils proposés, à appliquer aux mesures de repos après chacun des quatre blocs :

| Constat | Conclusion |
| --- | --- |
| La mémoire se stabilise après le premier ou le deuxième bloc | Cache normal, pas de fuite |
| Elle monte à chaque bloc, de plus de 5 Mo | Fuite probable |
| Le total monte, mais pas la mémoire native réellement utilisée | Réserve gardée par Android |
| Le nombre de fichiers ouverts monte | Document mal refermé, fuite certaine |

Une fuite n'est annoncée que si les deux passages donnent le même résultat.

## 4. Miniatures

### Résultats du Huawei

| | Moteur Android direct | PDFium direct | `react-native-pdf-thumbnail` |
| --- | --- | --- | --- |
| Couverture, document court | 24 ms | 22 ms | 48 ms |
| Couverture, 1 000 pages | 24 ms | 27 ms | 48 ms |
| Couverture, scans | 91 ms | 92 ms | 112 ms |
| 20 pages, scans, par page | 69 ms | 68 ms | 93 ms |
| Mauvaise page | 0 | 0 | 0 |
| Documents difficiles, 9 cas | Attendu | Attendu | Attendu |
| Dépendance ajoutée | **Aucune** | `pdfiumandroid` | Un paquet npm |
| Poids ajouté sur le téléphone | Négligeable | **5,2 Mo** | Négligeable |

PDFium convient donc aussi, comme vous le pensiez. **Mais Android est aussi rapide, sans rien ajouter.**

### Limites de cette comparaison

- **Avantage à Android :** son document restait ouvert entre deux miniatures ; PDFium et le paquet le rouvraient
  à chaque fois. PDFium pourrait être un peu plus rapide à conditions égales.
- **Mémoire non comparable :** ces tests commençaient à plus de 300 Mo, laissés par B.
- **Documents complexes peu couverts :** seule la première page des formats mélangés et de la page géante a été
  contrôlée. L'arabe, les formulaires, les annotations, la transparence et les formats d'image rares n'ont pas
  été contrôlés en miniature.
- **Fidélité non vérifiée :** le test contrôle la bonne page et une image non blanche, pas sa ressemblance avec
  l'original.

### Vérification proposée

Un lancement par méthode, avec réouverture du document à chaque miniature pour toutes. Ajouter l'arabe, un
formulaire, des annotations, de la transparence et un plan détaillé. Comparer chaque image à une image de
référence, puis montrer les trois miniatures côte à côte pour votre avis.

## 5. Recommandation

1. **Affichage :** garder C comme meilleur candidat et A en secours. B peut être écarté.
2. **Miniatures :** utiliser le moteur Android, donc le même que C, sans dépendance. Garder PDFium en réserve si
   la vérification de fidélité montre un défaut du moteur Android.
3. **Avant le choix définitif :** faire le retest isolé sur le Huawei. Il demande de modifier le prototype
   seulement, puis un nouvel APK.

B peut rester dans le retest pour confirmer le diagnostic, mais il ne changera sans doute pas la décision.
Le retirer ferait gagner environ 12 minutes d'essai.

Le zoom de C, sa netteté et sa version iPhone restent des risques que ce retest ne couvre pas.

## 6. Décisions attendues

1. Autoriser, ou non, la modification du prototype pour ce retest et un nouvel APK.
2. Garder B dans le retest, ou le retirer.
3. Accepter, sous réserve de vérification, le moteur Android pour les miniatures.
