import { useWire } from '@forminator/react-wire';

import { type SubmitWire } from './submit-wire';

export function useSubmitWire<R = any>(
  wire?: SubmitWire<R> | null | undefined,
  initialValue: boolean = false,
): SubmitWire<R> {
  return useWire(wire, initialValue);
}
