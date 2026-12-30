# PDFium isolé (S) : correction des deux défauts et audit de la mémoire

Travail fait uniquement dans le laboratoire. P, C, A, le cœur PDFium commun, les réglages de rendu et Lectio n'ont pas changé. Les tests viennent d'**émulateurs Android 12 (API 31) et 14 (API 34)**, avec un paquet temporaire qui ne peut pas s'installer sur un Huawei. **Rien n'a été essayé sur votre téléphone.**

## En bref

| Question | Réponse |
|---|---|
| Pages blanches après la mort du processus | **Corrigé.** 80 morts au repos sur 80 récupérées, écran inchangé |
| Limite de temps avec un processus figé | **Corrigé.** Blocage vu en 5 à 10 s, processus terminé, page rétablie |
| PDF très gourmand en mémoire | **Protégé.** De 1,9 Go à 350 Mo environ, avec un message clair |
| Rendu | **Identique** à la 0.3.2 sur les 25 pages comparées |
| Fil principal | Jamais « ne répond pas ». Des pauses de plus de 0,5 s existent **au lancement**, avec C aussi |
| Tout est-il réussi ? | **Non.** La dernière série complète a eu 4 contrôles en échec : 1 réussi ensuite, 3 restants, expliqués en partie 5 |

![Avant et après](essai-pdfium-isole/correction/avant-apres.png)

*Émulateur Android 14. « Avant » : labo 0.3.2.*

---

## 1. Défaut 1 : pages blanches

**Reproduit sur la 0.3.2 :** après une mort au repos, 4 essais sur 6 donnaient des pages blanches avec « Erreur : PAGE ».

**Cause :** Android relançait un processus vide. L'application l'acceptait et croyait le document encore ouvert.

**Correction :** l'état du document appartient maintenant à **un seul** processus et disparaît avec lui. Un processus relancé par Android est refusé. L'application rouvre elle-même le document et redemande une fois la page interrompue.

| Scénario | Avant (0.3.2) | Après, API 31 | Après, API 34 |
|---|---|---|---|
| Mort pendant une lecture immobile | 4 échecs sur 6 | 8 sur 8 | 8 sur 8 |
| Mort pendant le dessin | page blanche jusqu'à ce qu'on y revienne | 6 sur 6 | 6 sur 6 |
| Mort pendant l'ouverture | non testé | 4 sur 5, puis 5 sur 5 (partie 5) | 5 sur 5, puis 5 sur 5 |
| 14 à 33 morts rapprochées | non testé ainsi | page ou message clair | page ou message clair |
| Morts répétées au repos | non testé | 3 redémarrages, puis attente | 3 redémarrages, puis attente |

*Chiffres de la dernière série.*

**Contre les boucles :** au plus 3 réouvertures par minute au repos et une seule nouvelle tentative par page. Ensuite, S affiche « Page N non affichée. Toucher pour réessayer. »

## 2. Défaut 2 : processus figé

**Reproduit sur la 0.3.2 :** le processus figé était toujours là après 50 s, et un autre document restait bloqué sur « Ouverture… ».

**Cause :** l'application demandait au processus de s'arrêter lui-même. Figé, il ne recevait rien.

**Correction :** l'application n'attend plus jamais *dans* un appel. Elle compte le temps elle-même et surveille des signes de vie. Sans signe pendant 5 s, ou après 10 s au total, elle libère le processus et **Android le tue**, sans rien lui demander.

| Blocage provoqué | Résultat sur API 31 et 34 |
|---|---|
| Pendant le dessin | 4 sur 4 et 4 sur 4. Vu en 5 s environ, page rétablie en 7 à 14 s |
| Pendant l'ouverture | 3 sur 3 et 3 sur 3. Document ouvert en 9 à 10 s |
| Au repos, sans toucher l'écran | 3 sur 3 et 3 sur 3. Rouvert en 5 à 10 s, écran inchangé |

La fin du processus a été vérifiée à chaque fois : son numéro disparaît, en 8 ms le plus souvent et 370 ms au pire.

---

## 3. Mémoire

**L'isolation seule ne protégeait pas.** Avec la 0.3.2, un PDF de 0,9 Mo faisait monter le processus à 1,9 Go, et il ne restait parfois que 185 Mo libres sur l'émulateur.

**Peut-on fixer un plafond ? Oui.** Android n'offre pas ce réglage. S compte donc la mémoire demandée par PDFium et refuse au-delà de **256 Mo**. PDFium n'est pas modifié. Une seconde barrière, au niveau du système, limite l'ensemble.

**Au plafond :** la page n'est pas affichée, un message l'explique, le processus est remplacé et les autres pages restent lisibles. Point important : à court de mémoire, PDFium peut dessiner une page **incomplète sans le signaler**. S refuse ces pages.

| Document (mémoire maximale du processus, toutes séries) | Avant | Après |
|---|---|---|
| Contenu très compressé, fichier de 0,9 Mo | 1 886 Mo, page blanche muette | 348 Mo, message clair |
| 3 millions de petits traits | 1 192 Mo, puis TIMEOUT | 419 Mo, message clair |
| 12 pages lentes | 239 Mo | 240 Mo, affiché |
| Image avec masque, 12 000 × 12 000 | non mesuré | 275 Mo, affiché |
| Image JPEG 2000, 9 000 × 9 000 | non mesuré | 198 Mo, affiché |
| Image 20 000 × 20 000 | non mesuré | 142 Mo, affiché |
| Page de 5 mètres de côté | non mesuré | 98 Mo, affiché |
| Page très haute | non mesuré | 125 Mo, affiché |
| 300 groupes transparents imbriqués | non mesuré | 98 Mo, affiché |
| Fichier de 400 Mo, 400 pages | non mesuré | 108 Mo, affiché |

Le même excès répété 4 fois de suite ne s'accumule pas.

**Le total dépasse 256 Mo**, car il comprend aussi le code, l'image de la page et ce que PDFium n'obtient pas par ces fonctions. **Le choix de 256 Mo reste à confirmer :** le document normal le plus lourd en demande 175. Un plafond de 128 Mo aurait refusé certains documents normaux.

---

## 4. Ce qui n'a pas changé

| Contrôle | Résultat |
|---|---|
| Écart de pixels entre P et S, 25 pages | mêmes valeurs qu'en 0.3.2, sur API 31 et 34 |
| Test complet du labo | 21 contrôles sur 21, sur API 31 et 34 |
| PDF piège sans fin | toujours arrêté à 10 s |
| Première page, S comparé à P dans la même série | +4 à +34 ms, contre −1 à +18 ms en 0.3.2 |

Les temps varient beaucoup d'une série à l'autre, **y compris pour P, qui n'a pas changé**. Je ne peux donc pas dire si S est devenu un peu plus lent. Seul votre Huawei pourrait trancher.

---

## 5. Tests exécutés, échecs compris

Cinq séries, dont deux complétées par un essai ciblé. Tous les journaux sont conservés.

| Série | Échecs | Cause | Suite |
|---|---|---|---|
| 1 | 12 groupes sur 16 | des pages peu remplies étaient comptées comme vides ; la mesure du fil principal n'était pas valable | contrôles refaits |
| 1 | relevé dans les journaux | **défaut de ma correction :** quitter un PDF sans fin bloquait le suivant pendant la 2e tentative | S corrigé, nouveau test |
| 1 | relevé à l'écran | « Erreur » restait affiché après une reprise réussie | S corrigé |
| 2 | morts rapprochées, API 31 et 34 | erreur de mon script, arrêté en cours de route | refait : réussi |
| 3 | blocage, API 31 : 3 sur 4 | **lacune de S :** un blocage au repos n'était vu qu'à la page suivante | S corrigé, nouveau test |
| 3 | fil principal, 2 fois sur API 34 | pauses de 550 et 654 ms au lancement | voir ci-dessous |
| 4 | figé au repos, API 31 et 34 | le contrôle attendait une étape devenue inutile ; la page était bien affichée | contrôle refait : réussi |
| 4 | relevé à l'écran | **défaut de ma correction :** le fond gris d'une page en reprise couvrait la page précédente | S corrigé, nouveau test |
| 5 | ouverture, API 31 : 4 sur 5 | le PDF de test, trop lent, a dépassé les 10 s ; S a affiché une erreur claire | refait sur le même paquet avec un PDF deux fois moins long : 5 sur 5 sur API 31 et 34. L'échec d'origine reste dans les journaux |
| 5 | fil principal, 3 fois | pauses de 550, 635 et 797 ms au lancement | **reste en échec** |

### Fil principal

Mon critère était : aucune pause de 0,5 s. **Il n'est pas toujours tenu.**

- 7 pauses dépassent 0,5 s dans les séries 2 à 5. **Toutes tombent dans les 3,3 premières secondes de l'application, avant tout incident.**
- L'une d'elles, 535 ms, vient du moteur Android C, sans PDFium.
- Sur 48 démarrages par moteur, S n'est pas plus lent que P ou C : ses médianes vont de 142 à 266 ms, celles de P de 193 à 334 ms, celles de C de 235 à 324 ms.
- Ensuite, y compris pendant les morts et les blocages, la plus longue pause relevée est de 461 ms.

J'en conclus que S n'en est pas la cause. Je n'ai pas cherché ce qui ralentit le lancement du labo.

---

## 6. Limites restantes

1. **Aucun essai sur Huawei**, ni sur un appareil 32 bits, ni sur Android 15 avec cette version.
2. Les morts et les blocages sont **provoqués**. Je ne connais aucun PDF qui fige réellement le processus.
3. S traite les demandes **une par une**. Pendant une page piège, les autres pages attendent, jusqu'à 20 s, car la page est essayée deux fois.
4. Après une page trop longue ou trop lourde, S fait une seconde tentative, qui échouera souvent aussi.
5. Un document normal qui demande plus de 10 s ou plus de 256 Mo n'est pas affiché.
6. Le plafond ne couvre que le processus isolé. L'application garde aussi une image par page, jusqu'à 35 Mo pour une page très haute.
7. Toutes les 5 s, une très courte vérification a lieu quand un document est à l'écran. Son effet sur la batterie n'a pas été mesuré.

---

## 7. Paquet temporaire et sauvegardes

- Le paquet est réservé aux émulateurs (processeur x86_64). Il n'a pas été installé ailleurs. Lectio PDF Lab 0.3.2 n'a été ni remplacé ni modifié.
- Il **existe encore** : je ne l'ai pas supprimé. Sans action, GitHub efface chaque exemplaire 7 jours après sa création.
- Résultats : [`essai-pdfium-isole/correction/journaux`](essai-pdfium-isole/correction/journaux), un dossier par série. Captures de la dernière série : [planche](essai-pdfium-isole/correction/captures-serie-5.jpg).
- Aucun rapport précédent n'a été modifié, aucune branche fusionnée, rien n'est intégré à Lectio.

## 8. Avis

Les deux défauts sont corrigés sur émulateur, et l'audit a ajouté une protection mémoire qui manquait. **S mérite à mon avis un nouvel essai sur votre Huawei**, surtout pour les temps et la mémoire réels. Ce n'est pas un avis favorable à l'intégration : elle demanderait vos résultats, puis une décision séparée.
