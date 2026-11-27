import { useFn } from '@forminator/react-wire';

import { useDirtyContext } from './DirtyContext';
import { type DirtyWire } from './types';

export type OnClean = () => void;

/** Accept current values as the baseline without clearing condition-driven dirty items. */
export function useOnClean(onClean: OnClean, wire?: DirtyWire) {
  const dirty$ = useDirtyContext(wire);
  useFn(dirty$, 'clean', onClean);
}
