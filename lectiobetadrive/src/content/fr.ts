import type { Content } from './types';

export const content: Content = {
  demo: {
    title: 'Neurosciences — Introduction',
    text: `
# 1. Les bases du cerveau
## 1.1 Structure générale
Votre cerveau pèse environ 1,4 kilogramme, à peu près le poids d’un gros melon. Il ne représente que 2 % de votre corps, mais il consomme près de 20 % de votre énergie au repos.
Sa surface plissée s’appelle le cortex. Déplié, il couvrirait à peu près une grande page de journal. Ces plis ne sont pas un défaut : ils permettent de loger beaucoup de surface dans un petit crâne.
Sous le cortex se trouvent des régions plus anciennes. Le cervelet coordonne les gestes. Le tronc cérébral règle la respiration et le rythme du cœur, sans jamais vous demander votre avis.
## 1.2 Les neurones
Le cerveau humain contient environ 86 milliards de neurones. Chacun ressemble à un arbre : des branches, les dendrites, reçoivent les messages ; un tronc, l’axone, les transmet plus loin.
Un neurone parle en impulsions électriques. Chaque impulsion dure à peine un millième de seconde. Ce n’est pas sa force qui porte le message, mais son rythme : quelques impulsions par seconde pour un murmure, plusieurs centaines pour un cri.
L’électromagnétisme est une branche fondamentale de la physique qui étudie les interactions entre les charges électriques et les champs magnétiques. C’est lui qui permet d’écouter les neurones de l’extérieur : l’activité de millions de cellules crée un champ très faible, que des capteurs posés autour de la tête savent mesurer.
## 1.3 Les synapses
Deux neurones ne se touchent presque jamais. Entre eux reste un espace minuscule, la synapse, des milliers de fois plus fin qu’un cheveu.
Pour le franchir, le message change de nature. L’impulsion électrique libère des molécules, les neurotransmetteurs, qui traversent l’espace et réveillent le neurone suivant.
Un seul neurone peut former des milliers de synapses. On en compte sans doute plus de cent mille milliards au total.
# 2. Le fonctionnement
## 2.1 La transmission de l’information
Les cellules produisent de l’énergie grâce aux mitochondries. Les neurones en consomment beaucoup, car ils doivent se recharger après chaque message.
Tous les câbles ne vont pas à la même vitesse. Un axone nu transmet à un mètre par seconde environ, l’allure d’un promeneur. Un axone gainé de myéline peut dépasser cent mètres par seconde, soit 360 km/h.
Pendant que vous lisez cette phrase, l’image du mot part de vos yeux, gagne l’arrière de la tête, puis rejoint les régions du langage. Le trajet entier prend une fraction de seconde.
## 2.2 Plasticité cérébrale
Votre cerveau n’est pas gravé dans le marbre. Chaque apprentissage modifie la force de certaines connexions : celles qui servent souvent se renforcent, les autres s’affaiblissent. C’est la plasticité.
À Londres, les chauffeurs de taxi devaient mémoriser des milliers de rues. En étudiant leur cerveau, des chercheurs ont observé qu’une partie de l’hippocampe, une région liée à l’orientation, était plus développée que chez d’autres personnes.
Cette souplesse ne disparaît pas avec l’âge. Elle ralentit, mais un adulte peut apprendre une langue, un instrument ou une nouvelle façon de lire.
## 2.3 Mémoire et apprentissage
Relire donne l’impression de savoir. Se tester fait vraiment apprendre. Cet écart, très étudié, s’appelle l’effet de test.
La mémoire aime aussi les intervalles. Quatre séances de quinze minutes réparties sur une semaine laissent souvent plus de traces qu’une heure d’un seul bloc.
Enfin, le sommeil fait le tri. Pendant la nuit, le cerveau rejoue une partie de ce qu’il a vécu et consolide les souvenirs utiles.
# 3. Applications
## 3.1 Intelligence artificielle
Les réseaux de neurones artificiels s’inspirent de loin du cerveau. Ils relient des unités de calcul simples et ajustent la force de leurs connexions à partir d’exemples.
La ressemblance s’arrête vite. Un cerveau apprend avec peu d’exemples et fonctionne avec une vingtaine de watts, la puissance d’une petite ampoule. Les grands modèles informatiques demandent beaucoup plus d’exemples et d’énergie.
## 3.2 Médecine moderne
Comprendre les circuits du cerveau permet déjà de soigner. Dans la maladie de Parkinson, de fines électrodes implantées en profondeur peuvent réduire les tremblements.
Un implant cochléaire transforme les sons en signaux électriques et les transmet directement au nerf auditif. Des personnes sourdes peuvent ainsi percevoir la parole.
D’autres dispositifs, encore expérimentaux, traduisent l’activité du cerveau en mouvements d’un bras robotisé ou en mots sur un écran. La lecture, cette fois, se fait dans l’autre sens.`,
  },
  test: {
    title: 'La lecture silencieuse',
    text: `
Pendant longtemps, lire voulait dire lire à voix haute. Dans les bibliothèques antiques, on murmurait, on articulait chaque mot, ou l’on se faisait faire la lecture. À la fin du IVe siècle, Augustin rend visite à Ambroise, l’évêque de Milan, et reste frappé : ses yeux parcourent la page, mais sa voix et sa langue se taisent.
Les textes de l’époque n’aidaient pas. Les mots y étaient souvent écrits sans espaces, collés les uns aux autres. Il fallait les prononcer pour les séparer. À partir du VIIe siècle, des moines irlandais prennent l’habitude de laisser un blanc entre les mots. Le changement paraît minuscule. Il est immense : l’œil peut désormais reconnaître un mot d’un seul coup.
Peu à peu, la lecture devient intime. On lit seul, plus vite, parfois en secret. Les bibliothèques exigent le silence, et les lecteurs commencent à annoter leurs livres.
Aujourd’hui, un adulte qui lit en silence de l’anglais, la langue la plus étudiée, avance d’environ 240 mots par minute, bien plus vite qu’à voix haute. Mais ce chiffre varie beaucoup selon le texte, la fatigue et l’envie. La bonne vitesse est celle où l’histoire reste claire.`,
    questions: [
      { ask: "Qu’est-ce qui étonne Augustin chez Ambroise ?", right: 'Il lit sans parler', wrong: ['Il lit debout', 'Il lit très lentement'] },
      { ask: 'Pourquoi fallait-il prononcer les textes anciens ?', right: "Les mots n’étaient pas séparés", wrong: ["L’encre s’effaçait", 'La langue était oubliée'] },
      { ask: 'Qui commence à laisser un blanc entre les mots ?', right: 'Des moines irlandais', wrong: ['Des imprimeurs vénitiens', 'Des philosophes grecs'] },
      { ask: 'Quelle est la bonne vitesse, selon le texte ?', right: "Celle où l’histoire reste claire", wrong: ['La plus rapide possible', 'Celle de la voix haute'] },
    ],
  },
  hero: ['Vos', 'livres,', 'à la', 'vitesse', 'de votre', 'regard.'],
};
