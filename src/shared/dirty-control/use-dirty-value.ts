import { type ReadonlyWire, useSelector, useWireValue } from '@forminator/react-wire';

import { useDirtyContext } from './DirtyContext';
import { type DirtyState } from './types';

export function useDirtySelector(state$: ReadonlyWire<DirtyState>): ReadonlyWire<boolean> {
  return useSelector(
    {
      get: ({ get }) => {
        const state = get(state$);
        return state.size > 0;
      },
    },
    [state$],
  );
}

export function useDirtyValue(): ReadonlyWire<boolean> {
  const state$ = useDirtyContext();
  return useDirtySelector(state$);
}

export function useIsDirty(): boolean {
  const dirty$ = useDirtyValue();
  return useWireValue(dirty$);
}
