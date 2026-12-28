# Sauvegarde Android : conséquences et options

**Statut : décision du propriétaire attendue (Q-012). Rien n'a été modifié dans Lectio.**

## Ce qui se passe aujourd'hui

La sauvegarde est activée par défaut. D'après la
[documentation d'Android](https://developer.android.com/identity/data/autobackup) :

- Android copie les préférences, les bases de données et les fichiers privés vers le Google Drive de
  l'utilisateur.
- **La limite est de 25 Mo par application.** Au-delà, plus rien n'est envoyé tant que le total ne redescend
  pas. Quelques PDF suffisent à la dépasser.
- La copie est chiffrée de bout en bout si le téléphone a un code de verrouillage (Android 9 ou plus).
- Le transfert direct entre deux téléphones est un mécanisme distinct. Désactiver la sauvegarde ne
  l'empêche pas chez certains fabricants.

**Garder la sauvegarde activée ne protège donc pas une bibliothèque de PDF.** Pire, elle pourrait faire
perdre aussi la sauvegarde des préférences.

## Cas de Huawei

- Un Huawei sans services Google ne devrait pas bénéficier de la sauvegarde Google. Je ne l'ai pas testé.
- [Phone Clone](https://consumer.huawei.com/en/support/content/en-us15811849) peut transférer les données de
  certaines applications, avec des exceptions. Son comportement avec Lectio est inconnu.

## Conséquences selon l'option

| Situation | 1. Tout désactiver | 2. Tout garder | 3. Trier |
| --- | --- | --- | --- |
| PDF envoyés dans le cloud | Non | Oui, sous 25 Mo | Non |
| Titres et catégories dans le cloud | Non | Oui, sous 25 Mo | Non |
| Langue et réglages récupérés par Google | Non | Oui, sous 25 Mo | Oui |
| Nouveau téléphone, transfert direct | Selon le fabricant | Possible | Possible |
| Téléphone perdu ou cassé | Bibliothèque perdue | Perdue au-delà de 25 Mo | Bibliothèque perdue |
| Application désinstallée | Bibliothèque perdue | Perdue au-delà de 25 Mo | Bibliothèque perdue |

Dans tous les cas, les PDF d'origine choisis dans les dossiers du téléphone ne sont pas touchés. Il faut
alors les réimporter ; les titres modifiés, les catégories et les pages atteintes sont perdus.

## Recommandation

**Option 3 : trier.** Seuls les réglages vont dans le cloud ; le transfert direct entre téléphones reste
autorisé pour toute la bibliothèque. Elle demande un petit fichier de règles Android et un vrai test de
changement de téléphone.

Cette recommandation remplace l'option « tout désactiver » de la spécification : elle protège autant les
documents, avec moins de pertes.

Pour une vraie récupération, il faudrait plus tard une fonction « Exporter ma bibliothèque », où
l'utilisateur choisit lui-même la destination. Elle n'est pas prévue dans L2.
