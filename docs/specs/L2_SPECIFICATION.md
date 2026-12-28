# Spécification technique de L2 : importation et bibliothèque

**Statut : proposition en cours de validation. Aucun code de L2 n'a été écrit dans Lectio.**

> **Mise à jour du 2026-12-28.** Décisions du propriétaire : extraction complète en L3, donc L2b n'est pas
> autorisé ; copie privée approuvée ; renommage, catégories et reprise approuvés ; permissions minimales.
> Le moteur PDF et la sauvegarde restent à décider. Le [rapport du prototype](../reports/L2_PDF_PROTOTYPE_REPORT.md)
> et la [note sur la sauvegarde](L2_BACKUP_OPTIONS.md) remplacent les recommandations des décisions 3 et 4.

Ce document décrit ce qui serait construit. Les choix marqués **[Décision]** attendent votre réponse
(section 13). Les points marqués **[À vérifier]** viennent de la lecture du code des bibliothèques, pas
d'un essai dans Lectio.

## 1. Objectif

Importer de vrais PDF, les conserver sur le téléphone, les retrouver après un redémarrage, les ouvrir et
les supprimer, sans perte silencieuse et sans envoi sur Internet.

## 2. Périmètre

### Inclus

- Importer un PDF avec le sélecteur de fichiers d'Android.
- Bibliothèque réelle : couverture, recherche, tri, filtres et suppression.
- Stockage local des fichiers et des informations.
- Ouvrir le PDF original, page par page, avec zoom.
- Messages d'erreur clairs dans les cinq langues, en clair et en sombre.
- Étude mesurée de l'extraction du texte, selon la décision 1.

### Exclu

- RSVP, ORP, mise en évidence des débuts de mots (L5, L6) et Sinusengine (L7).
- Reconnaissance de texte dans les PDF scannés (OCR), synchronisation et compte utilisateur.
- iPhone : le code partagé reste compatible, mais rien n'y sera annoncé comme fonctionnel.

### Point à trancher : l'extraction du texte

Votre demande place l'extraction dans L2. Le cahier des charges la place dans **L3**, avec la
reconstruction des paragraphes, des titres et des colonnes. Les deux ne coïncident pas, d'où la
décision 1. **[Décision]**

## 3. Étapes proposées

| Étape | Contenu | Fin de l'étape |
| --- | --- | --- |
| **L2a** | Import, stockage, bibliothèque, affichage du PDF original | APK de test et votre essai sur Huawei |
| **L2b** | Prototype d'extraction, séparé du produit, mesuré sur vos types de documents | Rapport comparatif et choix de la solution |

L2b ne commence qu'après votre accord sur L2a. L'extraction complète et structurée reste dans L3.

## 4. Parcours d'importation

1. L'utilisateur touche « Importer un PDF ». Le sélecteur d'Android s'ouvre, limité aux PDF.
2. S'il annule, rien ne change et aucun message d'erreur n'apparaît.
3. Lectio vérifie l'espace libre, puis copie le fichier dans une zone temporaire privée.
4. Il vérifie que le fichier commence comme un PDF, puis calcule son empreinte SHA-256.
5. Si l'empreinte existe déjà, il supprime la copie et propose d'ouvrir le document existant.
6. Il crée l'image de la première page. C'est aussi le test d'ouverture : un PDF illisible ou protégé est
   refusé avec un message.
7. Il déplace le fichier à sa place définitive, puis enregistre la fiche dans la base.
8. Le document apparaît dans la bibliothèque.

Pendant l'import, l'interface reste utilisable et indique l'étape en cours. Un seul import à la fois.

**Interruption.** Un document n'est visible qu'après l'étape 7. Au démarrage, Lectio supprime les copies
temporaires et les fichiers sans fiche. Une fiche dont le fichier manque reste visible, avec un message et
la possibilité de réimporter ou de retirer le document : elle n'est jamais effacée en silence.

## 5. Stockage local

```text
Zone privée de l'application
├── documents/<id>/original.pdf   copie exacte, jamais modifiée
├── documents/<id>/cover.jpg      image de la première page
├── import/                       temporaire, vidé au démarrage
└── lectio.db                     fiches des documents (SQLite)
```

- Les PDF ne vont pas dans la base : elle reste petite et rapide.
- Copie privée ou lien vers le fichier d'origine : voir la décision 2. **[Décision]**
- Le fichier choisi par l'utilisateur, dans ses dossiers, n'est jamais modifié ni supprimé.

### Base de données, version 1

```sql
CREATE TABLE documents (
  id             TEXT PRIMARY KEY NOT NULL,
  title          TEXT NOT NULL,
  author         TEXT,
  category       TEXT,
  original_name  TEXT NOT NULL,
  size_bytes     INTEGER NOT NULL CHECK (size_bytes > 0),
  sha256         TEXT NOT NULL UNIQUE,
  page_count     INTEGER CHECK (page_count > 0),
  has_cover      INTEGER NOT NULL DEFAULT 0 CHECK (has_cover IN (0, 1)),
  added_at       INTEGER NOT NULL,
  last_opened_at INTEGER,
  last_page      INTEGER CHECK (last_page >= 1)
) STRICT;
CREATE INDEX documents_recent ON documents (last_opened_at DESC);
PRAGMA user_version = 1;
```

- Ce schéma a été exécuté dans SQLite 3.55 sur ordinateur : il est valide et refuse les doublons. Il n'a
  pas été essayé sur Android.
- `UNIQUE` sur l'empreinte garantit l'absence de doublon, même en cas d'import simultané.
- Chaque évolution passe par une migration numérotée, dans une transaction. Si une migration échoue,
  l'ancienne base reste intacte et l'erreur est affichée.
- Le titre vient du nom du fichier, sans `.pdf`. L'auteur reste vide : il n'est jamais inventé.
- Les préférences de L1 restent dans leur stockage actuel.

### Suppression

Après confirmation, Lectio retire la fiche, puis les fichiers. Si un fichier ne peut pas être supprimé, il
est repris au prochain démarrage. Le message précise que le PDF d'origine reste sur le téléphone.

## 6. Bibliothèque

- Les écrans validés en L1 sont conservés ; seule la source des données change.
- Les documents d'exemple restent dans les versions de test et ne se mélangent pas aux vrais documents.
- Suppression par un bouton « Plus d'options » sur chaque document, utilisable avec TalkBack.
- Renommage, catégories et reprise à la dernière page : voir la décision 5. **[Décision]**
- La progression affichée signifie « page atteinte », pas « texte réellement lu ». Le libellé devra le
  dire clairement.

## 7. Affichage du PDF original

- Pages affichées avec le moteur PDF intégré à Android, sans service Google.
- Zoom, défilement, numéro de page et retour à la dernière page vue si la décision 5 l'accepte.
- Les réglages de texte de L1 (taille, interligne) ne s'appliquent pas à une page PDF, qui est une image.
  Ils sont donc masqués ici et reviennent avec le texte extrait.
- Bibliothèques : voir la décision 3. **[Décision]**

## 8. Permissions Android

**L'import n'a besoin d'aucune permission de stockage.** Le sélecteur d'Android donne accès uniquement au
fichier choisi.

| Permission présente dans le projet généré | Utile à L2 ? | Proposition |
| --- | --- | --- |
| `READ_EXTERNAL_STORAGE` (jusqu'à Android 12) | Non | Retirer |
| `WRITE_EXTERNAL_STORAGE` (jusqu'à Android 12) | Non | Retirer |
| `SYSTEM_ALERT_WINDOW` | Non, outil de développement | Retirer des versions publiées |
| `VIBRATE` | Non | Conserver pour l'instant |
| `INTERNET` | Non, sauf développement | Conserver en L2 ; à réexaminer en L8 |

**Sauvegarde Android.** Elle est aujourd'hui activée. Avec de vrais documents, Android pourrait copier des
PDF privés vers le compte cloud de l'utilisateur. Voir la décision 4. **[Décision]**

**Chiffrement.** Pas de chiffrement supplémentaire en L2 : la zone privée d'Android isole déjà les fichiers
des autres applications. Il pourra être ajouté si le besoin est confirmé.

## 9. Extraction du texte (L2b)

But : choisir avec des mesures, pas construire la version finale.

| Solution | Positions du texte | Avantages | Inconvénients |
| --- | --- | --- | --- |
| **A. PDF.js dans une vue web cachée** | Oui | Même code sur Android et iPhone | Environ 1,8 Mo de code ; dépend de la version de WebView du Huawei ; vitesse inconnue |
| **B. Module natif Lectio** | Possible | Potentiellement plus rapide | Deux versions à maintenir |
| **C. `expo-pdf-text-extract` 1.1.0** | Non | Simple ; gère les mots de passe | Colonnes et titres difficiles à retrouver |

Mesures prévues sur le Huawei : temps par page, mémoire, ordre de lecture, taux de caractères corrects.

Documents d'essai : cinq langues, une et deux colonnes, notes, tableaux, scan sans texte, 500 pages.
L'arabe est prioritaire : certains PDF stockent ses lettres dans l'ordre visuel ou sous des formes
spéciales. Un document sans texte est signalé comme probablement scanné, jamais présenté comme vide.

Je recommande d'essayer A en premier (Q-005), avec C comme point de comparaison.

## 10. Gestion des erreurs

Chaque erreur a un code interne, un message dans les cinq langues et une action. Aucune n'est ignorée, et
le nom ou le contenu des documents n'est pas écrit dans les journaux.

| Code | Situation | Ce que voit l'utilisateur |
| --- | --- | --- |
| `cancelled` | Sélection annulée | Rien |
| `source_unreadable` | Fichier déplacé, accès refusé, cloud hors ligne | Impossible de lire ce fichier. Réessayer |
| `no_space` | Espace insuffisant | Espace nécessaire et espace disponible |
| `empty_file` | Fichier vide | Ce fichier est vide |
| `not_pdf` | Autre format renommé en `.pdf` | Ce fichier n'est pas un PDF |
| `damaged_pdf` | PDF incomplet ou illisible | Ce PDF semble endommagé |
| `password_pdf` | PDF protégé ou protection non prise en charge | Les PDF protégés ne sont pas encore pris en charge |
| `duplicate` | Même contenu déjà importé | Déjà dans la bibliothèque. Ouvrir |
| `out_of_memory` | Page trop lourde à dessiner | Import conservé, couverture typographique |
| `file_missing` | Copie privée disparue | Fichier introuvable. Réimporter ou retirer |
| `storage_failed` | Base ou écriture en échec | L'opération a échoué ; rien n'a été ajouté |

## 11. Performances

Ces valeurs sont des **objectifs proposés**, pas des mesures. Elles seront vérifiées sur votre Huawei.

| Situation | Objectif |
| --- | --- |
| Interface pendant un import | Aucun blocage visible de plus de 100 ms |
| Import d'un PDF de 50 Mo déjà sur le téléphone | Moins de 5 s |
| Affichage de la bibliothèque avec 500 documents | Moins de 1 s |
| Ouverture d'un PDF de 1 000 pages, première page visible | Moins de 2 s |
| Mémoire | Pas de hausse continue en parcourant 200 pages |

Moyens : copie et empreinte en arrière-plan par blocs, jamais le PDF entier en mémoire JavaScript ;
couvertures réduites à environ 480 pixels de large ; liste qui ne crée que les cartes visibles ; seules
quelques pages dessinées à la fois.

Pas de taille maximale arbitraire : la limite est l'espace libre, avec 50 Mo de marge.

## 12. Organisation du code et tests

```text
src/types/document.ts            étendu
src/storage/database/            ouverture, migrations, requêtes
src/storage/files/               copie, empreinte, suppression, nettoyage
src/integrations/pdf/            couverture et affichage, derrière une interface Lectio
src/features/documents/          import, état de la bibliothèque, erreurs
src/features/reader/             ajout de l'affichage du PDF original
```

Les écrans ne connaissent ni SQLite ni les bibliothèques PDF. On peut donc les remplacer ou les simuler dans
les tests.

### Tests prévus

- **Automatisés :** chaque erreur de la section 10, chaque étape interrompue, doublons, migrations,
  suppression, noms de fichiers en arabe, russe et allemand, messages dans les cinq langues.
- **Émulateur Android :** import réel par le sélecteur, redémarrage, fermeture forcée pendant l'import,
  stockage presque plein, 500 documents, thèmes, arabe, grand texte, paysage.
- **Non-régression :** tous les contrôles Android de L1, dont les 66 du lecteur.
- **Huawei, par vous :** import depuis les fichiers et le cloud, gros PDF, redémarrage du téléphone.

Les PDF de test seront créés pour le projet. Aucun de vos documents n'ira dans le dépôt, qui est public.

### Critères d'acceptation

| Critère du cahier des charges | Preuve demandée |
| --- | --- |
| Un PDF valide peut être importé | Émulateur et Huawei |
| Un fichier invalide est géré | Un test par code d'erreur |
| Un document peut être rouvert | Après fermeture complète de l'application |
| La bibliothèque est conservée | Après redémarrage et mise à jour de l'APK |
| L1 fonctionne toujours | Tous les contrôles de L1 |

## 13. Décisions demandées

### Décision 1 : où placer l'extraction du texte ? (Q-010)

- **A. En deux étapes (recommandé).** L2a livre la bibliothèque ; L2b mesure les solutions d'extraction ; L3
  construit la version structurée. Vous testez plus tôt et le choix repose sur des mesures.
- **B. Extraction complète dans L2.** Tout arrive ensemble, mais L2 absorbe L3 et devient bien plus long et
  risqué.
- **C. Aucune extraction dans L2.** Conforme au cahier des charges ; le risque principal est découvert plus
  tard.

### Décision 2 : copier les PDF importés ? (Q-006)

- **A. Une copie privée (recommandé).** Le document reste lisible si l'original est déplacé ou supprimé. Il
  occupe de la place une seconde fois.
- **B. Un simple lien.** Économise l'espace, mais l'accès peut disparaître, surtout pour un fichier du cloud.

### Décision 3 : quelles bibliothèques PDF ? (Q-011)

- **A. `react-native-pdf-renderer` 3.2.0 et `react-native-pdf-thumbnail` 2.0.0 (recommandé).** Licence MIT,
  moteur intégré à Android, erreurs « mot de passe » et « invalide » distinguées. Chacune n'a qu'un seul
  responsable, d'où l'interface Lectio qui permet de les remplacer. **[À vérifier]** compilation avec
  React Native 0.88 et essai sur Huawei, avant tout autre développement.
- **B. `react-native-pdf` 7.0.5.** Plus de fonctions, mais trois bibliothèques Android supplémentaires et
  `react-native-blob-util`.
- **C. Module natif écrit pour Lectio.** Contrôle total, mais plus de code à maintenir.

Pour les fichiers, `expo-file-system` suffit : il est déjà présent avec Expo, ouvre le sélecteur, copie et
calcule l'empreinte en arrière-plan. `expo-document-picker` et `expo-crypto`, prévus en L0, deviennent
inutiles. **[À vérifier]** ce sélecteur conserve un droit d'accès par fichier choisi ; s'il pose problème sur
Huawei, `expo-document-picker` sans copie automatique est la solution de repli.

### Décision 4 : permissions et sauvegarde ? (Q-012)

- **A. Retirer les trois permissions inutiles et désactiver la sauvegarde Android (recommandé).** Le plus
  confidentiel. Les préférences et la bibliothèque ne suivent pas lors d'un changement de téléphone ;
  certains fabricants peuvent malgré tout les transférer directement.
- **B. Retirer les permissions, sauvegarder seulement les préférences.** Plus pratique, mais demande une
  configuration Android supplémentaire à tester.
- **C. Tout laisser.** Des PDF privés pourraient être copiés dans le cloud.

### Décision 5 : quelles fonctions de bibliothèque ? (Q-013)

- **A. Renommer, donner une catégorie, reprendre à la dernière page vue (recommandé).** Les filtres et la
  progression de L1 deviennent utiles avec de vrais documents.
- **B. Strict minimum du cahier des charges.** Importer, ouvrir, supprimer. Le filtre par catégorie et la
  progression resteraient vides.

### Choix par défaut, sauf avis contraire

- Un PDF à la fois ; un doublon ouvre le document existant.
- Les PDF protégés par mot de passe sont refusés avec un message clair.
- « Ouvrir avec Lectio » depuis une autre application : reporté après L2.
- Pas de chiffrement supplémentaire ni de taille maximale fixe.

## 14. Risques

| Risque | Réponse |
| --- | --- |
| Une bibliothèque PDF ne compile pas ou se comporte mal sur Huawei | Essai technique avant tout le reste, solution de repli prévue |
| Fermeture de l'application pendant un import | Copie temporaire, enregistrement en dernier, nettoyage au démarrage |
| PDF malveillant ou très lourd | Zone privée, une image à la fois ; une fermeture par Android reste possible et sera testée |
| Texte arabe mal extrait | Mesuré en L2b avant de choisir |
| Dépôt public | Aucun PDF personnel ou protégé par des droits dans le dépôt |

## 15. Conditions pour commencer

1. Votre réponse aux cinq décisions.
2. Votre autorisation explicite de commencer L2a.

La première tâche serait un essai technique des bibliothèques dans un APK séparé. S'il échoue, le
développement s'arrête et je vous présente les alternatives.
