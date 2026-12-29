import { useScreen } from '@/app/navigation';
import { createStore, useStore } from '@/app/store';

interface Message {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

const messages = createStore<{ list: Message[] }>({ list: [] });
let count = 0;

const dismiss = (id: number) => messages.set(({ list }) => ({ list: list.filter((m) => m.id !== id) }));

/** A short message at the bottom of the screen, with one possible action. */
export function toast(text: string, action?: Message['action']) {
  count += 1;
  const id = count;
  messages.set(({ list }) => ({ list: [...list.slice(-1), { id, text, action }] }));
  setTimeout(() => dismiss(id), action ? 7000 : 4000);
}

export function Toasts() {
  const list = useStore(messages, (state) => state.list);
  // The reader keeps its controls at the bottom: the messages go above the text.
  const reading = useScreen() === 'read';
  return (
    <div className={reading ? 'toasts high' : 'toasts'} role="status" aria-live="polite">
      {list.map(({ id, text, action }) => (
        <div key={id} className="toast">
          <span>{text}</span>
          {action && (
            <button
              type="button"
              onClick={() => {
                action.run();
                dismiss(id);
              }}
            >
              {action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
