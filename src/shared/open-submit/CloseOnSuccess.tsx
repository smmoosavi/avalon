import { useFn } from '@forminator/react-wire';
import { type PropsWithChildren, useCallback } from 'react';

import { type OpenWire, useOpenWireContext } from '../open-wire';
import { type SubmitWire, useSubmitWireContext } from '../submit-wire';

interface OwnProps {
  submit$?: SubmitWire;
  open$?: OpenWire;
}

export type Props = PropsWithChildren<OwnProps>;

export function CloseOnSuccess(props: Props) {
  const open$ = useOpenWireContext(props.open$);
  const submit$ = useSubmitWireContext(props.submit$);

  useFn(
    submit$,
    'success',
    useCallback(() => {
      open$.fns.close();
    }, [open$]),
  );
  return null;
}
