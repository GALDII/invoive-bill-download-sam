import { useState, useCallback, useRef } from 'react';

export const useUndoRedo = (initialState) => {
  const [state, setState] = useState(initialState);
  const historyRef = useRef([initialState]);
  const historyIndexRef = useRef(0);

  const setStateWithHistory = useCallback((newState) => {
    const newHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
    newHistory.push(newState);
    historyRef.current = newHistory;
    historyIndexRef.current = newHistory.length - 1;
    setState(newState);
  }, []);

  // Start over with a different document; undo must not bring the previous one back
  const reset = useCallback((newState) => {
    historyRef.current = [newState];
    historyIndexRef.current = 0;
    setState(newState);
  }, []);

  const undo = useCallback(() => {
    if (historyIndexRef.current > 0) {
      historyIndexRef.current -= 1;
      setState(historyRef.current[historyIndexRef.current]);
      return true;
    }
    return false;
  }, []);

  const redo = useCallback(() => {
    if (historyIndexRef.current < historyRef.current.length - 1) {
      historyIndexRef.current += 1;
      setState(historyRef.current[historyIndexRef.current]);
      return true;
    }
    return false;
  }, []);

  const canUndo = historyIndexRef.current > 0;
  const canRedo = historyIndexRef.current < historyRef.current.length - 1;

  return {
    state,
    setState: setStateWithHistory,
    reset,
    undo,
    redo,
    canUndo,
    canRedo,
  };
};

