# Rapport de validation utilisateur : L1

## 1. Statut

**VALIDÉ — tests physiques Huawei réussis**

- **Validé par :** le propriétaire du projet
- **Date d'enregistrement :** 2026-12-28
- **Portée :** L1 sur Android. L'iPhone est exclu (D-021).

## 2. Ce que le propriétaire a déclaré

- L1 est officiellement validé après installation et tests sur son véritable téléphone Huawei Android.
- Tous les tests demandés ont été vérifiés et sont satisfaisants.

Ces résultats sont rapportés par le propriétaire. L'environnement de développement n'a pas accès au
téléphone et ne les a ni exécutés ni observés.

## 3. Tests demandés sur le téléphone

Liste demandée avec la dernière version. Résultat global déclaré : **satisfaisant**. Aucun résultat
détaillé, test par test, n'a été transmis.

1. Lire toutes les pages en français, puis en arabe.
2. Essayer la plus grande taille de texte, en clair et en sombre.
3. Tourner le téléphone et vérifier que les boutons restent accessibles.
4. Changer de page, puis de langue, puis ouvrir un autre livre.
5. Vérifier le libellé traduit dans Paramètres.

## 4. Version présentée pour ce test

| Élément | Valeur |
| --- | --- |
| Code de l'application | `2fa6beb` ; aucun fichier de l'application n'a changé depuis |
| Fichier | [`lectio-preview-apk`](https://github.com/Masterservices/Lectio/actions/runs/52337424087), disponible jusqu'au 2027-01-11 |
| SHA-256 de l'APK | `0d144f9a894480dd7cbed8a6c60a6bf427900d628af73f048d68c9729f32e2f1` |

## 5. Qui a vérifié quoi

| Vérification | Par | Résultat |
| --- | --- | --- |
| Téléphone Huawei | Propriétaire | Satisfaisant (déclaré) |
| Émulateur Android 14 : général | Contrôle automatique | 119 sur 119 |
| Émulateur Android 14 : mise en page du lecteur | Contrôle automatique | 66 sur 66 |
| Émulateur Android 14 : page, langue et document | Contrôle automatique | 14 sur 14 |
| Types, règles de code, tests automatisés | Contrôle automatique | Réussis, 108 tests sur 108 |

Historique du téléphone : le premier essai avait révélé un texte coupé des deux côtés. Le défaut, puis
un plantage trouvé pendant l'analyse, ont été corrigés avant cette validation. Voir le
[rapport de correction](L1_READER_FIX_REPORT.md).

## 6. Informations non transmises

- Modèle exact (« Nova i11 » a été indiqué), version d'Android ou d'EMUI et type de navigation. L'essai PDF du
  même jour a ensuite indiqué HUAWEI MAO-LX9N, Android 12, système 14.2.0.168.
- Résultats détaillés pour TalkBack, les tablettes, la vitesse et la batterie.

## 7. Limites connues qui restent ouvertes

- **iPhone :** ni compilé ni testé.
- **Paysage avec barre de navigation latérale :** non vérifié automatiquement. Les barres du lecteur ne
  réservent pas de place sur les côtés.
- **Très grand texte :** un mot long peut être coupé entre deux lignes.
- **Traductions :** pas de relecture par des locuteurs natifs signalée (Q-007).
- **Dépôt GitHub :** toujours public (Q-004).

## 8. Suite

L2 n'est pas commencé et demande une autorisation séparée. Voir la
[spécification de L2](../specs/L2_SPECIFICATION.md).

## 9. Contrôle de cohérence de L1

| Point contrôlé | Résultat |
| --- | --- |
| Commits cités dans les documents | Tous existent |
| Liens internes des documents | Tous valides |
| Code de l'application depuis `2fa6beb` | Aucun changement |
| CI | Réussie sur chaque dernier commit poussé de L1. `325fe6f` et `5a2b1d8`, poussés avec un commit suivant, n'ont pas eu leur propre passage |
| Contrôles Android en échec dans l'historique | Conservés et expliqués dans les rapports ; le dernier passage est réussi |
| Milestones GitHub | Aucun n'existe ; le suivi se fait dans `docs/ROADMAP_STATUS.md` |

Corrigé à cette occasion : les anciens rapports indiquaient encore L1 en attente. Leur texte d'origine est
conservé, avec le statut final ajouté en tête. Le README et l'architecture décrivaient un état dépassé.
