import { useWireValue } from '@forminator/react-wire';
import { type MouseEventHandler, type PropsWithChildren, useCallback } from 'react';

import { MergeButtonState } from '../button-state';
import { type SubmitWire, useSubmitWireContext } from '../submit-wire';

interface OwnProps {
  submit$?: SubmitWire;
}

export type Props = PropsWithChildren<OwnProps>;

export function SubmitButtonStateProvider(props: Props) {
  const { children } = props;
  const submit$ = useSubmitWireContext(props.submit$);
  const onClick: MouseEventHandler<HTMLElement> = useCallback(
    (e) => {
      submit$.fns.submit();
      e.preventDefault();
      e.stopPropagation();
    },
    [submit$],
  );
  const loading = useWireValue(submit$);
  const disabled = loading;
  return (
    <MergeButtonState disabled={disabled} loading={loading} onClick={onClick}>
      {children}
    </MergeButtonState>
  );
}
