import { type Wire } from '@forminator/react-wire';
import { useEffect } from 'react';

import { useId } from '../id-utils';

import { useDirtyContext } from './DirtyContext';
import { type DirtyState, type DirtyWire } from './types';

export function getNextState(state: DirtyState, id: string, when: boolean): DirtyState {
  if (when && !state.has(id)) {
    let nextState = new Set(state);
    nextState.add(id);
    return nextState;
  }
  if (!when && state.has(id)) {
    let nextState = new Set(state);
    nextState.delete(id);
    return nextState;
  }
  return state;
}

function updateState(state$: Wire<DirtyState>, id: string, when: boolean) {
  const state = state$.getValue();
  const nextState = getNextState(state, id, when);
  if (nextState !== state) {
    state$.setValue(nextState);
  }
}

export function useDirtyItem(when: boolean, wire?: DirtyWire) {
  const id = useId('dirty-');
  const state$ = useDirtyContext(wire);
  useEffect(() => {
    updateState(state$, id, when);
    return () => {
      updateState(state$, id, false);
    };
  }, [when, id, state$]);
}
