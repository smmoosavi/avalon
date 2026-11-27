import { type PropsWithChildren } from 'react';

import { SubmitWireContextProvider } from './SubmitWireContext';
import { type SubmitWire } from './submit-wire';
import { useSubmitWire } from './use-submit-wire';

interface OwnProps<R> {
  submit$?: SubmitWire<R>;
}

export type Props<R> = PropsWithChildren<OwnProps<R>>;

export function SubmitControl<R>(props: Props<R>) {
  const submit$ = useSubmitWire(props.submit$);
  return <SubmitWireContextProvider value={submit$}>{props.children}</SubmitWireContextProvider>;
}
