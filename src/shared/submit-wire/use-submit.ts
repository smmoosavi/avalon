import { useFn } from '@forminator/react-wire';
import { useCallback } from 'react';

import type { SubmitWire } from './submit-wire';

import { useSubmitWireLogic } from './use-submit-wire-logic';

export type OnSubmit<R> = () => R | Promise<R>;

/** Register one submit handler per wire; this hook owns its loading lifecycle. */
export function useSubmit<R>(wire: SubmitWire<R>, onSubmit?: OnSubmit<R>) {
  useSubmitWireLogic(wire);
  useFn(
    wire,
    'submit',
    useCallback(async () => {
      if (!onSubmit) {
        return;
      }
      wire.fns.beforeSubmit();
      try {
        const promise = onSubmit();
        let r: R;
        if (promise instanceof Promise) {
          wire.fns.startLoading();
          r = await promise.finally(() => {
            wire.fns.stopLoading();
          });
        } else {
          r = promise;
        }
        wire.fns.success(r);
      } catch {
        wire.fns.error();
      } finally {
        wire.fns.afterSubmit();
      }
    }, [wire, onSubmit]),
  );
}
