import { type Wire } from '@forminator/react-wire';

export interface OpenWireFns {
  open: () => void;
  close: () => void;
  closed: () => void;
  opened: () => void;
  toggle: () => void;
}

export type OpenWire = Wire<boolean, OpenWireFns>;
