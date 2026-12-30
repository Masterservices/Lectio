# Audit final de PDFium, avant décision (labo 0.3.1)

## 1. Conclusion

**Recommandation : intégration conditionnelle.** PDFium direct (162.0.8230) est le meilleur des trois moteurs pour la
lecture. Sur les sept conditions posées (section 10), **la première est remplie** : l'audit 0.3.1 a réussi sur votre Huawei.
Les six autres restent ouvertes.

**Rien n'a été intégré.** Aucun fichier de A, de C ou de la production n'a changé, et aucune branche n'a été fusionnée.

Les cinq résultats qui comptent :

1. **Les miniatures incomplètes viennent d'un réglage du labo**, pas de PDFium ni d'une obligation d'Android 12. PDFium
   normal peut faire des miniatures complètes.
2. **Du texte peut disparaître sans avertissement** quand le PDF ne contient pas sa police. Cela touche le russe,
   l'arabe et une partie du polonais, avec **A, C et PDFium de la même façon**.
3. **Un champ peut sembler vide ou non coché alors qu'il a une valeur.** Le labo sait maintenant repérer ces cas.
4. **L'ouverture très rapide est réelle**, mais elle ne comprend pas la lecture de la page, faite juste après. En
   comptant tout, PDFium reste plus rapide que C sur Android 12 et 14, et proche de C sur Android 15.
5. **Aucune fuite trouvée.** En revanche, deux PDF pièges sur 1 136 bloquent PDFium plus de deux minutes.

### D'où viennent les chiffres

Les trois sources ne sont jamais mélangées dans un même tableau.

| Source | Ce qu'elle apporte ici |
| --- | --- |
| **Ordinateur** | 1 136 PDF comparés, mémoire exacte, recherche des causes |
| **Émulateurs** Android 11 (32 bits), 12, 14 et 15 | Affichage, temps et mémoire de A, C et PDFium |
| **Huawei MAO-LX9N, Android 12** | Vos passages 0.3.0 et 0.3.1, **référence physique** |

Le texte brut 0.3.1 est complet : [`huawei-0.3.1.txt`](audit-final-pdfium/donnees-brutes/huawei-0.3.1.txt). Celui du passage
0.3.0 ne m'est pas parvenu ; je n'en ai que votre résumé, dont l'ouverture en 0,4 à 1,8 ms.

### Ce que dit le Huawei

| Question | Résultat 0.3.1 sur le téléphone |
| --- | --- |
| Les quatre étapes vont-elles au bout ? | Oui, **aucune anomalie** |
| Champs et annotations | Les 30 cas réels donnent **le même résultat** que l'émulateur Android 12 |
| Fidélité | Les 21 pages comparées donnent **exactement les mêmes chiffres** |
| Premier affichage | PDFium plus rapide que C sur les six documents (section 6) |
| Mémoire | PDFium proche de C, tous deux loin sous A (section 7) |

Les remarques « semble non cochée » et « invisible » du texte ne sont pas des échecs. Ce sont les pièges placés exprès dans les
documents, et le détecteur les a tous retrouvés.

## 2. Comparatif de A, C et PDFium

| Critère | A | C | PDFium direct |
| --- | --- | --- | --- |
| Champs, Android 12 et 14 | Absents | Absents | **Affichés** |
| Champs, Android 15 | Affichés | Affichés | Affichés |
| Annotations, toutes versions | Absentes | Absentes | **Affichées** |
| Même résultat sur tous les Android | Non | Non | **Oui** |
| Polices absentes du PDF, russe et arabe | Texte perdu | Texte perdu | Texte perdu, **remède possible** |
| Du fichier fermé à la page 1 dessinée, Huawei | Non mesurable séparément | 37 à 691 ms | **22 à 496 ms** |
| Mémoire la plus haute de l'audit, Huawei | 295 Mo | 161 Mo | **153 Mo** |
| Mémoire en lecture de scans (0.3.0) | La plus haute | Basse | Basse, si le document est rouvert toutes les 8 pages |
| Documents ou pages ouverts à la fin | 0 PDF, mais fermeture tardive | 0 PDF | 0 document, 0 page, 0 image |
| Poids ajouté, arm64 | Négligeable | Négligeable | 6,7 Mo installés |
| Corrections de sécurité | Par le téléphone | Par le téléphone | **Par nous** |
| Un PDF piège peut bloquer | Non testé | Non testé | **Oui, prouvé sur ordinateur** |

## 3. Miniatures

### La cause

Le chemin fautif est `MODE_PLAIN`, dans `core.c`. C'est un **réglage de contrôle que j'avais ajouté au labo 0.3.0** pour
imiter Android 12. Il retire deux choses :

| Élément retiré | Ce qui disparaît |
| --- | --- |
| L'option `FPDF_ANNOT` de `FPDF_RenderPageBitmap` | Les annotations |
| L'appel `FPDF_FFLDraw` | Les champs de formulaire |

J'ai essayé les quatre combinaisons. Écart avec le rendu complet, en % de pixels, identique sur Android 11, 12, 14 et 15,
et sur le Huawei :

| Document | Comme Android 12 | `FPDF_ANNOT` seul | `FPDF_FFLDraw` seul | Les deux |
| --- | --- | --- | --- | --- |
| Formulaire | 4,93 | 4,93 | 0 | 0 |
| Annotations | 5,00 | 0 | 5,00 | 0 |
| Audit, formulaire | 6,82 | 6,82 | 0 | 0 |
| Texte, arabe, transparence, plan, scan | 0 | 0 | 0 | 0 |

**Les deux sont donc nécessaires**, et aucun autre paramètre n'intervient.

![Miniature du formulaire, quatre réglages](audit-final-pdfium/captures/8-miniature-formulaire.png)

![Miniature des annotations, quatre réglages](audit-final-pdfium/captures/9-miniature-annotations.png)

### Vos questions

| Question | Réponse |
| --- | --- |
| Pourquoi ce réglage existe-t-il ? | Pour prouver que l'écart entre C et PDFium vient des options, pas de la version |
| Est-il nécessaire sur Android 12 ? | **Non.** C'est le code interne d'Android 12 qui oublie ces éléments ; PDFium direct ne passe pas par lui |
| Où sert-il ? | Seulement dans le test de dessin. Jamais dans le lecteur ni dans les vraies miniatures du labo |
| Risque de compatibilité du rendu normal ? | Aucun échec sur Android 11, 12, 14 et 15 |
| Risque pour la mémoire ou la stabilité ? | Aucun observé : plus de 4 700 images créées par test, 0 retenue |
| Coût en temps ? | **1 ms** par miniature sur le Huawei : 2,3 au lieu de 1,2 pour le formulaire |

Je n'ai pas supprimé ce réglage : il reste utile comme témoin dans le labo. Il ne doit pas exister dans Lectio.

### Une même règle pour tout ?

- **Lecture et miniatures : oui**, le même mode.
- **Impression : non.** Elle doit cacher les annotations « non imprimables » et montrer celles réservées à l'impression.

Les couvertures gardent pour l'instant le moteur Android, comme décidé. Avec PDFium en lecture, un formulaire rempli
pourrait donc avoir une couverture vide sur Android 12 et 14.

## 4. Fidélité des documents

Référence : MuPDF. Un troisième logiciel, Poppler, départage. **Aucun réglage n'a été changé pour améliorer un
pourcentage.**

### Matrice de nos documents, sur ordinateur

Le « lissage » est la façon d'adoucir le bord des lettres. Une « zone » est un vrai écart visible.

| Document | Pixels différents, % | Dont lissage | Zones | Verdict |
| --- | --- | --- | --- | --- |
| Cinq langues, 5 pages | 0,70 à 1,35 | Presque tout | 0 | **Fidèle** |
| Arabe, page de texte | 0,40 | 0,38 | 0 | **Fidèle**, sens et liaisons corrects |
| Arabe, tableau | 0,52 | 0,36 | 0,14 % | Lignes du tableau plus épaisses |
| Scans variés, 4 pages | 1,1 à 3,8 | 1,1 à 3,5 | 0,01 % au plus | **Fidèle** |
| Transparence | 1,19 | 1,18 | 0 | **Fidèle** |
| Formulaire rempli | 0,18 | 0,18 | 0 | **Fidèle** |
| Annotations courantes | 0,57 | 0,54 | 0,02 % | **Fidèle** |
| Plan de 30 000 traits | 4,39 | 2,78 | 0,15 % | Traits plus denses, rien ne manque |
| Polices absentes, latin | 1,04 | 0,94 | 0,04 % | Lisible, dessin des lettres différent |
| **Polices absentes, russe, polonais, arabe** | 1,15 | 0,41 | 0,72 % | **Texte manquant** |

Le dernier cas montre qu'un petit pourcentage peut cacher un problème grave.

### 1 136 PDF de test

Ce sont les documents publics du projet pdf.js, choisis parce qu'ils posent problème : ils sont plus difficiles que des PDF
ordinaires. Deux pages au plus par fichier, 1 192 pages comparées.

| Résultat | Nombre |
| --- | --- |
| Plantages | **0** |
| Pages identiques, ou avec un écart de lissage seulement | 953 sur 1 192 |
| Pages où PDFium est seul contre MuPDF et Poppler | 28 |
| Pages où MuPDF est seul contre les deux autres | 68 |
| Pages où Poppler est seul contre les deux autres | 180 |
| Fichiers refusés par PDFium seul, ouverts par MuPDF | 6 |
| Fichiers refusés par MuPDF seul | 4 |
| Fichiers refusés par les deux | 12 |
| **Fichiers qui bloquent PDFium plus de 120 s** | **2** |

PDFium est donc le moins souvent isolé des trois. Les détails sont dans
[`corpus-ordinateur.csv`](audit-final-pdfium/donnees-brutes/corpus-ordinateur.csv).

### Différences importantes, une par une

**Contenu manquant : polices absentes du fichier.** PDFium remplace la police par une police interne trop pauvre. Sur Android,
A, C et PDFium perdent exactement les mêmes textes. À droite, le remède : fournir à PDFium des polices plus complètes.

![Polices absentes du fichier](audit-final-pdfium/captures/4-polices-absentes.png)

Le remède ramène le russe et le polonais, **pas l'arabe**. Il n'est prouvé que sur ordinateur. Les polices
[Liberation](https://en.wikipedia.org/wiki/Liberation_fonts) essayées sont libres et pèsent 3,2 Mo pour huit fichiers.
Les PDF qui contiennent leurs polices ne sont pas concernés.

Résultat sur Android 15, où les trois moteurs sont côte à côte :

![Polices absentes, Android 15](audit-final-pdfium/captures/android-35-polices.jpg)

**Contenu manquant : fond en dégradé.** Dans un document d'aéroport, le fond jaune et le texte blanc disparaissent. Un seul
fichier touché ; cause non trouvée.

![Fond perdu](audit-final-pdfium/captures/5-fond-perdu.png)

**Contenu manquant : lignes et polygones sans apparence enregistrée.** PDFium ne les reconstruit pas.

![Polygone absent](audit-final-pdfium/captures/6-lignes-sans-apparence.png)

**Couleur : gris « étalonnés ».** PDFium les rend plus foncés que les deux autres. Ce format de couleur est rare.

![Gris étalonnés](audit-final-pdfium/captures/7-gris-etalonnes.png)

**Épaisseur : lignes fines.** PDFium les renforce. Le tableau est plus marqué, sans perte.

![Tableau arabe](audit-final-pdfium/captures/1-tableau-arabe.png)

**Épaisseur : plan complexe.** Même cause. Les traits serrés paraissent plus denses.

![Plan complexe](audit-final-pdfium/captures/3-plan.png)

**Lissage, sans importance.** Les mêmes lettres, très agrandies : seuls les bords changent.

![Lettres agrandies](audit-final-pdfium/captures/2-lettres-agrandies.png)

## 5. Formulaires et annotations

« Restitué » : l'apparence enregistrée est montrée. « Reconstruit » : PDFium la redessine depuis la valeur.
Les nouveaux cas donnent le même résultat avec PDFium sur Android 11, 12, 14 et 15.

### Champs

| Cas | PDFium | Risque pour l'utilisateur |
| --- | --- | --- |
| Texte, liste, menu, bouton, avec apparence | **Restitué** | |
| Case cochée ou radio, avec apparence | **Restitué** | |
| Signature avec apparence | **Restitué** | Sa validité n'est pas vérifiée |
| Texte ou menu sans apparence | Reconstruit | |
| Texte russe, allemand, plusieurs lignes, mot de passe, cases de caractères | Reconstruit | Un texte trop long est coupé |
| Texte arabe sans apparence | Reconstruit | **Lettres non liées**, lecture difficile |
| Liste à choix multiples, valeur hors liste, champ sans police | Reconstruit | |
| Fichier qui demande la reconstruction | Reconstruit | L'apparence enregistrée est remplacée |
| Bouton sans apparence | Reconstruit | |
| **Apparence périmée** : le champ vaut 42, l'image dit 10 | Restitué : **10** | **Mauvaise valeur affichée** |
| **Apparence vide ou invalide** | Absent | **Semble vide** |
| **Case ou radio cochée, apparence absente ou invalide** | Cadre vide ou rien | **Semble non cochée** |
| **Case contradictoire : cochée, mais état absent ou inconnu** | Cadre vide | **Semble non cochée** |
| Radio contradictoire : coché, état « non » | Absent | **Semble non coché** |
| Case contradictoire : non cochée, état « oui » | Restitué | **Semble cochée** |
| Champ marqué caché, ou réservé à l'impression | Absent, comme demandé par le PDF | Une valeur existe |
| Signature sans apparence | Absent | |
| Champ aplati dans la page | **Restitué** | |

Dans les résultats bruts, « apparence périmée » est classée « reconstruit » : c'est une erreur de mon tri automatique. La capture
montre bien le 10 enregistré.

![Formulaire, Android 12](audit-final-pdfium/captures/android-31-formulaire.jpg)

### Annotations

| Cas | PDFium |
| --- | --- |
| Avec apparence, 20 types testés | **Restitué** |
| Aplatie dans la page | **Restitué** |
| Sans droit d'impression | Restitué en lecture, absent à l'impression : correct |
| Réservée à l'impression | Absent en lecture, restitué à l'impression : correct |
| Marquée « masquée » | Absent : correct |
| Transparente, tournée, ou de type inconnu | **Restitué** |
| Sans apparence : surlignage, dessin, cadre, note, soulignement, texte barré, ellipse | Reconstruit |
| Sans apparence : texte ajouté en français | Reconstruit |
| Sans apparence : texte ajouté en arabe | **Cadre vide** |
| Sans apparence : tampon, ligne, polygone, ligne brisée, insertion, fichier joint, lien, filigrane, caviardage | **Absent** |
| **Placée sur un calque masqué** | **Affichée à tort** |
| Fenêtre d'une note | Absent |

![Annotations, Android 12](audit-final-pdfium/captures/android-31-annotations.jpg)

### A et C sur les 30 nouveaux cas

- **Android 12 et 14 :** rien n'est affiché.
- **Android 15 :** les champs sont comme avec PDFium, sauf le texte arabe, absent. Les annotations restent absentes.

### Valeurs que l'utilisateur ne voit pas

Le labo contient un détecteur qui compare la valeur du champ avec ce qui est dessiné. Il a trouvé :

| Document | Valeurs cachées ou trompeuses |
| --- | --- |
| Formulaire ordinaire | 0 |
| Audit, formulaire | 10 |
| Audit, à reconstruire | 7 |
| Cas réels | 6 |

Dans les PDF de test, il a signalé sept fichiers. Exemple : un formulaire fiscal où sept valeurs sont marquées cachées.
**Il ne repère pas** l'apparence périmée ni la case faussement cochée. Il pourrait servir à afficher un avertissement dans Lectio.

## 6. Temps

### Les mesures sont-elles équivalentes ?

**L'ouverture seule, non.** Elle ne contient pas le même travail :

| Étape | C | PDFium |
| --- | --- | --- |
| Démarrer la bibliothèque | **À chaque ouverture** sur Android 12 | Une fois par lancement de l'application |
| Ouvrir le fichier | Oui | Oui |
| Lire la page 1 | En partie, dès l'ouverture | **Plus tard**, au premier affichage |

Les temps à l'écran du rapport 0.3.0, eux, vont du même départ à la même arrivée pour les trois moteurs. A ne
donne pas accès à ses étapes internes : seuls ses temps à l'écran sont comparables.

### Les 0,4 à 1,8 ms de l'ouverture

Émulateur Android 12, en ms. L'ouverture est aussi courte ici, et le travail reporté est visible.

| Document | Ouverture | Lecture de la page 1 (reportée) | Dessin, avec les champs |
| --- | --- | --- | --- |
| Texte court | 0,1 | 0,9 | 6,3 |
| 1 000 pages | 0,5 | 1,0 | 6,2 |
| Scan | 0,1 | 0,2 | 51,5 |
| Formulaire | 0,4 | 1,2 | 5,3 |
| Plan complexe | 0,1 | **44,6** | 122,5 |

- **Le travail reporté existe, mais il est court** : 0,2 à 5 ms, sauf pour le plan (45 à 99 ms selon la machine).
- La toute première utilisation de PDFium ajoute **1 à 2 ms**, une seule fois.
- Le chiffre utile pour l'utilisateur est donc le suivant, pas l'ouverture.

### Du fichier fermé à la première page dessinée

Tout est compris, y compris la fermeture. Émulateurs, valeur médiane en ms, page de 1 080 pixels de large.

| Document | C, Android 12 | PDFium, Android 12 | C, Android 14 | PDFium, Android 14 | C, Android 15 | PDFium, Android 15 |
| --- | --- | --- | --- | --- | --- | --- |
| Texte court | 24,7 | **10,8** | 25,5 | **9,6** | 25,3 | 20,3 |
| 1 000 pages | 24,5 | **11,7** | 25,2 | **15,6** | 18,7 | 19,5 |
| Scan | 56,5 | **40,2** | 57,2 | **39,0** | 82,1 | **59,0** |
| Cinq langues | 27,4 | **13,1** | 28,3 | **18,7** | 23,0 | 26,4 |
| Formulaire | 23,0 | **12,2** | 26,8 | **19,2** | 28,0 | 24,1 |
| Plan complexe | 638 | **164** | 570 | **175** | 367 | **242** |

Sur le formulaire, C va vite en partie parce qu'il ne dessine pas les champs avant Android 15.

### À l'écran, avec A

Rappel des émulateurs 0.3.0, Android 12, en ms. Un écart de moins de 50 ms n'est pas significatif.

| Mesure | A | C | PDFium |
| --- | --- | --- | --- |
| Première page visible, 1 000 pages | 162 | 164 | 127 |
| Saut à la page 500 | 112 | 144 | 149 |
| Première page visible, scan | 275 | 188 | 182 |

### Sur le Huawei

En ms, page de 1 080 pixels de large.

| Document | PDFium : ouverture | PDFium : lecture de la page 1 | PDFium : dessin, avec les champs | Total PDFium | Total C |
| --- | --- | --- | --- | --- | --- |
| Texte court | 0,3 | 2,2 | 16,9 | **22,4** | 50,8 |
| 1 000 pages | 1,5 | 2,2 | 17,0 | **23,1** | 52,6 |
| Scan | 0,3 | 0,6 | 115,3 | **120,5** | 163,4 |
| Cinq langues | 0,3 | 6,3 | 14,1 | **23,3** | 54,6 |
| Formulaire | 1,1 | 3,2 | 15,2 | **22,0** | 37,1 |
| Plan complexe | 0,3 | **103,5** | 358,6 | **496** | 690,6 |

« Total » va du fichier fermé à la page 1 dessinée, puis refermée. Il est mesuré à part : ce n'est pas la somme exacte des colonnes.

- **Votre mesure 0.3.0 est confirmée** : 0,3 à 1,5 ms pour ouvrir.
- **Le travail reporté est maintenant connu** : 0,6 à 6 ms, et 104 ms pour le plan.
- Le tout premier usage de PDFium prend 2,1 ms, une seule fois.
- C perd environ 25 ms à chaque ouverture, avant de lire la première page.
- Pour le plan, PDFium reste devant, mais une demi-seconde se remarque.

## 7. Cycle de vie et mémoire

### Ce qui a été testé

Sur chaque émulateur, quatre fois de suite : 20 ouvertures et fermetures, tous les documents à la suite, 1 000 pages, 100
scans, 220 miniatures, 30 fermetures immédiates, puis réouverture et navigation. Ensuite, 2 640 miniatures sans affichage,
pour C et PDFium. A n'a pas de miniatures : il saute ces deux tests.

### Ce qui reste ouvert

| À la fin, émulateurs | A | C | PDFium |
| --- | --- | --- | --- |
| Fichiers PDF ouverts | 0 | 0 | 0 |
| Documents, champs, pages | Non accessible | Non accessible | **0, 0, 0** |
| Images encore en mémoire | Non mesuré ici | Non mesuré ici | **0 sur plus de 4 700** |
| Pages non affichées | 0 | 0 | 0 |
| Plantages | 0 | 0 | 0 |

### Sur le Huawei

Mémoire totale de l'application, en Mo.

| | A | C | PDFium |
| --- | --- | --- | --- |
| Au départ | 96 | 97 | 95 |
| Relevé le plus haut | **295** | 161 | 153 |
| Après 60 s de repos | 101 | 108 | 110 |
| PDF encore ouverts juste après une fermeture | **1 à 3** | 0 | 0 |
| PDF ouverts à la fin | 0 | 0 | 0 |

**Pourquoi la mémoire de PDFium monte et descend.** Juste après une fermeture, 0 à 7 images de page attendent encore d'être
effacées par Android. Chacune pèse environ 6,7 Mo, ce qui explique presque toute la variation.

| Images en attente | Mémoire native de PDFium, tous passages |
| --- | --- |
| 0 | 25 à 28 Mo |
| 2 | 40 à 42 Mo |
| 4 | 50 à 54 Mo |
| 7 | 72 à 73 Mo |

**Ce n'est pas une fuite :**

- Le nombre d'images en attente ne grandit pas d'un passage à l'autre, et revient plusieurs fois à 0.
- À la fin, **0 image sur 4 686** est gardée. Documents, champs et pages ouverts : 0 à chaque relevé.
- Sans affichage, 2 200 miniatures de plus ajoutent 0,2 Mo. C montre les mêmes montées et descentes.

**Amélioration à prévoir lors d'une intégration :** effacer chaque image dès la fermeture, sans attendre Android. Le relevé
le plus haut devrait baisser. Ce n'est pas encore essayé.

**A ferme ses PDF en retard.** Il rend tout après le repos, donc ce n'est pas une fuite non plus. Mais son pic est presque deux fois plus haut.

### La mémoire monte-t-elle, sur émulateurs ?

Oui, de façon semblable avec les trois moteurs. Mémoire totale de l'application en Mo, au départ puis à la fin :

| Émulateur | A | C | PDFium |
| --- | --- | --- | --- |
| Android 12 | 45 → 64 | 46 → 69 | 45 → 74 |
| Android 14 | 43 → 57 | 43 → 63 | 43 → 63 |
| Android 15 | 41 → 61 | 38 → 65 | 42 → 60 |

- **La plus grande partie arrive au premier passage**, puis environ 1 à 2 Mo par passage, pour A et C aussi. Cette hausse vient
  surtout de l'affichage, commun aux trois.
- **Preuve du côté de PDFium :** sans affichage, 2 200 miniatures de plus ne changent la mémoire native que de **moins de 0,1 Mo**.
- **Sur ordinateur, au kilo-octet près :** ouvrir et fermer 2 000 fois ne coûte rien. Dessiner fait grandir
  un petit cache qui se stabilise : 1 616 à 1 684 Ko pour le formulaire.
- Un détecteur d'erreurs mémoire n'a trouvé aucune erreur dans notre code.

**Conclusion : aucune fuite démontrée.** Sur Android 12, PDFium finit 5 Mo au-dessus de C, par paliers d'environ 5 Mo déjà
visibles pendant les passages. Je ne l'explique pas entièrement ; aucun objet n'est retenu.

Un compteur d'Android tombait à zéro sur Android 12, ce qui est impossible. Je l'ai remplacé par une mesure fiable
pour la seconde série ; il reste affiché à titre indicatif.

**À garder :** rouvrir le document toutes les 8 pages. Sans cela, PDFium conserve les pages lues (rapport 0.3.0).

## 8. Sécurité et maintenance

### Le risque

Un PDF piégé vise d'abord le moteur. Dans Chrome, PDFium est enfermé dans un processus protégé. **Dans Lectio, il
tournerait avec les droits de l'application**, donc avec accès aux documents de l'utilisateur.

Failles de PDFium corrigées en 2026, parmi d'autres :

| Faille | Corrigée dans Chrome |
| --- | --- |
| [CVE-2026-2648](https://bugzilla.redhat.com/show_bug.cgi?id=2440791) | 145 |
| [CVE-2026-4455](https://bugzilla.redhat.com/show_bug.cgi?id=2449392) | 146 |
| [CVE-2026-6361](https://bugzilla.redhat.com/show_bug.cgi?id=2458806) | 147 |
| [CVE-2026-11306](https://www.tenable.com/cve/CVE-2026-11306) | 149 |
| [CVE-2026-87585](https://bugzilla.redhat.com/show_bug.cgi?id=2530371) | 153 |
| [CVE-2026-147868](https://security-tracker.debian.org/tracker/CVE-2026-147868) | 159 |

La version 162 est postérieure à toutes. Je n'ai trouvé aucune faille publiée pour la 162, mais cela **ne prouve pas** qu'il n'y
en a pas.

### Responsabilités

| Tâche | Qui |
| --- | --- |
| Corriger PDFium | Google |
| Compiler pour Android | Le projet indépendant [pdfium-binaries](https://github.com/bblanchon/pdfium-binaries), sans garantie |
| Surveiller, tester et publier | **Nous** |
| Installer la mise à jour | L'utilisateur |

Je n'ai trouvé aucun engagement officiel de Google envers les applications qui intègrent PDFium.

### Procédure de mise à jour proposée

1. Vérifier chaque mois les annonces de Chrome, et sans attendre en cas de faille grave.
2. Prendre une version de PDFium issue d'une version stable de Chrome.
3. Changer le numéro et les quatre empreintes dans `get_pdfium.sh`. Un fichier différent est refusé.
4. Relancer les tests du labo et la comparaison des PDF.
5. Examiner chaque nouvel écart, puis essayer sur un téléphone.
6. Publier. Garder la version précédente pour revenir en arrière.

Objectif proposé : sept jours pour une faille grave.

### Dépendances et architectures

- **Bibliothèques Android requises :** trois seulement, présentes partout (`libc`, `libm`, `libdl`).
- **Code inclus :** environ vingt composants, dont FreeType, HarfBuzz, ICU et OpenJPEG. Leurs licences doivent
  être affichées dans l'application.
- **Sans JavaScript ni XFA**, ce qui réduit la surface d'attaque.

| Architecture | Taille | Ce qui est vérifié |
| --- | --- | --- |
| arm64-v8a | 6,7 Mo | Votre Huawei (0.3.0 et 0.3.1) |
| x86_64 | 7,1 Mo | Émulateurs Android 12, 14 et 15, dont pages mémoire de 16 Ko |
| x86, 32 bits | 6,5 Mo | Émulateur Android 11 : tous les contrôles réussis |
| **armeabi-v7a, 32 bits** | 4,5 Mo | Compilation Android réussie. Un moteur ARM 32 bits **pour Linux** donne 65 images identiques. **Aucun téléphone testé** |

Le 32 bits ARM est donc plausible, mais pas prouvé. Le moteur est compilé pour Android 6 et plus ; rien n'a été testé avant
Android 11.

## 9. Limites restantes

- Texte arabe perdu si sa police manque dans le PDF, sans remède connu à ce jour.
- Remède pour le russe et le polonais non essayé sur Android.
- Deux PDF de test bloquent PDFium plus de 120 s. Poppler aussi, pas MuPDF. La fonction de pause de PDFium ne les arrête pas.
- Six PDF abîmés sont refusés par PDFium et ouverts par MuPDF.
- Lignes, polygones et tampons sans apparence absents. Annotations des calques masqués affichées.
- Apparence périmée et case faussement cochée non détectées.
- Zoom, sélection de texte, recherche, saisie dans un champ et accessibilité non testés.
- Formulaires XFA non affichés ; calculs et scripts jamais exécutés.
- Impression simulée par une image, sans imprimante.
- PDF du corpus testés sur ordinateur, pas sur Android. Aucun document personnel essayé.
- Audit 0.3.1 passé une seule fois, sur un seul téléphone. Texte brut 0.3.0 non reçu.

## 10. Recommandation finale

**Intégration conditionnelle.** Ce n'est ni un feu vert, ni un refus.

- **Pourquoi pas un refus :** PDFium est le seul à respecter votre règle de fidélité sur Android 12, sans fuite ni plantage.
- **Pourquoi pas sans condition :** un PDF piège peut bloquer l'application, du texte peut disparaître sans avertissement, et la sécurité
  devient notre travail.

| Condition | À remplir |
| --- | --- |
| 1. Huawei : audit 0.3.1 sans plantage ni page manquante | **Remplie le 30 décembre 2026** |
| 2. PDFium dans un **processus séparé**, avec un délai maximal | Avant toute publication |
| 3. Polices fournies à PDFium, vérifiées sur Android ; avertissement si du texte reste illisible | Avant toute publication |
| 4. Avertissement quand un champ contient une valeur invisible | Avant toute publication |
| 5. Procédure de mise à jour acceptée, avec un responsable nommé | Avant l'intégration |
| 6. Choix pour les téléphones 32 bits : les exclure, ou en tester un | Avant toute publication |
| 7. Licences affichées, et essai du zoom avec vos vrais PDF | Avant toute publication |

Le processus séparé est la condition la plus importante : lui seul arrête un blocage et limite les dégâts d'une faille. Il
n'a **pas encore été essayé** ; son coût en temps et en mémoire est inconnu.

**Étape que je propose ensuite :** un dernier essai, toujours dans le labo, du processus séparé et des polices.
Si vous refusez ces conditions, C reste le repli, avec ses champs et annotations absents.

## 11. Risques qui resteraient même après validation

1. **Une faille inconnue** de PDFium peut être exploitée avant notre mise à jour.
2. **Un utilisateur qui ne met pas à jour** garde une version vulnérable.
3. **Le fournisseur des fichiers compilés** est indépendant : il peut s'arrêter ou être compromis. L'empreinte garantit que le
   fichier n'a pas changé, pas qu'il est sain.
4. **Une mise à jour peut changer un rendu** sans que nos tests le voient.
5. **Un PDF rare peut perdre du contenu** sans erreur, comme le fond en dégradé.
6. **Un PDF peut contenir une valeur différente de son image.** Aucun moteur ne sait laquelle est la bonne.
7. **Le texte arabe** reste le plus fragile quand le PDF est mal préparé.
8. **Un document très lourd** peut dépasser la mémoire d'un petit téléphone.
9. **D'autres marques de téléphone** peuvent réagir autrement : un seul modèle est testé.
10. **Une exigence future d'Android** peut imposer une nouvelle compilation, comme les pages mémoire de 16 Ko.

## 12. Test sur le Huawei

**Fait** avec le labo 0.3.1. Les quatre étapes sont complètes, et aucun nouveau test n'est nécessaire avec cette version.

## 13. Vérifications

- [Compilation 64 et 32 bits, et 36 groupes de tests](https://github.com/Masterservices/Lectio/actions/runs/52521847802) :
  tous réussis, dont les anciens tests 0.1 à 0.3.0.
- Quatorze de ces groupes concernent l'audit final, sur cinq configurations d'Android.
- Code C sur ordinateur : aucune erreur mémoire, rien de resté ouvert.
- Fichiers modifiés dans la production, dans A ou dans C : **0**, vérifié avec Git depuis la validation de L1 et le labo 0.2.0.
- Rapport, captures et données 0.3.0 : inchangés.
- Empreinte SHA-256 du labo 0.3.1 : `1d2401dc34f9295ba4e512f5c513f0259306a6f82637740c4b48165c8e8f0c25`.
- Mesures complètes : [`donnees-brutes`](audit-final-pdfium/donnees-brutes). La première série y est gardée, avec l'ancien
  compteur de mémoire.

**Arrêt ici.** PDFium ne sera pas intégré sans votre autorisation explicite.
