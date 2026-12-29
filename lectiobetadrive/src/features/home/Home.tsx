import { ArrowRight, BookOpen, ClipboardPaste, FileUp, Gauge, Lock, Play, Sparkles } from 'lucide-react';

import { useLibrary, type BookMeta } from '@/app/library';
import { go } from '@/app/navigation';
import { usePref } from '@/app/prefs';
import { useMode } from '@/app/theme';
import { minutesToday } from '@/core/stats';
import { chooseFile, openDemo, openPaste } from '@/features/importer/importer';
import { BookCard } from '@/features/library/BookCard';
import { useI18n } from '@/i18n';
import { Cover } from '@/ui/Cover';
import { ProgressWave } from '@/ui/ProgressWave';

import { Hero, skyAt } from './Hero';
import { Phrase } from './Phrase';
import { Ways } from './Ways';

import './Home.css';

export function Home() {
  const i18n = useI18n();
  const { t, locale, percent } = i18n;
  const books = useLibrary((state) => state.books);
  const sessions = useLibrary((state) => state.sessions);
  const goal = usePref('goalMinutes');
  const test = usePref('speedTest');
  const dark = useMode() === 'dark';
  const now = new Date();
  const hour = now.getHours();
  const minutes = minutesToday(sessions, now);
  const current = books.find((book) => book.openedAt !== null && book.progress < 1);
  const recent = books.filter((book) => book !== current).slice(0, 6);
  const returning = current !== undefined;

  return (
    <>
      <Hero sky={dark ? 'night' : skyAt(hour)} locale={locale} sun={returning ? minutes / goal : 0}>
        {current ? (
          <div className="welcome">
            <h1>{t(hour < 5 || hour >= 18 ? 'evening' : hour < 12 ? 'morning' : 'afternoon')}</h1>
            <p>{t(minutes >= goal ? 'goalReached' : minutes >= 1 ? 'goalProgress' : 'resumeWhere', { n: Math.floor(minutes), goal })}</p>
          </div>
        ) : (
          <Phrase>
            <div className="promise-actions">
              <button type="button" className="button primary" onClick={chooseFile}>
                <FileUp size={20} /> {t('heroImport')}
              </button>
              <button type="button" className="button" onClick={() => void openDemo()}>
                {t('heroTry')}
              </button>
            </div>
          </Phrase>
        )}
      </Hero>

      <div className="page home">
        {current ? <ResumeCard book={current} /> : <p className="lead">{t('firstVisit')}</p>}
        <div className="home-grid">
          <section className="card import-card">
            <button type="button" className="import-target" onClick={chooseFile}>
              <FileUp size={38} strokeWidth={1.6} aria-hidden="true" />
              <strong>{t('importTitle')}</strong>
              <span className="muted import-here">{t('importHere')}</span>
              <span className="muted">{t('importFormats')}</span>
            </button>
            <div className="import-actions">
              <button type="button" className="button primary" onClick={chooseFile}>
                {t('chooseFile')} <ArrowRight size={20} className="flip" />
              </button>
              <button type="button" className="button" onClick={openPaste}>
                <ClipboardPaste size={20} /> {t('pasteText')}
              </button>
              <button type="button" className="button" onClick={() => void openDemo()}>
                <Sparkles size={20} /> {t('tryDemo')}
              </button>
            </div>
          </section>
          <section className="card test-card">
            <Gauge size={30} strokeWidth={1.7} aria-hidden="true" />
            <h2>{t('testTitle')}</h2>
            <p className="muted">
              {test ? t('testAgain', { wpm: t('wpm', { n: Math.round(test.wpm) }), score: percent(test.score) }) : t('testLead')}
            </p>
            <button type="button" className="button" onClick={() => go('test')}>
              {t('testGo')}
            </button>
          </section>
        </div>

        {recent.length > 0 && (
          <section>
            <div className="row between">
              <h2 className="section-title">{t('recent')}</h2>
              <button type="button" className="link" onClick={() => go('library')}>
                {t('seeAll')} <ArrowRight size={18} className="flip" />
              </button>
            </div>
            <ul className="book-grid">
              {recent.map((book) => (
                <li key={book.id}>
                  <BookCard book={book} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <Ways />

        <p className="privacy muted">
          <Lock size={18} aria-hidden="true" /> {t('privacy')}
        </p>
      </div>
    </>
  );
}

function ResumeCard({ book }: { book: BookMeta }) {
  const { t, number } = useI18n();
  return (
    <button type="button" className="resume" onClick={() => go('read', book.id)}>
      <Cover book={book} />
      <span className="resume-text">
        <strong className="serif clamp-2" dir="auto">
          {book.title}
        </strong>
        <span className="resume-place numbers">
          <BookOpen size={16} aria-hidden="true" />
          <span dir="ltr">
            {number(book.page)} / {number(book.pages)}
          </span>
        </span>
        <ProgressWave profile={book.wave} value={book.progress} rtl={book.direction === 'rtl'} />
        <span className="resume-go">
          <Play size={17} fill="currentColor" strokeWidth={0} className="flip" aria-hidden="true" /> {t('resume')}
        </span>
      </span>
    </button>
  );
}
