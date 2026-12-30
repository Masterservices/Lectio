import { useEffect, useState, type RefObject } from 'react';

/** Changes with the size of the box, and when a font has just arrived: the letters must be measured again. */
export function useShape(box: RefObject<HTMLElement | null>): string {
  const [shape, setShape] = useState('');
  useEffect(() => {
    const element = box.current!;
    let fonts = 0;
    const measure = () => setShape(`${element.clientWidth}x${element.clientHeight}+${fonts}`);
    const loaded = () => {
      fonts += 1;
      measure();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    document.fonts?.addEventListener?.('loadingdone', loaded);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener?.('loadingdone', loaded);
    };
  }, [box]);
  return shape;
}
