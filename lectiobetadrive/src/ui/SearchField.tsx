import { Search, X } from 'lucide-react';
import { useRef } from 'react';

import { useI18n } from '@/i18n';

interface Props {
  value: string;
  label: string;
  onChange: (value: string) => void;
  /** Takes the focus when its panel opens. */
  focus?: boolean;
}

export function SearchField({ value, label, onChange, focus }: Props) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="search-field">
      <Search size={20} aria-hidden="true" />
      <input
        ref={input}
        type="search"
        data-focus={focus}
        // Empty, the field follows the page: its hint is written in the language of Lectio.
        dir={value ? 'auto' : undefined}
        value={value}
        placeholder={label}
        aria-label={label}
        enterKeyHint="search"
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <button
          type="button"
          className="icon-button"
          aria-label={t('clearSearch')}
          onClick={() => {
            onChange('');
            input.current!.focus();
          }}
        >
          <X size={20} />
        </button>
      )}
    </div>
  );
}
