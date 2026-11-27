import { type PropsWithChildren } from 'react';

import { OpenControl, type OpenWire, useOpenWire } from '../open-wire';
import { SubmitControl, type SubmitWire, useSubmitWire } from '../submit-wire';

interface OwnProps {
  submit$?: SubmitWire;
  open$?: OpenWire;
}

export type Props = PropsWithChildren<OwnProps>;

export function ModalControl(props: Props) {
  const open$ = useOpenWire(props.open$);
  const submit$ = useSubmitWire(props.submit$);

  return (
    <OpenControl open$={open$}>
      <SubmitControl submit$={submit$}>{props.children}</SubmitControl>
    </OpenControl>
  );
}
