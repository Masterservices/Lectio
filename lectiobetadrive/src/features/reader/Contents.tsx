import { ChevronDown } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { ReadingEngine, Section } from '@/core/engine';
import { pageOf } from '@/core/tokenize';
import { useI18n, type I18n } from '@/i18n';

import { useEngine } from './useEngine';

/** Parts made by Lectio for a book without titles are named after their pages. */
export function sectionTitle(section: Section, engine: ReadingEngine, { t }: I18n): string {
  if (section.title) return section.title;
  return t('pageRange', { from: pageOf(engine.model, section.start), to: pageOf(engine.model, section.end - 1) });
}

interface Item {
  section: Section;
  index: number;
  children: Item[];
}

/** Titles as chapters that open on their own sections. */
function tree(sections: Section[]): Item[] {
  const roots: Item[] = [];
  const open: Item[] = [];
  sections.forEach((section, index) => {
    const item = { section, index, children: [] };
    while (open.length > 0 && open[open.length - 1]!.section.level >= section.level) open.pop();
    const parent = open[open.length - 1];
    (parent ? parent.children : roots).push(item);
    open.push(item);
  });
  return roots;
}

export function Contents({ engine, onChoose }: { engine: ReadingEngine; onChoose?: () => void }) {
  const i18n = useI18n();
  const current = useEngine(engine, (e) => e.section);
  const roots = useMemo(() => tree(engine.sections), [engine.sections]);
  // Chapters the reader opened or closed; the others follow the current place.
  const [chosen, setChosen] = useState<Record<number, boolean>>({});
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const contains = (item: Item): boolean => item.index === current || item.children.some(contains);
  const few = engine.sections.length <= 30;

  const render = (item: Item, depth: number) => {
    const active = item.index === current;
    const open = chosen[item.index] ?? (few || contains(item));
    const title = sectionTitle(item.section, engine, i18n);
    return (
      <li key={item.index}>
        <div className={`toc-row depth-${depth} ${active ? 'active' : ''}`}>
          {item.children.length > 0 ? (
            <button
              type="button"
              className={`toc-fold ${open ? 'open' : ''}`}
              aria-expanded={open}
              aria-label={title}
              onClick={() => setChosen({ ...chosen, [item.index]: !open })}
            >
              <ChevronDown size={18} />
            </button>
          ) : (
            <span className="toc-dot" />
          )}
          <button
            type="button"
            className="toc-title"
            aria-current={active || undefined}
            onClick={() => {
              engine.seek(item.section.start, performance.now());
              onChoose?.();
            }}
          >
            <span dir="auto">{title}</span>
            <span className="numbers toc-page">{i18n.number(pageOf(engine.model, item.section.start))}</span>
          </button>
        </div>
        {open && item.children.length > 0 && <ul>{item.children.map((child) => render(child, depth + 1))}</ul>}
      </li>
    );
  };

  return (
    <ul className="toc" ref={list}>
      {roots.map((item) => render(item, 0))}
    </ul>
  );
}
