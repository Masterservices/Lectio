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
network after the first visit.

## Public address

The application is online at <https://masterservices.github.io/Lectio/>. GitHub Pages serves it from
the `gh-pages` branch, which holds only the built files. `npm run site` builds this folder and puts
it there; a reload then brings the new version. Anyone can open the page, but books stay in the
browser of the person who reads them.

## Checks

`npm run check` runs types, lint and tests. The repository's CI does not run it yet.

The build supports Chrome 91, Safari 15 and Firefox 91 or later, since phones without recent updates
are part of the audience. PDF.js asks for much more recent browsers: `src/import/olderBrowsers.ts`
adds what the others lack. After an update of PDF.js, import a PDF in an old Chromium again (last
done with versions 91 and 99).

## What it does

- **Import**: PDF, EPUB, FB2, Word (`.docx`), LibreOffice (`.odt`), HTML, Markdown, plain text and
  pasted text, up to 250 MB. A report lists what was left out of the reading, such as page headers.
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

- Scanned PDFs contain no text and need OCR first. Some Arabic PDFs do not say which letters they
  contain; Lectio refuses them instead of showing wrong words.
- Kindle files (`.mobi`, `.azw`) and files protected against copying cannot be read.
- Illustrations are counted in the report but not shown.
- Translations have not been reviewed by native speakers.

## Where things are

| Folder | Content |
| --- | --- |
| `src/core/` | Reading engine, without any screen: words, phrases, pivot, timing, questions |
| `src/import/` | One reader per file format |
| `src/features/` | Screens |
| `src/app/`, `src/storage/` | Settings, navigation, library, what is kept in the browser |
| `src/i18n/`, `src/content/` | Texts of the interface, sample and speed-test texts |
| `build/` | Offline use and PDF.js files, added by `npm run build`; putting the site online |
