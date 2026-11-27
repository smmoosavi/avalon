import { useWire } from '@forminator/react-wire';

import { type DirtyState, type DirtyWire, type DirtyWireFns } from './types';

export function useDirtyWire(wire?: DirtyWire): DirtyWire {
  return useWire<DirtyState, DirtyWireFns>(wire, () => new Set<string>());
}
