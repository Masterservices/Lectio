# lectiobetadrive

Web edition of Lectio for reading text books quickly, on a phone or a computer. It has its own
dependencies and shares no code with the mobile app or SinusEngine: see D-035 in the
[decisions](../docs/DECISIONS.md).

## Getting started

Requires Node.js 22.13+.

```sh
npm install
npm run dev
```

`npm run build` writes static files to `dist/`. They work at any address and, over https, without a
network after the first visit. `licenses.txt` holds the licences of the packages they contain.

## Public address

The application is online at <https://masterservices.github.io/Lectio/>. GitHub Pages serves it from
the `gh-pages` branch, which holds only the built files. `npm run site` builds this folder and puts
it there; a reload then brings the new version. Anyone can open the page, but books stay in the
browser of the person who reads them.

## Checks

`npm run check` runs types, lint and tests. The repository's CI does not run it yet.

The build supports Chrome 91, Safari 15 and Firefox 91 or later, since phones without recent updates
are part of the audience. PDF.js asks for much more recent browsers: `src/import/olderBrowsers.ts`
adds what the others lack. After an update of PDF.js or of the recognition engine, import a PDF and
a scan in an old Chromium again (last done with versions 91 and 99).

## What it does

- **Import**: PDF, EPUB, FB2, Word (`.docx`), LibreOffice (`.odt`), HTML, Markdown, plain text and
  pasted text, up to 250 MB. A report lists what was left out of the reading, such as page headers.
- **Scanned PDFs**: Lectio offers to recognise their text, on the device. See below.
- **Five modes**: Classic (whole page with a moving dot), RSVP (one word at a time, aligned on its
  pivot letter), Groups (the page, one phrase at a time), Wave (phrases flowing through the center)
  and Finger (sliding a finger under a line highlights the words, and the text moves up every three
  lines). Changing mode keeps the place.
- **A guide that keeps the eye still**: the dot only moves sideways, along a wave that follows the
  length of the words and stays under them for a few lines. The text comes to the eye, never the
  other way round.
- **Reading aids**: adaptive timing, spotlight, line gradient, word starts, handwriting, four papers.
- **Finding the way**: contents, search, bookmarks, original PDF page, timeline of the book.
- **Checking comprehension**: questions built from the passage just read, and a speed test.
- **Library and progress**: shelves, daily goal, history, backup and restore.

## Scanned PDFs

A scanned page is a picture, without any text to read. Lectio offers to recognise it (OCR) with
[Tesseract](https://github.com/tesseract-ocr/tesseract), as compiled for the browser by
[`tesseract.js-core`](https://github.com/naptha/tesseract.js-core). Everything happens in the
browser. The program and the letters of a language, 2 to 4 MB, come from the address of the
application the first time they are needed, and are then kept for offline use.

- It is optional: Lectio asks first, and proposes the language.
- The book opens as soon as its first pages are recognised. The next ones join it at each pause,
  never while the words are moving, and the place in the book is kept.
- Every recognised page is saved at once. The work goes on where it was at the next visit.
- The same recognition is offered for PDFs whose letters have no names, for the scanned pages of an
  ordinary PDF, and for any PDF from its details, with a way back to the text of the file.
- The original pages are one tap away while reading, and while a scan is being recognised: some words are always wrong.

On scans made for the tests, leaning and unevenly lit, fewer than 1 word in 100 of the running text
was wrong in French, English, Russian and German, and about 4 in 100 in Arabic, mostly by a vowel
sign or a dot. Real books can be worse. Small numbers alone on a line are often missed. A small page
took about 1 second on a computer and a dense A4 page about 6; phones need more, and none has been
measured yet.

## Original pages

The "Pages" tab shows the real pages of a PDF (`src/features/pages`, geometry in `src/core/view.ts`).

- Pages are turned by hand: swipe, arrows, a tap on an edge, the slider, or a typed number. They follow the direction of the book.
- Plain zoom: pinch, buttons, or a double tap that fits the column of text to the screen.
- Magnifier: a round or wide glass over a page that stays whole. The enlarged page is drawn once, then only slides under the glass.
- Turning pages moves the reading place. A message offers to go back.

The "Loupe" reading mode (`LineGlass.ts`) is another glass: it follows the reading along the lines of the text, at the chosen speed.

During a pause, the page lights up the sentence, paragraph or section that the two arrows would leave. A book without titles has no "Section" choice.

## Rules the code keeps

- Books, places and statistics stay in the browser. There is no account, server or tracking.
- The chosen speed is the true average over the book: extra time on hard words is taken from easy ones.
- Real speed is shown apart from the chosen speed. Comprehension comes only from answers, and is
  never estimated.
- Tables, code and formulas are shown whole, never word by word.
- Orange marks where the eye rests and the path it has just followed, and nothing else.
- Nothing jumps during reading: the line being read stays at the same height (within three lines
  in Finger mode), and words keep the same size.
- Every text exists in five languages: French, English, Arabic (right to left), Russian and German.

## Limits

- The text of scans goes on being recognised only while Lectio is open. Handwriting is not
  recognised, and pictures of pages (JPEG, PNG) cannot be imported yet.
- Kindle files (`.mobi`, `.azw`) and files protected against copying cannot be read.
- Illustrations are counted in the report but not shown.
- Translations have not been reviewed by native speakers.

## Where things are

| Folder | Content |
| --- | --- |
| `src/core/` | Reading engine, without any screen: words, phrases, pivot, timing, questions |
| `src/import/` | One reader per file format |
| `src/scan/` | Text recognition: engine, preparation of the pages, lines and titles |
| `src/features/` | Screens |
| `src/app/`, `src/storage/` | Settings, navigation, library, what is kept in the browser |
| `src/i18n/`, `src/content/` | Texts of the interface, sample and speed-test texts |
| `build/` | Offline use and PDF.js files, added by `npm run build`; putting the site online |
