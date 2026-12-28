import type { DocumentsValue } from '@/features/documents/DocumentsProvider';
import type { LibraryDocument, ReaderContent } from '@/types/document';

/**
 * Titles of public-domain works in the five supported languages. The page text was written
 * for this preview; it is not taken from the works.
 */
const HOUR = 3_600_000;
const START = Date.UTC(2026, 0, 1);

const documents: LibraryDocument[] = [
  {
    id: 'miserables',
    title: 'Les Misérables',
    author: 'Victor Hugo',
    category: 'Roman',
    progress: 0.42,
    addedAt: START,
    lastOpenedAt: START + 90 * HOUR,
  },
  {
    id: 'nights',
    title: 'ألف ليلة وليلة',
    category: 'حكايات',
    progress: 0.18,
    addedAt: START,
    lastOpenedAt: START + 80 * HOUR,
  },
  {
    id: 'karenina',
    title: 'Анна Каренина',
    author: 'Лев Толстой',
    category: 'Roman',
    progress: 1,
    addedAt: START,
    lastOpenedAt: START + 70 * HOUR,
  },
  {
    id: 'origin',
    title: 'On the Origin of Species by Means of Natural Selection',
    author: 'Charles Darwin',
    category: 'Science',
    progress: 0.07,
    addedAt: START,
    lastOpenedAt: START + 60 * HOUR,
  },
  {
    id: 'faust',
    title: 'Faust. Der Tragödie erster Teil',
    author: 'Johann Wolfgang von Goethe',
    category: 'Theater',
    progress: 0,
    addedAt: START + 5 * HOUR,
    lastOpenedAt: null,
  },
];

const contents: Record<string, ReaderContent> = {
  miserables: {
    language: 'fr',
    pages: [
      [
        "Texte d'exemple. Lire, c'est d'abord trouver son rythme. Certaines pages se parcourent d'un seul regard ; d'autres demandent que l'on s'arrête, que l'on revienne, que l'on relise.",
        "Une bonne mise en page s'efface devant le texte. L'œil suit la ligne sans effort, passe à la suivante, et l'attention reste là où elle doit être : dans l'histoire.",
        'La lumière baisse, la pièce devient silencieuse, et il ne reste que les mots.',
      ],
      [
        "Texte d'exemple, deuxième page. Chacun lit à sa manière. Un caractère plus grand, un interligne plus généreux, une page plus douce le soir : ce sont de petits réglages, mais ils changent tout.",
        "On ferme le livre, on y pense encore, et l'on sait exactement où reprendre.",
      ],
      ["Texte d'exemple, dernière page. Fin de l'extrait."],
    ],
  },
  nights: {
    language: 'ar',
    pages: [
      [
        'نص تجريبي. القراءة تبدأ بالعثور على الإيقاع المناسب. بعض الصفحات تُقرأ بنظرة واحدة، وبعضها يدعونا إلى التوقف والعودة من جديد.',
        'التصميم الجيد يختفي أمام النص، فتنتقل العين من سطر إلى سطر دون عناء، ويبقى الانتباه حيث يجب أن يكون.',
      ],
      ['نص تجريبي، الصفحة الأخيرة. نهاية المقتطف.'],
    ],
  },
  karenina: {
    language: 'ru',
    pages: [
      [
        'Пример текста. Чтение начинается с поиска своего ритма. Одни страницы можно охватить одним взглядом, другие просят остановиться и вернуться назад.',
        'Хорошая вёрстка незаметна: взгляд легко переходит со строки на строку, а внимание остаётся там, где ему и следует быть.',
      ],
    ],
  },
  origin: {
    language: 'en',
    pages: [
      [
        'Sample text. Reading begins with finding your own pace. Some pages can be taken in at a glance; others ask you to stop, go back and read again.',
        'Good layout steps aside for the text. The eye moves from line to line without effort, and attention stays where it belongs.',
      ],
    ],
  },
  faust: {
    language: 'de',
    pages: [
      [
        'Beispieltext. Lesen beginnt damit, den eigenen Rhythmus zu finden. Manche Seiten erfasst man mit einem Blick, andere laden dazu ein, innezuhalten und zurückzublättern.',
        'Gute Gestaltung tritt hinter den Text zurück. Das Auge gleitet mühelos von Zeile zu Zeile, und die Aufmerksamkeit bleibt dort, wo sie hingehört.',
      ],
    ],
  },
};

export const sampleLibrary: DocumentsValue = {
  documents,
  contentOf: (id) => contents[id] ?? null,
};
