import { useFn } from '@forminator/react-wire';
import { type PropsWithChildren, useCallback } from 'react';

import { type OpenWire, OpenWireLogic, useOpenWireContext } from '../open-wire';
import { type SubmitWire, useSubmitWireContext } from '../submit-wire';

interface OwnProps {
  submit$?: SubmitWire;
  open$?: OpenWire;
  noCloseOnSubmitting?: boolean;
}

export type Props = PropsWithChildren<OwnProps>;

export function OpenSubmitWireLogic(props: Props) {
  const { noCloseOnSubmitting = false } = props;
  const open$ = useOpenWireContext(props.open$);
  const submit$ = useSubmitWireContext(props.submit$);

  return (
    <OpenWireLogic
      open$={open$}
      closeLogic={<OpenSubmitCloseLogic noCloseOnSubmitting={noCloseOnSubmitting} open$={open$} submit$={submit$} />}
    />
  );
}

export function OpenSubmitCloseLogic(props: Props) {
  const { noCloseOnSubmitting = false } = props;
  const open$ = useOpenWireContext(props.open$);
  const submit$ = useSubmitWireContext(props.submit$);

  const onClose = useCallback(() => {
    if (noCloseOnSubmitting) {
      const submitting = submit$.getValue();
      if (submitting) {
        return;
      }
    }
    open$.setValue(false);
    open$.fns.closed();
  }, [open$, noCloseOnSubmitting, submit$]);
  useFn(open$, 'close', onClose);
  return null;
}
