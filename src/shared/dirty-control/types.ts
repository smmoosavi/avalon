import { type Wire } from '@forminator/react-wire';

export type DirtyState = Set<string>;

export interface DirtyWireFns {
  clean: () => void;
}

export type DirtyWire = Wire<DirtyState, DirtyWireFns>;
