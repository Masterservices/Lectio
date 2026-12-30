# PDFium direct (P) et PDFium isolé (S) : analyse complémentaire du labo 0.3.2

Analyse seule. Aucun fichier de A, C, P, S ou de la production n'a été modifié, aucun réglage de rendu changé, aucun APK construit. Les observations sur émulateur portent sur **l'APK 0.3.2 déjà livré**, regardé de l'extérieur.

Trois sources, jamais mélangées : **Huawei** (vos résultats), **émulateurs** (Android 12 et 14), **ordinateur** (le même code C de P et S, sans Android).

## En bref

| Question | Réponse |
|---|---|
| Pourquoi P et S dessinent-ils différemment ? | Uniquement à cause des **polices de secours** de S. Ni l'isolation ni le transfert d'image n'y sont pour quelque chose. |
| Que coûte l'isolation ? | Environ **8 à 10 ms par page** sur votre Huawei, quel que soit le document. |
| Pourquoi +27,1 ms pour le document multilingue ? | Environ 17 ms sont expliqués. **Environ 10 ms ne le sont pas**, et ne se retrouvent ni sur émulateur ni sur ordinateur. |
| Un PDF piège peut-il bloquer l'application ? | Non, le fil principal est toujours resté libre. |
| La mémoire est-elle stable ? | Oui. La hausse vient surtout de mémoire libre gardée par l'allocateur d'Android. |
| S est-il prêt ? | **Non.** L'analyse a trouvé **deux défauts** que mes tests précédents ne voyaient pas (partie 3). |

---

## 1. Différences de rendu

![P, S, puis différences en rouge](essai-pdfium-isole/analyse/zones-p-s-difference.png)

*À gauche P, au centre S, à droite les pixels différents en rouge. Images produites sur ordinateur avec le code C du labo.*

### Zones

| Page | Écart | Pixels nettement différents (plus de 48 niveaux sur 255) | Où |
|---|---|---|---|
| Transparence | 8,447 % | 0,559 % | lignes de texte en Helvetica |
| Formulaire | 0,870 % | 0,115 % | titres, libellés, texte des champs |
| Annotations | 2,353 % | 0,251 % | phrases, « Texte ajouté », « VALIDE » |
| Polices | 1,322 % | 0,501 % | Helvetica, Times, Courier |

Sur ces pages, **tous** les pixels différents sont dans un texte dont la police est absente du fichier. Les ronds transparents, dégradés, cadres, surlignages, cases cochées et traits sont identiques. « Transparence » a le plus grand écart parce que c'est la page qui contient le plus de ce texte ; la transparence elle-même est identique.

### Cause démontrée

Quand un PDF n'inclut pas sa police, P prend le dessin de secours intégré à PDFium ; S prend les polices « Lectio Secours ». La forme des lettres change un peu, donc aussi leurs bords lissés.

| Expérience, sur ordinateur, sans processus séparé ni transfert | Résultat |
|---|---|
| Polices de S activées | 8,447 / 0,870 / 2,353 % : **exactement** les valeurs de votre Huawei |
| Tout le reste de S, sans ses polices | **0 %** sur les 24 pages |
| Ouverture par descripteur (comme S) au lieu du chemin (comme P) | **0 %** sur les 24 pages |

### Causes vérifiées et écartées

| Piste | Constat |
|---|---|
| Format et profondeur | identiques : 32 bits, 8 par couleur |
| Ordre des octets | identique, même option de PDFium |
| Couleurs et transparence | même fond blanc opaque ; opacité 255 partout |
| Dimensions, alignement | identiques, lignes de largeur × 4 octets |
| Anti-crénelage | mêmes options ; seul le contour des lettres change |
| Transfert entre processus | copie exacte : sur Android, 14 pages identiques au pixel près, dont scans, arabe et chinois |
| Configuration de PDFium | même version, mêmes options ; **seules les polices diffèrent** |

### Ce qui reste inexpliqué

- **Page des polices** : 1,365 % sur ordinateur, 1,322 % sur Android. L'essai avec les vraies polices d'Android 12 donne encore 1,365 %. Cause de ces 0,043 point : non trouvée.
- **Formulaire final** : 1,917 % sur Huawei, 1,927 % sur la plupart des émulateurs. P emprunte pour une ligne une police **du téléphone**, qui varie d'un appareil à l'autre ; S ne varie pas. Avec les polices d'Android 12, l'ordinateur donne 1,897 % : l'explication va dans le bon sens sans tout couvrir.

---

## 2. Performances

### Les étapes, sur votre Huawei

| Étape | Durée | Quand |
|---|---|---|
| Démarrer le processus isolé | 73 à 96 ms | une fois, puis après chaque arrêt |
| Démarrer PDFium | 80,8 ms la première fois, puis environ 10 ms | juste après |
| Première page, processus déjà prêt | voir ci-dessous | à l'ouverture |
| Page suivante, scan | 126,6 ms, dont 118,5 de PDFium | à chaque page |
| Transfert | **8,1 à 10,1 ms** | à chaque page |

Le « transfert » est le temps total d'une page moins le temps de PDFium : appel entre processus, mémoire partagée, création de l'image et copie.

| Première page, ms | P | S | Écart | dont transfert |
|---|---|---|---|---|
| Court | 26,8 | 35,8 | +9,0 | 10,1 |
| Long | 24,9 | 39,3 | +14,4 | 8,8 |
| Scan | 120,8 | 133,3 | +12,5 | 8,1 |
| **Multilingue** | 22,8 | 49,9 | **+27,1** | 9,3 |
| Formulaire | 15,8 | 26,3 | +10,5 | 9,6 |
| **Plan** | 491,7 | 490,8 | **−0,9** | 9,7 |

Le labo ne mesure pas les pages suivantes de P de la même façon : je ne peux donc pas donner cet écart-là.

### Pourquoi presque rien pour le plan

Le plan paie les mêmes 9,7 ms, mais elles ne pèsent que 2 % de ses 490 ms. Le temps de P varie déjà d'autant d'un essai à l'autre (496 ms en 0.3.1, 491,7 en 0.3.2). **−0,9 ms n'est pas un gain de S**, c'est du bruit de mesure.

### Pourquoi +27,1 ms pour le multilingue

| Part | Durée environ | Statut |
|---|---|---|
| Transfert | 9 ms | mesuré, identique aux autres documents |
| PDFium plus lent dans S | 6 ms | mesuré ; une part vient de la mémoire partagée neuve, vérifié sur ordinateur |
| Ouverture et fermeture, comme les autres documents | 2 à 3 ms | mesuré |
| Reste propre à ce document | **environ 10 ms** | **cause non démontrée** |

Pistes écartées pour ce reste :

- la lecture du fichier à travers le processus : 87 lectures, 0,1 ms au total sur ordinateur ;
- le document lui-même : sur ordinateur, son écart (+1,4 ms) est celui des autres documents ;
- l'isolation en général : sur les cinq émulateurs, son écart va de +3 à +7 ms et n'est jamais le plus élevé.

L'hypothèse la plus plausible est la gestion du processeur par le téléphone à ce moment-là. Je ne peux pas la prouver : le texte partagé ne contient que la valeur médiane, pas les sept mesures.

### Jusqu'à l'affichage réel

Durée filmée entre la page effacée et la page affichée, **sur émulateur**, 14 ouvertures par moteur (médianes, ms) :

| Document | Android 12 : P / S | Android 14 : P / S |
|---|---|---|
| Multilingue | 143 / 151 | 132 / 148 |
| Scan | 143 / 163 | 139 / 154 |
| Plan | 376 / 398 | 313 / 337 |

S ajoute donc **8 à 24 ms** à l'affichage. Les mesures vont du simple au triple, parfois plus, d'une ouverture à l'autre : l'ordre de grandeur est fiable, pas la milliseconde.

Sur Huawei, l'affichage complet n'a été mesuré qu'une fois : 226 ms, après un arrêt, redémarrage du processus compris.

---

## 3. Résistance

### Après TIMEOUT et STOPPED

| Question | Réponse | Preuve |
|---|---|---|
| Le processus est-il vraiment terminé ? | **Oui** | Android enregistre sa mort ; son numéro disparaît |
| Ses ressources sont-elles libérées ? | **Oui** | le système reprend tout ; fichiers ouverts par l'application stables (114 ou 115 avant, 114 après 50 arrêts sur Android 12 ; 123 et 123 sur Android 14) |
| Un nouveau processus repart-il tout de suite ? | **Oui** | nouveau numéro à chaque fois ; page redessinée en 167 à 302 ms sur Huawei |
| La position de lecture est-elle conservée ? | **Oui** | elle est gardée par l'application, qui n'a jamais redémarré |
| Le document reste-t-il ouvert ? | **Oui, si l'arrêt survient pendant une demande.** Sinon : défaut n° 1 | 20 pages sur 20 affichées, sur Android 12 et 14 |
| Plusieurs arrêts de suite bloquent-ils ? | **Non** | jusqu'à 30 arrêts rapprochés pendant le défilement |

La page demandée au moment de l'arrêt **reste blanche** jusqu'à ce qu'on s'en éloigne puis qu'on y revienne. S ne la redemande pas.

### Le fil principal

Pendant les pièges, relevés répétés de l'application : fil principal **libre 39 fois sur 40**, et occupé normalement la 40e. Seul le fil réservé à S attendait. Sur Huawei, la plus longue pause a été de 41 ms.

Limite : S traite les demandes une par une. Pendant les 10 s d'un piège, les autres pages attendent aussi ; plusieurs pages pièges s'additionnent.

Avec le moteur Android (C), le fil principal reste libre également, mais le calcul **continue sans fin** dans l'application, même après la réponse : rien ne peut l'arrêter.

### Défaut n° 1 : arrêt pendant que personne ne demande de page

![Pages blanches et « Erreur : PAGE »](essai-pdfium-isole/analyse/pages-blanches-apres-arret-au-repos.png)

*Android 12 à gauche, Android 14 à droite.*

J'ai arrêté le processus isolé pendant une lecture immobile, comme Android peut le faire quand il manque de mémoire. **Dans 4 essais sur 6**, toutes les pages suivantes sont devenues blanches avec « Erreur : PAGE », jusqu'à la fermeture et la réouverture du document.

**Cause identifiée :**

1. Android relance lui-même le processus isolé.
2. L'application accepte ce nouveau processus (`SafePdf.kt`, ligne 62), sans noter qu'il est vide.
3. Elle croit donc le document encore ouvert (ligne 118) et ne le renvoie pas.
4. Le nouveau processus répond « aucun document ouvert » à chaque page.

Dans les 2 autres essais, Android n'avait pas encore relancé le processus : l'application en a créé un elle-même, et tout a fonctionné.

Mes tests de la 0.3.2 ne pouvaient pas le voir : tous leurs arrêts survenaient **pendant** une demande. Rien n'indique que cela se soit produit sur votre Huawei.

### Défaut n° 2 : la limite de 10 s dépend du processus à arrêter

J'ai figé le processus isolé, vivant mais incapable de répondre. **La limite de 10 s n'a pas fonctionné** : après plus de 50 s, sur Android 12 et 14, il était toujours là, les pages étaient blanches et un autre document restait sur « Ouverture… ». Le fil principal, lui, est resté libre. Tout est reparti dès l'arrêt forcé.

**Cause identifiée :** à la limite, l'application *demande* au processus de se terminer lui-même (`SafePdf.kt`, lignes 85 à 88). S'il est figé, il ne reçoit pas la demande, et l'application attend sa réponse sans fin.

Portée : cette situation a été **provoquée artificiellement**. Un PDF qui calcule sans fin est bien arrêté, je n'en connais aucun qui figerait le processus. C'est une limite de la protection, pas un incident constaté.

### Non testé

Un PDF qui demanderait énormément de mémoire. S n'a pas de plafond de mémoire, seulement la limite de temps.

---

## 4. Mémoire

### Ce que mesure le chiffre « native »

C'est la mémoire physique tenue par l'allocateur du processus, **y compris ce qui est libre et réutilisable**. Ce n'est pas ce que PDFium utilise.

| Type | Quantité | Source |
|---|---|---|
| **Conservée** par PDFium, tous documents fermés | environ 0,3 à 0,5 Mo | ordinateur |
| **Conservée** pour les polices de secours chargées | environ 0,9 Mo | ordinateur |
| **Allouée puis libérée** pendant un document | jusqu'à environ 25 Mo de plus | émulateur |
| **Libre, mais gardée** par l'allocateur | l'essentiel du reste | déduction, voir ci-dessous |

### De 1,8 à 6,7 Mo (native) sur Huawei

Environ 1,2 à 1,4 Mo de contenu réel, et environ **3,5 Mo de mémoire libre gardée**. Cette répartition est une **déduction** : l'ordinateur donne la première part, le reste est obtenu par soustraction.

L'émulateur Android 14 va dans le même sens : du début à la fin, la mémoire physique passe de 4,4 à 7,8 Mo, alors que la quantité allouée ne monte pas (6,2 puis 5,9 Mo). Sur Android 12, ce compteur d'Android affiche 0 : je ne l'utilise pas.

### De 10 à 17 Mo au total

| Part du processus isolé, fin du test | Android 12 | Android 14 |
|---|---|---|
| Mémoire native | 9,0 Mo | 7,6 Mo |
| Code de PDFium réellement utilisé | 4,3 Mo | 4,0 Mo |
| Code d'Android | 2,8 Mo | 2,1 Mo |
| Java | 1,9 Mo | 1,3 Mo |
| Reste (piles, polices en lecture…) | 1,4 Mo | 1,5 Mo |
| **Total** | **19,4 Mo** | **16,5 Mo** |

La hausse vient donc de la mémoire native et du code de PDFium, chargé au fur et à mesure de son usage. Sur Huawei, ce détail n'est pas disponible, mais les totaux sont comparables.

### Stable ou non ?

**Stable.** Sur Huawei, le total ne dépasse plus 17 Mo dès le premier passage. Le chiffre natif oscille entre 5,8 et 7,1 Mo, sans hausse pendant les 2 640 miniatures. Sur les émulateurs, il est plat pendant toute cette phase (écart inférieur à 0,2 Mo). Images, pages, champs et documents gardés : 0 à chaque relevé.

À noter : sur ordinateur, PDFium garde un très petit reste à chaque ouverture, **50 à 160 octets pour P, 80 à 270 pour S**. Cela ferait 1 à 3 Mo après 10 000 ouvertures sans fermer l'application : sans effet pratique, mais ce n'est pas zéro.

---

## 5. P ou S ?

| | P, direct | S, isolé |
|---|---|---|
| PDF qui fait planter PDFium | l'application se ferme | l'application continue |
| PDF sans fin | impossible à arrêter | arrêté après 10 s |
| PDF malveillant | accès aux fichiers de l'application | six tentatives d'accès, toutes refusées |
| Vitesse sur Huawei | référence | environ 9 à 14 ms de plus par première page ; 27 pour le multilingue |
| Mémoire | un seul processus | un second processus, 16 à 17 Mo |
| Russe, arabe, polonais sans police incluse | lettres manquantes | affichés |
| Même rendu d'un téléphone à l'autre | dépend un peu du téléphone | oui, hors écritures asiatiques et symboles |
| Complexité | simple | deux processus à coordonner, d'où les deux défauts |

**La protection justifie-t-elle son coût ?**

- **Vitesse : oui.** Une dizaine de millisecondes par page se remarque peu, face à des PDF venus de n'importe où. Le premier démarrage, environ 150 ms, est le seul coût visible.
- **Rendu : ce n'est pas un coût de la protection.** Les polices de secours sont un choix séparé. P pourrait les avoir, S pourrait s'en passer. Elles rendent lisibles des textes que P n'affiche pas.
- **Fiabilité : pas encore.** Le défaut n° 1 peut toucher un lecteur ordinaire avec un PDF ordinaire, si Android arrête le processus. P n'a pas ce problème.

**Mon avis :** S est la meilleure direction pour ouvrir des PDF inconnus, mais **je ne recommande pas de l'intégrer dans son état actuel**. Les causes des deux défauts sont connues ; rien n'a été corrigé, comme demandé.

## Preuves

- [Vos résultats Huawei 0.3.2](essai-pdfium-isole/donnees-brutes/huawei-0.3.2.txt)
- [Relevés complets sur émulateur](essai-pdfium-isole/analyse/observations-emulateur.txt)
- [Outils d'analyse](../../prototypes/pdf-lab-analysis/)
- Exécutions GitHub : commits `47cccdb` (incidents, mémoire, affichage Android 12) et `bae3e48` (arrêts, affichage Android 14, polices).

Les premiers relevés d'écran sur Android 14 ont été **écartés** : une fenêtre d'erreur de l'écran d'accueil cachait le labo. Ils ont été refaits sans cette fenêtre.
