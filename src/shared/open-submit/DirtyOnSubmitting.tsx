import { useWireValue } from '@forminator/react-wire';
import { type PropsWithChildren } from 'react';

import { DirtyItem } from '../dirty-control';
import { type SubmitWire, useSubmitWireContext } from '../submit-wire';

interface OwnProps {
  submit$?: SubmitWire;
}

export type Props = PropsWithChildren<OwnProps>;

export function DirtyOnSubmitting(props: Props) {
  const submit$ = useSubmitWireContext(props.submit$);
  const submitting = useWireValue(submit$);
  return <DirtyItem when={submitting} />;
}
