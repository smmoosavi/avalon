import { useWire } from '@forminator/react-wire';

import { type OpenWire } from './OpenWire';

/**
 * return new open wire
 * @param wire
 * @param initialValue
 */
export function useOpenWire(wire?: OpenWire | null | undefined, initialValue = false): OpenWire {
  return useWire(wire, initialValue);
}
