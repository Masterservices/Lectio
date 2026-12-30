# PDFium dans un processus séparé (labo 0.3.2)

> **Ajout du 30 décembre 2026.** Le test sur le Huawei a réussi, sans anomalie. Une
> [analyse complémentaire](L2_PDFIUM_P_VS_S_ANALYSIS_REPORT.md) a ensuite trouvé **deux défauts de S** que les tests
> ci-dessous ne voyaient pas : lisez-la avant toute décision. Le reste de ce rapport est inchangé.

## 1. Conclusion

**L'essai est réussi sur ordinateur et sur émulateurs.** Les trois points demandés fonctionnent. Il manque votre Huawei.

| Point essayé | Résultat |
| --- | --- |
| **Processus séparé, avec délai maximal** | Un PDF piège est arrêté après 10 secondes. L'application reste vivante et le document suivant s'ouvre |
| **Polices plus complètes** | Le russe, le polonais et l'arabe réapparaissent. Une limite demeure pour l'arabe (section 4) |
| **Effacement immédiat des images** | 0 image restante à chaque relevé, sur plus de 4 700 images par passage |

**Recommandation : toujours une intégration conditionnelle, mais avec moins d'inconnues.** Le processus séparé, condition la
plus importante de l'[audit final](L2_PDFIUM_FINAL_AUDIT_REPORT.md), est maintenant démontré dans le labo.

**Rien n'a été intégré.** Aucun fichier de A, de C ou de la production n'a changé, et aucune branche n'a été fusionnée.

Dans ce rapport, **S** désigne PDFium isolé et **P** PDFium direct, celui des versions 0.3.0 et 0.3.1. C'est le même PDFium
(162.0.8230) dans les deux cas.

## 2. Le blocage

Le labo contient un PDF piège de 679 octets, fabriqué exprès. Il occupe un moteur pendant des minutes.

| Situation | Émulateurs Android 11 à 15 |
| --- | --- |
| Piège avec **S**, sans affichage, délai réglé à 5 s | Arrêté après 5,0 s ; document suivant dessiné en 0,04 à 0,09 s |
| Piège avec **S**, à l'écran, délai de 10 s | Arrêté après 10,1 s ; page suivante affichée en 0,25 à 0,37 s |
| Plus longue pause de l'écran pendant cette attente | 41 à 87 ms |
| Piège avec le **moteur Android actuel (C)** | **Toujours bloqué après 20 s**, sans moyen de l'arrêter |
| 10 plantages provoqués du processus isolé | 10 fois détectés ; page redessinée en 0,14 s au plus |

Le blocage n'est donc pas propre à PDFium : le moteur Android a le même défaut, et lui ne peut pas être arrêté.

Aucun message d'Android n'est apparu à l'écran, et l'application elle-même ne s'est jamais arrêtée.

### Ce que l'isolement interdit

Essayé depuis l'intérieur du processus isolé, sur chaque Android : **tout a été refusé**.

- Lire un document de l'application, lister ses fichiers, écrire dans son dossier ou son cache.
- Créer une connexion réseau.

Il ne reçoit que le PDF ouvert par l'application. Une faille de PDFium resterait donc enfermée, sauf seconde
faille dans Android lui-même.

## 3. Fidélité, temps et mémoire

### Même dessin que PDFium direct

- **29 documents sur 29** donnent la même réponse, y compris les fichiers refusés.
- **14 pages sur 25 sont identiques au pixel près.**
- Les 11 autres utilisent toutes des polices absentes du PDF, comme Helvetica. L'écart, de 0,4 à 8,4 % des pixels, vient
  du changement volontaire de police.

### Le prix en temps

Du fichier fermé à la page 1 dessinée, médiane de 7 mesures, en ms. **Émulateurs seulement.**

| Document | Android 12 : P / S | Android 14 : P / S | Android 15 : P / S |
| --- | --- | --- | --- |
| Court | 12,7 / 21,5 | 12,3 / 29,5 | 8,6 / 12,9 |
| Long, 1 000 pages | 13,8 / 23,5 | 13,8 / 31,9 | 10,0 / 13,1 |
| Scan | 48,8 / 54,7 | 54,9 / 65,0 | 45,9 / 51,3 |
| Cinq langues | 10,3 / 17,5 | 12,5 / 18,8 | 8,6 / 13,3 |
| Formulaire | 8,1 / 13,7 | 10,1 / 13,0 | 6,9 / 9,5 |
| Plan très détaillé | 234 / 239 | 303 / 302 | 216 / 226 |

La séparation ajoute **jusqu’à 18 ms** à l’ouverture, presque rien sur une page lourde.

Le processus doit aussi démarrer, une seule fois : **0,07 à 0,4 s la première fois**, puis en général moins de 0,1 s. Il peut
démarrer à l'avance, à l'ouverture de l'application.

### Le prix en mémoire

Les deux processus sont additionnés. Relevé le plus haut entre les étapes du cycle de vie, en Mo, dans la même série.
**Émulateurs seulement.** Ce n'est pas un pic pendant la lecture.

| | Android 12 | Android 14 | Android 15 |
| --- | --- | --- | --- |
| A | 65 | 59 | 59 |
| C | 69 | 63 | 69 |
| P, PDFium direct | 75 | 63 | 60 |
| **S, PDFium isolé** | **76** | **70** | **64** |

- S coûte donc **1 à 7 Mo de plus** que PDFium direct.
- Après 4 passages et 2 640 miniatures : 0 document, 0 champ, 0 page et 0 image ouverts. **Aucune fuite trouvée.**
- Le même processus isolé a servi du début à la fin, sans redémarrage caché.

## 4. Les polices

Dix polices libres accompagnent PDFium (1,9 Mo) : Liberation pour le latin, le grec et le cyrillique, Noto Naskh pour l'arabe.
Elles ne servent que si le PDF **ne contient pas** la sienne.

![Sans police dans le PDF : C, PDFium direct, PDFium isolé](essai-pdfium-isole/captures/final-polices-android12.jpg)

| Langue, police absente du PDF | C et P | S |
| --- | --- | --- |
| Français, anglais, allemand | Affichés | Affichés |
| Russe | **Perdu** | Affiché |
| Polonais | Lettres manquantes | Complet |
| Arabe préparé en lettres liées | **Perdu** | Affiché, lié |
| Arabe préparé en lettres simples, comme Word | **Perdu** | **Lisible, mais lettres non liées** |

### La limite de l'arabe

![Arabe sans police, lettres simples](essai-pdfium-isole/captures/arabe-sans-police-android12.jpg)

Les lettres sont justes et dans le bon ordre, mais séparées et parfois serrées. C'est mieux qu'une page vide, sans être une
lecture confortable. PDFium ne sait pas relier les lettres d'une police absente. **Les PDF arabes qui contiennent leur police,
le cas courant, ne sont pas touchés** : ils sont identiques au pixel près.

### Un défaut trouvé et corrigé pendant l'essai

Ma première version faisait **disparaître le chinois, le japonais et le coréen**, que PDFium direct affiche. La comparaison
de 1 136 PDF l'a révélé, puis Android l'a confirmé ([image](essai-pdfium-isole/captures/asie-sans-police-avant-correction.jpg)).
Cause : PDFium ne dressait plus la liste des polices du téléphone. Après correction, ces textes sont identiques au pixel
près à PDFium direct, et un test automatique le vérifie désormais.

![Chinois, japonais, coréen après correction](essai-pdfium-isole/captures/asie-sans-police-android12.jpg)

### Sur ordinateur, 1 136 PDF

- **1 192 pages comparées, 158 changées** par les nouvelles polices. Aucun plantage de plus.
- J'ai regardé les plus grands écarts : le texte russe et polonais revient. La plupart des autres sont de simples
  différences de dessin des lettres.
- **Reste un risque** : quand un PDF n'indique pas à quelles lettres correspondent ses codes, de **mauvais caractères** peuvent
  s'afficher là où il n'y avait rien. Cas vu : `issue19695`. Un avertissement reste nécessaire.

## 5. Ce qui reste à faire

| Condition de l'audit final | État |
| --- | --- |
| 1. Audit 0.3.1 sur le Huawei | Remplie |
| 2. Processus séparé avec délai | **Démontrée dans le labo**, à confirmer sur le Huawei |
| 3. Polices, et avertissement si du texte est illisible | Polices **démontrées** ; avertissement à concevoir |
| 4. Avertissement pour un champ à valeur invisible | Ouverte |
| 5. Procédure de mise à jour, avec un responsable nommé | Ouverte, **votre décision** |
| 6. Téléphones 32 bits | S réussit sur émulateur Android 11 32 bits (x86). Aucun téléphone 32 bits testé |
| 7. Licences, et zoom avec vos vrais PDF | Ouverte |

### Limites de cet essai

1. **Aucune mesure sur téléphone** avec la version 0.3.2. Les temps ci-dessus ne valent pas pour votre Huawei.
2. **Un document avec plusieurs pages pièges** fait attendre 10 s par page. Une vraie application devra retenir qu'un document
   est dangereux et proposer de le fermer.
3. **Le délai de 10 s** est un choix provisoire. Une page très lourde sur un petit téléphone pourrait être arrêtée à tort.
4. **Une image très grande** reste limitée à 8 192 pixels de haut ; le zoom fin n'est pas essayé.
5. **La couverture des livres** utilise toujours le moteur Android : un PDF piège peut encore la bloquer.

## 6. Test court sur votre Huawei

Environ 11 minutes, sans toucher l'écran pendant les étapes.

1. Installez le labo 0.3.2 par-dessus l'ancien.
2. Lancez l'étape **1. Isolement, polices et temps**. Une attente de 10 secondes sur un PDF piège est normale.
3. Rouvrez le labo si besoin, puis lancez les étapes **2** et **3**.
4. Appuyez sur **Partager l'essai isolé** et envoyez-moi le texte.

## 7. Vérifications

- [Compilation 64 et 32 bits, et 41 groupes de tests](https://github.com/Masterservices/Lectio/actions/runs/52670183706), dont tous
  les anciens : **tous réussis**. Un groupe a échoué au premier passage, puis réussi une fois relancé sans changement : le
  système Android de l'émulateur (`system_server`) avait planté pendant un test de **PDFium direct**.
- Les trois étapes de PDFium isolé réussies sur cinq configurations : Android 11 (32 bits), 12, 14, 15 et 15 avec pages de 16 Ko.
- Code C sur ordinateur, avec contrôle de la mémoire : aucune erreur, rien de resté ouvert.
- Fichiers modifiés dans la production, dans A ou dans C : **0**, vérifié avec Git.
- Rapports, captures et données 0.3.0 et 0.3.1 : inchangés. Leurs écrans restent accessibles dans le labo.
- Empreinte SHA-256 du labo 0.3.2 : `a5e99b35b93fe8702632ef20127f6083d49806a769a1826f591944bba5a5b744`.
- Mesures complètes : [`donnees-brutes`](essai-pdfium-isole/donnees-brutes).

**Arrêt ici.** PDFium ne sera pas intégré sans votre autorisation explicite.
