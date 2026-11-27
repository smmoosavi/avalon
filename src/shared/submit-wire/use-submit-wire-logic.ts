import { useFn } from '@forminator/react-wire';
import { useCallback } from 'react';

import { type SubmitWire } from './submit-wire';

/** Loading event bindings installed by useSubmit; mount only once per wire. */
export function useSubmitWireLogic(wire: SubmitWire) {
  const onStartLoading = useCallback(() => {
    wire.setValue(true);
  }, [wire]);
  const onStopLoading = useCallback(() => {
    wire.setValue(false);
  }, [wire]);

  useFn(wire, 'startLoading', onStartLoading);
  useFn(wire, 'stopLoading', onStopLoading);
}
