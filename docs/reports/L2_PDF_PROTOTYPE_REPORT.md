# Rapport comparatif : moteurs PDF sur Android

> **Complément du 2026-12-28.** L'[analyse de la mémoire](L2_PDF_MEMORY_ANALYSIS.md) corrige la lecture des
> chiffres du Huawei : sans redémarrage entre les moteurs, la « mémoire ajoutée » par C peut être sous-estimée.

> **Suite.** B est retiré définitivement. Voir le [retest isolé de A et C](L2_PDF_ISOLATED_RETEST_REPORT.md).

## 1. Statut

**Mesures terminées sur émulateur et sur le Huawei du propriétaire. Choix du moteur en attente.**

Aucune bibliothèque n'est ajoutée à Lectio et L2a n'est pas commencé.

## 2. Objectif

Comparer des solutions PDF avant tout choix définitif : compatibilité, vitesse, stabilité, mémoire,
miniatures et documents endommagés.

## 3. Travail réalisé

Une application séparée, « Labo PDF Lectio », affiche les mêmes documents avec trois moteurs :

| | Solution | Moteur |
| --- | --- | --- |
| **A** | `react-native-pdf-renderer` 3.2.0 | Celui d'Android |
| **B** | `react-native-pdf` 7.0.5 | PDFium, ajouté à l'application |
| **C** | Petit module écrit pour l'essai, 161 lignes Kotlin | Celui d'Android |

Les pages de test portent une bande dont la couleur code leur numéro. L'application lit l'écran réel pour
savoir quand une page est visible : les trois moteurs sont mesurés de la même façon.

`react-native-pdf-jsi` 6.2.2 a été écarté après lecture : il télécharge un binaire compilé par son auteur
pendant la compilation et ajoute édition, téléchargements et OCR, dont Lectio n'a pas besoin.

## 4. Résultats

Mesures de la dernière série, sur écran 1080 × 2340. Chaque case donne **Android 12 / Android 14**. Un
émulateur ne donne pas la vitesse d'un téléphone : ces valeurs servent à comparer les solutions entre elles.

### Vitesse et fluidité

| Mesure | A | B | C |
| --- | --- | --- | --- |
| Ouvrir 1 000 pages | 89 / 170 ms | **440 / 789 ms** | 75 / 78 ms |
| Ouvrir 100 pages scannées (70 Mo) | 166 / 171 ms | 155 / 173 ms | 122 / 120 ms |
| Sauter à une page scannée | 160 / 161 ms | 243 / 193 ms | 171 / 196 ms |
| Plus long blocage en défilant les scans | 133 / 149 ms | 183 / 149 ms | **66 / 66 ms** |
| Total des blocages de plus de 100 ms, scans | **631 / 1 195 ms** | 349 / 149 ms | 0 / 0 ms |

A dessine les pages sur le fil de l'interface, ce qui explique ses blocages. B et C dessinent à côté. Sur
Android 12, A et C ont presque autant de petites images en retard ; C évite surtout les longs blocages.

### Mémoire et stabilité

| Mesure | A | B | C |
| --- | --- | --- | --- |
| Pic, 100 pages scannées | 182 / 179 Mo | **365 / 361 Mo** | 125 / 112 Mo |
| Après fermeture du document | 52 / 51 Mo | **265 / 262 Mo** | 57 / 54 Mo |
| Après 17 documents et 60 pages à la suite | 51 / 52 Mo | **639 / 515 Mo** | 57 / 54 Mo |
| Fermeture immédiate d'un document | Aucun plantage | **Plantage intermittent** | Aucun plantage |

L'application comptait environ 50 Mo avant chaque test.

**Plantage de B.** Il s'est produit dans 3 des 8 séries d'émulateur, sur Android 12 et 14, y compris pendant
la mise au point du test. Quand on ferme un document pendant son dessin, la bibliothèque continue à
l'utiliser et ferme toute l'application (`Get page pdf document null`). Les quatre dernières séries n'ont
pas planté : le défaut dépend du moment exact et n'est pas corrigé.

### Miniatures

| Couverture de 480 pixels | `react-native-pdf-thumbnail` | Moteur Android direct | PDFium direct |
| --- | --- | --- | --- |
| Document de 1 000 pages | 33 / 46 ms | **9 / 23 ms** | 50 / 19 ms |
| Page scannée | 87 / 127 ms | 71 / 69 ms | **68 / 47 ms** |

**Réponse à votre question : oui, le moteur principal peut générer les miniatures.** Avec C, c'est la même
fonction que pour afficher une page. `react-native-pdf-thumbnail` est donc inutile. Les composants A et B
n'offrent pas de fonction de miniature : il faudrait de toute façon un petit module à côté.

### Documents difficiles

Les trois moteurs, et les trois méthodes de miniatures, se comportent de la même façon :

| Document | Résultat |
| --- | --- |
| Absent, vide, faux PDF, fichier coupé | Refusé avec une erreur |
| Protégé par mot de passe | Refusé avec une erreur distincte |
| Verrou du propriétaire seulement | S'ouvre |
| Formats mélangés, page géante | S'ouvrent |
| Contenu des pages abîmé | **S'ouvre avec des pages blanches, sans erreur** |

Aucun moteur ne signale ce dernier cas. L2a devra prévenir l'utilisateur quand une page semble vide, sans
affirmer qu'elle est endommagée.

### Compatibilité et dépendances

| Point | A | B | C |
| --- | --- | --- | --- |
| Compile avec Expo 58 et React Native 0.88 | Oui | Oui | Oui |
| Poids ajouté par téléphone | Négligeable | **5,2 Mo** | Négligeable |
| Autres bibliothèques exigées | Aucune | `react-native-blob-util` et cinq autres | Aucune |
| Permissions ajoutées | Aucune | **Internet, réseau, stockage, réveil, téléchargement** | Aucune |
| Source | npm | npm ; une partie absente de Maven Central, prise sur JitPack | Notre code |
| Zoom à deux doigts | Oui | Oui | **Pas encore écrit** |
| iPhone | Annoncé, non testé | Annoncé, non testé | **À écrire** |

## 5. Résultats sur le Huawei du propriétaire

Transmis par le propriétaire le 2026-12-28 : HUAWEI MAO-LX9N, Android 12, système 14.2.0.168, 7 646 Mo de
mémoire. 77 étapes sur 78 ont un résultat : 76 réussies et 1 fermeture de l'application.

| Mesure | A | B | C |
| --- | --- | --- | --- |
| Ouvrir 1 000 pages | 221 ms | **Application fermée** | 121 ms |
| Ouvrir 100 pages scannées | 417 ms | 535 ms | **217 ms** |
| Sauter à une page scannée, médiane | 465 ms | **200 ms** | 274 ms |
| Plus long blocage en défilant les scans | **216 ms** | 16 ms | 33 ms |
| Images en retard en défilant les scans | 18 sur 226 | 0 sur 321 | 0 sur 336 |
| Plus long blocage, endurance | **400 ms** | 116 ms | 33 ms |
| Mémoire ajoutée au maximum, scans | 152 Mo | **291 Mo** | 64 Mo |
| Mémoire ajoutée au maximum, endurance | 162 Mo | **620 Mo** | 81 Mo |
| Fermeture immédiate, 32 fois | Réussi | **Pas de résultat** | Réussi |

- **Mémoire.** Tous les tests partagent la même application. La mémoire gardée par B gonfle donc les valeurs
  brutes de C : seule la quantité ajoutée pendant chaque test est comparée ici. A garde de la mémoire juste
  après la fermeture, puis en rend la plus grande partie avant le test suivant. B ne la rend pas : 870 Mo à la
  fin de son endurance, 878 Mo au début du test suivant.
- **B, 1 000 pages.** L'application s'est fermée. Le rapport du téléphone ne donne pas la cause ; le défaut vu
  sur émulateur est probable, pas prouvé.
- **B, fermeture immédiate.** Cette dernière étape n'a aucun résultat. C'est ce qui arrive si l'application se
  ferme et que les tests ne sont pas repris, mais ce n'est pas prouvé non plus.
- **Miniatures.** Aucune erreur. Le moteur Android direct fait la couverture en 24 ms, ou 91 ms pour un scan,
  contre 48 et 112 ms avec `react-native-pdf-thumbnail`.
- **Documents difficiles.** Même comportement que sur émulateur, dont les pages blanches sans erreur.
- **PDF personnel de 340 pages, 0,8 Mo.** Copie en 109 ms, empreinte en 4 ms, miniature en 45 ms avec le
  moteur Android. Le sélecteur de fichiers fonctionne donc sur ce Huawei.

Non transmis : l'avis du propriétaire sur la netteté, le défilement et le zoom.

## 6. Recommandation

**Retenir C**, sous réserve du retest isolé de la mémoire sur Huawei, et n'ajouter aucune bibliothèque PDF.

- C a les plus petits pics de mémoire, aucun blocage long et aucun plantage dans ces tests.
- Il fournit l'affichage et les miniatures avec un seul moteur.
- **Son coût est réel :** Lectio devra maintenir ce code, ajouter le zoom et les pages de tailles
  différentes, et écrire une version iPhone. Le zoom peut révéler des difficultés non mesurées ici.
- **A est la solution de repli** : stable, zoom déjà prêt, mais avec des blocages de 0,2 à 0,4 seconde sur les
  scans.
- **B n'est pas recommandé** : il défile bien et saute vite aux pages, mais il ne rend pas la mémoire, peut
  planter et ajoute des permissions inutiles.

Pour les fichiers, `expo-file-system` a suffi : le sélecteur d'Android s'ouvre sans permission, puis la
copie privée et l'empreinte fonctionnent, sur émulateur et sur le Huawei. Aucun gros PDF personnel n'a été essayé.

## 7. Tests

| Contrôle | Résultat |
| --- | --- |
| Mesures, Android 12 et 14 | 156 étapes sur 156 à la dernière série |
| Parcours manuel automatisé : boutons, sélecteur, partage, reprise | 15 sur 15 sur Android 12 et sur Android 14, au second essai pour Android 14 : une fenêtre système de l'émulateur couvrait l'application au premier |
| Lectio : types, règles de code, tests | Réussis, 108 sur 108 |
| Huawei, par le propriétaire | 76 étapes réussies sur 78 ; 1 fermeture et 1 sans résultat, toutes deux avec B |
| iPhone | Non compilé, non testé |

**Erreur de mesure corrigée.** Les trois premières séries sur Android 12 utilisaient un écran de 640 × 1280 au
lieu de 1080 × 2388. Leurs vitesses ne sont pas utilisées ici.

Des captures ont été enregistrées avec les résultats, mais je n'ai pas pu les regarder : mon environnement
n'a pas accès au stockage des fichiers GitHub. La netteté est donc à juger sur votre téléphone.

## 8. Limites

- Un seul téléphone réel, avec beaucoup de mémoire (8 Go) ; aucun modèle d'entrée de gamme.
- PDF fabriqués pour l'essai : pas de vrais livres, formulaires ou tableaux complexes.
- La batterie et la chaleur ne sont pas mesurées.
- `npm audit` signale 3 alertes modérées dans les outils d'Expo, déjà suivies depuis L0.

## 9. Mode d'emploi de l'essai sur Huawei

Fichier : [`lectio-pdf-lab-apk`](https://github.com/Masterservices/Lectio/actions/runs/52354355347), bas de
page, section « Artifacts ». SHA-256 de l'APK :
`492501c87a8dab7b2d78fb9238264905dc4461345f8c3e64c60cb1e295a14961`

L'application s'installe à côté de Lectio, sans le remplacer. Elle n'a pas accès à Internet.

1. Touchez « Lancer tous les tests » et ne touchez plus l'écran pendant environ 10 minutes.
2. Si l'application se ferme, rouvrez-la et touchez « Reprendre ». C'est un résultat utile.
3. Ouvrez « Cinq langues », puis « 100 pages scannées ». Comparez A, B et C : défilement, netteté, zoom.
4. Touchez « Choisir un de mes PDF » et essayez un petit puis un gros document.
5. Touchez « Partager les résultats » et envoyez-moi le texte. Il contient le modèle du téléphone et les
   mesures, mais ni nom de fichier ni contenu.

## 10. Décisions attendues

1. Le moteur PDF (Q-011).
2. La sauvegarde Android (Q-012) : voir [les conséquences](../specs/L2_BACKUP_OPTIONS.md).
3. L'autorisation de commencer L2a.

## 11. Fichiers et Git

- **Prototype :** `prototypes/pdf-lab/` et `.github/workflows/pdf-lab.yml`.
- **Hors prototype :** `tsconfig.json` et `eslint.config.js` ignorent ce dossier. Aucun fichier de
  l'application Lectio n'a changé.
- **Commits :** `23474f1`, `171026b`, `e86630d`, `efbb96d`, puis ce rapport.
- **Branche :** `claude/lectio-master-spec-9y4940`. Aucune pull request.
