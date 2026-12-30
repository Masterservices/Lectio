import type { BookContent, Direction, TextLanguage } from './types';

/**
 * Words that open a phrase: articles, prepositions, conjunctions, pronouns, auxiliaries. They
 * serve twice: to recognise the language of a book, and to cut sentences where a phrase begins.
 */
const words = (list: string) => new Set(list.replace(/[\u064B-\u0652]/g, '').trim().split(/\s+/));

const openers: Record<Exclude<TextLanguage, 'other'>, Set<string>> = {
  fr: words(`
    à au aux de du des en dans par pour sur sous sans avec vers chez entre contre depuis pendant
    avant après devant derrière selon malgré parmi jusque grâce dès hors outre sauf envers voici voilà
    et ou mais donc or ni car que qui quoi dont où lorsque quand si comme puisque quoique afin tandis
    parce le la les un une ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur
    leurs je tu il elle on nous vous ils elles ne se me te y chaque plusieurs quelques quelque aucun aucune
    près autour lors vis-à-vis via pas
    est sont était étaient a ont avait avaient sera seront fut furent`),
  en: words(`
    the a an of to in on at by for from with without into onto over under through between among against
    during before after about across behind beyond within upon toward towards
    beneath below above near like unlike despite per via and or but nor so yet that
    which who whom whose where when while if because although though as than since until unless
    i you he she it we they my your his her its our their this these those some any each every no
    is are was were be been being has have had do does did will would can could may might shall should must
    there not`),
  de: words(`
    der die das den dem des ein eine einen einem einer eines kein keine keinen und oder aber denn sondern
    dass weil wenn als ob obwohl während bevor nachdem damit in im ins an am ans auf aus bei beim mit nach
    von vom zu zum zur für durch gegen ohne um über unter vor hinter neben zwischen seit trotz wegen bis
    ich du er sie es wir wie was wer wo dieser diese dieses diesen diesem jeder jede jedes jeden jedem
    mein meine meinen meinem meiner meines dein deine deinen sein seine seinen seinem seiner seines
    ihr ihre ihren ihrem ihrer ihres unser unsere unseren unserer man mithilfe dank anhand
    ist sind war waren hat haben hatte hatten wird werden wurde wurden kann können nicht`),
  ru: words(`
    и а но или да что чтобы как когда если хотя потому поэтому который которая которое которые которого
    которой которых которым в во на с со к ко у о об обо от до из за по под над при про для без через
    между перед после около среди вокруг ради благодаря я ты он она оно мы вы они его её их ему ей им нам вам
    мой моя моё мои моего моей моих твой твоя наш наша наше наши нашего нашей наших ваш ваша ваше ваши вашего
    вашей ваших свой своя своё свои своего своей своих этот эта это эти этого этой этих этом том тот та те того
    той тех не ни где куда чем лишь даже так ведь был была было были есть`),
  ar: words(`
    في من إلى على عن مع بين تحت فوق أمام خلف بعد قبل عند حتى منذ خلال حول دون ضد نحو لدى عبر أن إن أنّ إنّ
    لكن لكنّ لأن لأنّ الذي التي الذين اللواتي ما لا لم لن قد هو هي هم هن نحن أنا أنت هذا هذه ذلك تلك هؤلاء كل بعض
    أي ثم أو أم بل إذا لو كما حيث عندما بينما كان كانت يكون تكون ليس ليست غير وقد وهو وهي ولا وفي ومن وعلى
    أثناء سوى قرابة نحو داخل خارج لكنه لكنها لأنه لأنها أنه أنها إنه إنها فهو فهي أما بضع عدة`),
};

/** Close neighbours of French, English and German, only to avoid mistaking one for the other. */
const neighbours = [
  words('de la que el en y a los se del las un por con no una su para es al lo como más o pero sus le muy'),
  words('di che e il la un a per in non una mi si ho lo ma ha le con ti se da è i del della sono gli nel'),
  words('de a o que e do da em um para é com não uma os no se na por mais as dos como mas foi ao ele das'),
  words('de het een en van ik te dat die in je is niet zijn op aan met als voor had er maar om hem dan zou'),
  words('och i att det som en på är av för med den till inte om ett men var sig så han hon jag'),
  words('ve bir bu da de için ile çok ne gibi daha o ama olarak ben sonra kadar var her mi'),
  words('i w nie na się że z do to jest o jak ale po co tak za od czy dla ten przez'),
];

/** Degree words lean on the next one: "plus anciennes", "more than" must stay together. */
const degrees: Record<Exclude<TextLanguage, 'other'>, Set<string>> = {
  fr: words(`plus moins très aussi si trop assez presque bien tout toute tous toutes environ peu même`),
  en: words(`more most very less so too quite rather almost about only much far`),
  de: words(`sehr mehr so zu noch ganz fast etwa besonders weit viel`),
  ru: words(`более менее очень самый самая самое самые почти примерно около гораздо слишком больше меньше`),
  ar: words(`أكثر أقل أشد نحو`),
};

/** So do numbers written as words, with what they count. */
const numbers: Record<Exclude<TextLanguage, 'other'>, Set<string>> = {
  fr: words(`cent mille million millions milliard milliards deux trois quatre cinq six sept huit neuf dix
    onze douze quinze vingt trente quarante cinquante soixante`),
  en: words(`hundred thousand thousands million billion trillion two three four five six seven eight nine ten
    eleven twelve fifteen twenty thirty forty fifty sixty`),
  de: words(`hundert tausend tausende millionen milliarden billionen zwei drei vier fünf sechs sieben acht
    neun zehn zwanzig dreißig`),
  ru: words(`сто тысяча тысячи тысяч миллион миллиона миллионов миллиард миллиарда миллиардов два две три
    четыре пять шесть семь восемь девять десять`),
  ar: words(`مئة مئات ألف آلاف مليون ملايين مليار مليارات`),
};

/** Set phrases of small words, which mean nothing once cut: "à peu | près". */
const setPhrases: Partial<Record<TextLanguage, string[]>> = {
  fr: ['à peu près', 'tout à fait', 'tout à coup', 'tout de suite', 'peu à peu'],
  en: ['more or less', 'as well as', 'no longer'],
  de: ['nach und nach', 'so gut wie', 'ab und zu'],
  ru: ['то есть', 'потому что', 'так как', 'до сих пор', 'друг друга'],
};

/** Number of words of the set phrase that begins the list, or 0. */
export function setPhraseLength(following: readonly string[], language: TextLanguage): number {
  const first = `${bareWord(following[0] ?? '')} `;
  const possible = setPhrases[language]?.filter((known) => known.startsWith(first));
  if (!possible?.length) return 0;
  const text = `${following.map(bareWord).join(' ')} `;
  const phrase = possible.find((known) => text.startsWith(`${known} `));
  return phrase ? phrase.split(' ').length : 0;
}

/** Small words that lean on the word before them and never open a phrase. */
const enclitics = words('же бы ли ль ж б');

/** Elided French forms: the letter before the apostrophe opens the phrase. */
const elision = /^(?:l|d|j|n|s|m|t|c|qu|jusqu|lorsqu|puisqu|quoiqu|quelqu)['’]/;

/** Arabic vowel signs are optional in writing, so they must not hide a word. */
const vowelSigns = /[\u064B-\u0652]/g;

/** A novel has 130,000 words but only a few thousand different ones: each is worked out once. */
const bareWords = new Map<string, string>();

/** Lower-case letters and inner apostrophes only: "« L'œil, »" gives "l'œil". */
export function bareWord(word: string): string {
  let bare = bareWords.get(word);
  if (bare === undefined) {
    bare = word
      .toLowerCase()
      .replace(/^[^\p{L}\p{N}]+/u, '')
      .replace(/[^\p{L}\p{N}\p{M}]+$/u, '')
      .replace(vowelSigns, '');
    if (bareWords.size >= 50_000) bareWords.clear();
    bareWords.set(word, bare);
  }
  return bare;
}

export function isEnclitic(word: string): boolean {
  return enclitics.has(bareWord(word));
}

/** True when the word only makes sense with the next one: a number, "plus", "very". */
export function bindsNext(word: string, language: TextLanguage): boolean {
  if (/\p{N}/u.test(word)) return !/[,;:.!?)\]»”]$/u.test(word);
  if (language === 'other') return false;
  const bare = bareWord(word);
  return degrees[language].has(bare) || numbers[language].has(bare);
}

/** "plus", "more", "sehr": carried along when the words after them move to the next phrase. */
export function isDegree(word: string, language: TextLanguage): boolean {
  return language !== 'other' && degrees[language].has(bareWord(word));
}

/** True when the word starts a new phrase: "de", "the", "qu'il", "l'énergie", "والقلب". */
export function opensPhrase(word: string, language: TextLanguage): boolean {
  if (language === 'other') return false;
  const bare = bareWord(word);
  if (openers[language].has(bare)) return true;
  if (language === 'fr') return elision.test(bare);
  // Arabic writes "and" attached to the next word.
  if (language === 'ar') return bare.length > 3 && bare.startsWith('و');
  return false;
}

/** True when the word is only grammar and carries little meaning alone: "de", "d'une", "the". */
export function isFunctionWord(word: string, language: TextLanguage): boolean {
  if (language === 'other') return false;
  const bare = bareWord(word);
  if (openers[language].has(bare) || enclitics.has(bare)) return true;
  if (language === 'fr') {
    const rest = bare.replace(elision, '');
    return rest !== bare && (rest === '' || openers.fr.has(rest));
  }
  return false;
}

/** Recognises the language of a text from its script, then from its small words. */
export function detectLanguage(sample: string): { language: TextLanguage; direction: Direction } {
  const text = sample.slice(0, 20000);
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (letters === 0) return { language: 'other', direction: 'ltr' };
  const share = (script: RegExp) => (text.match(script)?.length ?? 0) / letters;

  if (share(/\p{Script=Arabic}/gu) > 0.4) {
    // Persian and Urdu share the script but not the grammar.
    const other = share(/[پچژگکیے]/gu) > 0.04;
    return { language: other ? 'other' : 'ar', direction: 'rtl' };
  }
  if (share(/\p{Script=Hebrew}/gu) > 0.4) return { language: 'other', direction: 'rtl' };
  if (share(/\p{Script=Cyrillic}/gu) > 0.4) {
    const other = share(/[іїєґўјљњћђ]/giu) > 0.01;
    return { language: other ? 'other' : 'ru', direction: 'ltr' };
  }

  const tokens = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const score = (list: Set<string>) => tokens.filter((token) => list.has(token)).length / tokens.length;
  const known = (['fr', 'en', 'de'] as const)
    .map((language) => ({ language, score: score(openers[language]) }))
    .sort((a, b) => b.score - a.score);
  const best = known[0]!;
  const rival = Math.max(known[1]!.score, ...neighbours.map(score));
  const clear = best.score > 0.14 && best.score > rival;
  return { language: clear ? best.language : 'other', direction: 'ltr' };
}

/** Text from several places: the first pages of a book are often in another language. */
export function sampleOf({ blocks }: BookContent): string {
  const texts = blocks.filter((block) => block.kind === 'text' || block.kind === 'item' || block.kind === 'quote');
  const all = texts.length > 0 ? texts : blocks;
  return [0.15, 0.4, 0.7]
    .map((share) => {
      let text = '';
      for (let i = Math.floor(all.length * share); i < all.length && text.length < 1500; i += 1) text += ` ${all[i]!.text}`;
      return text;
    })
    .join(' ');
}

/** Signs that no language has inside its words, or a capital after a small letter. */
const odd = /[\p{L}\p{M}][^\p{L}\p{M}\s'’‘ʼ´`\-‐‑‒–—\u00AD.,:;/·_@…()[\]"«»“”„]+[\p{L}\p{M}]|\p{Ll}\p{Lu}/u;

/**
 * True when the characters of a text make no words. Some PDF files have fonts with a code of their
 * own: their pages look right, while the text inside them reads « 7KH URDG ».
 */
export function isCoded(text: string): boolean {
  const count = (characters: RegExp) => text.match(characters)?.length ?? 0;
  const size = count(/\S/g);
  if (size < 400 || detectLanguage(text).language !== 'other') return false;
  // Few letters among all kinds of signs. Dots lead to the page numbers of a contents page.
  if (count(/[^\p{L}\p{M}\p{N}\s.…·_-]/gu) > size * 0.35) return true;
  const latin = count(/\p{Script=Latin}/gu);
  if (latin < size * 0.25 || latin < count(/\p{L}/gu) / 2) return false;
  // Arabic or Russian letters shown as the accented letters that share their codes.
  if (latin - count(/[a-z]/gi) > latin * 0.5) return true;
  const capitals = count(/\p{Lu}/gu);
  if (capitals > (capitals + count(/\p{Ll}/gu)) * 0.7) return true;
  return text.split(/\s+/).reduce((sum, word) => sum + (odd.test(word) ? word.length : 0), 0) > text.length * 0.4;
}
