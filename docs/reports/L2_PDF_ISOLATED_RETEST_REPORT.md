# Rapport : retest isolé des moteurs A et C, et miniatures

> **Suite.** Les tests du Huawei confirment l'avantage de C au pic, environ 23,4 % de moins que A, et les deux
> échecs de miniatures. Leur cause est établie dans l'[audit](L2_AUDIT_THUMBNAILS_MEMORY_REPORT.md).

## 1. Statut

**Terminé sur émulateur (Android 12, 14 et 15). Mesures sur le Huawei en attente.**

Aucun moteur n'est intégré à Lectio et L2a n'est pas commencé. Les chiffres ci-dessous viennent d'émulateurs :
ils comparent A et C entre eux, mais ne remplacent pas le téléphone.

## 2. Objectif

Savoir si A ou C garde de la mémoire quand chacun travaille seul dans une application neuve, et si le moteur
d'Android dessine correctement les miniatures de documents complexes.

- **A** : `react-native-pdf-renderer` 3.2.0
- **C** : petit module écrit pour l'essai
- **B** : retiré définitivement, son code et ses dépendances ne sont plus dans le labo

## 3. Travail réalisé

Labo PDF 0.2.0, avec une étape par lancement :

1. A, puis C, puis C, puis A, puis les miniatures.
2. Une application qui a déjà servi refuse de lancer une mesure et demande à être fermée.
3. Les deux moteurs suivent exactement le même programme, à heures fixes : une page lente est comptée en retard,
   elle n'allonge pas le test.

| Phase | Contenu |
| --- | --- |
| Avant | 10 s de repos, mesure, puis échauffement avec un petit document |
| 4 blocs identiques | 12 ouvertures chacun : court, 1 000 pages, scans, cinq langues. 3 pages vues par ouverture, 3 s ouvert, 1 s fermé. Puis 10 s de repos et mesure |
| Lecture | 60 pages scannées, une toutes les 0,8 s |
| Après | Mesures 10, 30 et 60 s après la fermeture du document |

Deux écarts avec le protocole écrit : trois pages sont consultées à chaque ouverture, pour comparer les mêmes
pages, et la lecture passe de 0,5 à 0,8 s par page, pour laisser le temps de contrôler l'écran.

## 4. Résultats A et C

Dernière série, avec le code exact de l'APK livré. Deux exécutions par moteur et par version d'Android, l'une
dans l'ordre A puis C, l'autre dans l'ordre C puis A. Valeurs en Mo, pour le processus du labo seulement.

| Mémoire totale | A, Android 12 | C, Android 12 | A, Android 14 | C, Android 14 |
| --- | --- | --- | --- | --- |
| À froid | 45 et 46 | 45 et 45 | 43 et 43 | 43 et 44 |
| Après échauffement | 48 et 49 | 49 et 50 | 46 et 47 | 47 et 48 |
| **Pic, 4 blocs** | 146 et 147 | **118 et 119** | 143 et 143 | **113 et 116** |
| **Pic, lecture de scans** | 158 et 172 | **122 et 123** | 156 et 170 | **115 et 115** |
| Repos, bloc 1 | 51 et 52 | 55 et 56 | 49 et 50 | 53 et 54 |
| Repos, bloc 2 | 53 et 53 | 56 et 57 | 50 et 50 | 54 et 55 |
| Repos, bloc 3 | 53 et 54 | 57 et 57 | 51 et 51 | 55 et 55 |
| Repos, bloc 4 | 54 et 55 | 58 et 58 | 52 et 54 | 56 et 57 |
| 10 s après | 56 et 57 | 59 et 60 | 53 et 55 | 57 et 58 |
| 60 s après | 56 et 57 | 59 et 60 | 54 et 55 | 57 et 58 |
| Pages en retard | 0 sur 204 | 0 sur 204 | 0 sur 204 | 0 sur 204 |

### Répartition, 60 s après la fermeture

| | A, Android 12 | C, Android 12 | A, Android 14 | C, Android 14 |
| --- | --- | --- | --- | --- |
| Java | 3 | 3 | 1 | 1 |
| Native, totale | 18 et 19 | 20 | 18 | 19 et 20 |
| Native, réellement utilisée | 18 | 13 | 19 et 20 | 20 et 21 |
| Graphique | 0 | 0 | 0 | 0 |
| Code | 20 | 20 | 20 | 20 |
| Autre et système | 12 et 13 | 14 et 15 | 11 et 14 | 13 et 15 |
| PDF restés ouverts | 0 | 0 | 0 | 0 |

L'émulateur renvoie 0 pour la mémoire graphique : cette valeur n'y est pas mesurable. Elle le sera peut-être
sur le Huawei. Les deux mesures natives viennent de compteurs différents, d'où de petits écarts.

### La mémoire se stabilise-t-elle ?

**Pas de fuite importante, ni pour A ni pour C.**

- Le total au repos monte encore d'environ 1 Mo par bloc : 2 à 5 Mo entre le premier et le quatrième, pour les
  deux moteurs. C'est sous le seuil de 5 Mo **par bloc** fixé avant le test.
- La mémoire native réellement utilisée ne suit pas : elle bouge de 1 Mo au plus, et **baisse** de 3 Mo pour C sur
  Android 12. La mémoire Java reste fixe.
- Aucun PDF ne reste ouvert, et le nombre de fichiers ouverts ne monte pas.
- Entre 10 et 60 s après la fermeture, le total ne bouge que de 1 Mo au plus.

Cette hausse lente n'est pas entièrement expliquée et n'a pas atteint de palier net en 48 ouvertures. Elle est
trop petite pour départager A et C.

Les deux séries précédentes, au même programme, donnent le même classement. Une exécution de A y manque : une
boîte de dialogue de l'émulateur Android 14 couvrait le labo. Sur l'ensemble, 11 exécutions de A et 12 de C se
sont terminées, sans aucun plantage d'un moteur.

### Le processus reste-t-il actif après fermeture ?

**Oui.** Android garde le processus en réserve après la fermeture de l'application. Lors de la dernière série, il
était encore là 8 secondes plus tard à chaque mesure, avec 52 à 60 Mo. **Fermer une application ne suffit donc pas à
remettre sa mémoire à zéro.**

Le labo arrête alors lui-même son processus. La mesure suivante part toujours d'un processus neuf, vérifié de
l'extérieur avec son numéro. Le rapport partagé indique ce qui s'est passé à chaque fermeture.

### Comparaison

| | A | C |
| --- | --- | --- |
| Pic de mémoire | 143 à 172 Mo | **113 à 123 Mo** |
| Mémoire au repos après 60 s | **54 à 57 Mo** | 57 à 60 Mo |
| Fuite importante | Non | Non |
| Pages en retard | 0 | 0 |
| Plantage | 0 | 0 |
| Zoom | Inclus | **À écrire** |
| Pages de tailles différentes | Oui | **À écrire** |
| iPhone | Annoncé par le paquet, non testé | À écrire |

**C consomme 25 à 50 Mo de moins au plus fort. A en garde environ 3 de moins au repos.** Pour un téléphone, le pic
compte davantage : c'est lui qui peut provoquer une fermeture.

## 5. Résultats des miniatures

Chaque miniature est comparée à une image de référence dessinée par un autre logiciel (Poppler) : ressemblance
générale, puis présence de chaque élément à sa place.

| Contenu | Android 12 et 14 | Android 15 |
| --- | --- | --- |
| Arabe, voyelles, chiffres, colonnes, tableau | Conforme | Conforme |
| Transparence, dégradé, mélange de couleurs | Conforme | Conforme |
| Scan couleur JPEG, noir et blanc, JPEG 2000, page tournée | Conforme | Conforme |
| **Formulaire rempli** | **Champs, cases et choix absents** | Conforme |
| **Annotations** | **Les 7 absentes** | **Les 7 absentes** par défaut |

Une miniature prend 12 à 153 ms sur Android 12 et 14, document ouvert puis refermé à chaque fois. Après quatre
tours identiques, la mémoire est stable : 48 à 51 Mo.

### Ce que cela signifie

- **Rien n'est perdu dans le fichier** : seul le dessin est incomplet. Le texte imprimé reste visible.
- Le mode « impression » d'Android donne le même manque.
- **Le défaut concerne aussi la lecture, pas seulement les miniatures.** A et C appellent la même fonction
  d'Android que les miniatures. Un PDF surligné dans une autre application s'afficherait donc sans son surlignage
  sur Android 12. C'est déduit du code : les écrans de lecture n'ont pas été mesurés sur ces documents.

### Une solution possible, à vérifier sur votre téléphone

Android possède un moteur plus récent, qui dessine les champs et une partie des annotations. Il est inclus dans
Android 15 et peut exister sur Android 12 par une mise à jour système, à partir de l'« extension 13 »
([documentation](https://developer.android.com/reference/android/graphics/pdf/PdfRendererPreV)).

- Sur Android 15, il a dessiné le formulaire complet et 4 annotations sur 7 : deux surlignages, le texte ajouté
  et la note. Le dessin à la main, le tampon et le cadre manquaient.
- Sur les émulateurs Android 12 et 14, il est absent (extensions 1 et 7). **Sa version pour Android 12 n'a donc
  jamais été exécutée.**
- Le labo indique si votre Huawei le possède et l'essaie sur les miniatures.

## 6. Fichiers

Seulement `prototypes/pdf-lab/`, son workflow `.github/workflows/pdf-lab.yml` et la documentation. Rien n'a changé
dans `app/`, `src/`, `assets/`, `tests/` ni dans les dépendances de Lectio. SinusEngine et la visibilité des dépôts
n'ont pas été touchés.

## 7. Vérifications

| Vérification | Résultat |
| --- | --- |
| [Compilation et 7 séries sur émulateur](https://github.com/Masterservices/Lectio/actions/runs/52378176727) | Réussies |
| Interruption d'une étape, reprise, partage, retour trop rapide après fermeture | Réussis sur Android 12, 14 et 15 |
| Types, style et tests de Lectio | Réussis, 108 tests sur 108 |
| CI de Lectio | Réussie |
| Huawei | **Non exécuté** |
| Relecture des captures d'écran | **Non faite** : je n'ai pas accès à leur téléchargement |

Le nouveau labo a pour empreinte SHA-256
`e5e425109a62272aa99835d0f6caec0b9c025e0350c5604aa4f2566f986fce69`. Il n'a pas accès à Internet.

## 8. Essai sur le Huawei

Environ 27 minutes, dont 24 sans toucher le téléphone.

1. Installer l'APK par-dessus l'ancien labo. Charger le téléphone à plus de 50 % et fermer les autres applications.
2. Ouvrir le labo. La première fois, il prépare les documents puis demande de le fermer.
3. Toucher **Fermer l'application**, attendre 15 secondes, rouvrir.
4. Toucher **Lancer**, puis laisser le téléphone posé environ 6 minutes.
5. Recommencer les points 3 et 4 jusqu'à la fin des cinq étapes. La dernière, les miniatures, dure environ 1 minute.
6. Fermer et rouvrir une dernière fois, puis toucher **Partager les résultats** et m'envoyer le texte.
7. Regarder les miniatures à côté de leur référence, puis ouvrir « Annotations », « Formulaire » et « Arabe » avec A
   et C. Donner votre avis sur la netteté, le défilement et le zoom.

Si l'application se ferme seule, la rouvrir : l'étape est proposée de nouveau et l'incident est noté.

## 9. Limites et risques

- Un émulateur ne reproduit pas la gestion de la mémoire ni de la batterie de Huawei.
- Le test dure 6 minutes : il ne détecte pas une fuite très lente sur plusieurs heures.
- Les documents complexes sont fabriqués pour l'essai. Un vrai formulaire administratif ou un scan ancien peut
  réagir autrement.
- C reste un essai : zoom, pages de tailles différentes et iPhone ne sont pas écrits.

## 10. Recommandation et décisions attendues

1. **Affichage :** C reste le meilleur candidat pour la mémoire, A est la solution de secours. L'écart est réel mais
   modéré : si le zoom inclus dans A vous paraît important, A reste un choix raisonnable. À confirmer sur le Huawei.
2. **Miniatures :** le moteur Android convient pour les couvertures. Les annotations et les champs absents y sont
   peu gênants.
3. **Lecture des PDF annotés ou remplis :** c'est désormais la vraie question. Selon le résultat du Huawei :

| Option | Avantage | Inconvénient |
| --- | --- | --- |
| Utiliser le moteur récent d'Android quand il existe | Aucune dépendance | Pas sur tous les téléphones ; certaines annotations manquent |
| Accepter la limite et l'indiquer dans Lectio | Simple | PDF affiché incomplet |
| Utiliser PDFium directement, sans la bibliothèque B | PDFium a dessiné tous les éléments testés, sur ordinateur | Environ 5 Mo de plus ; à tester sur Android |

**Arrêt ici.** L'intégration d'un moteur et L2a attendent vos tests physiques et votre autorisation.
