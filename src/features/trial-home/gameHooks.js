import { useLayoutEffect, useState } from 'react';
import { fitGrid, pageSlice } from './layoutFit.js';

// Game rooms own the whole viewport: the document never scrolls underneath.
export function useGameScreen() {
  // Layout effect: moving between rooms swaps the lock in one commit, with no unlocked frame.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.add('game-lock');
    return () => root.classList.remove('game-lock');
  }, []);
}

export function useElementSize(ref) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize(current => (current.width === width && current.height === height ? current : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

// Fits as many tiles as the box allows and pages the rest, so nothing scrolls.
export function usePagedFit(ref, items, options, resetKey) {
  const size = useElementSize(ref);
  const { cols, rows, perPage } = fitGrid(size.width, size.height, options);
  const [state, setState] = useState({ key: resetKey, page: 0 });
  const page = state.key === resetKey ? state.page : 0;
  const slice = pageSlice(items, page, perPage);
  const setPage = next => setState({ key: resetKey, page: next });
  return { ...slice, cols, rows, setPage, ready: size.width > 0 };
}
