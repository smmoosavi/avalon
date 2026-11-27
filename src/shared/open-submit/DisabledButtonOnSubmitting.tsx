import { useWireValue } from '@forminator/react-wire';
import { type PropsWithChildren } from 'react';

import { MergeButtonState } from '../button-state';
import { type SubmitWire, useSubmitWireContext } from '../submit-wire';

interface OwnProps {
  submit$?: SubmitWire;
}

export type Props = PropsWithChildren<OwnProps>;

export function DisabledButtonOnSubmitting(props: Props) {
  const submit$ = useSubmitWireContext(props.submit$);
  const submitting = useWireValue(submit$);
  return <MergeButtonState disabled={submitting}>{props.children}</MergeButtonState>;
}
