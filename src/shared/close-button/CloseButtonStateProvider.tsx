import { type PropsWithChildren, useCallback } from 'react';

import { ButtonStateProvider, useButtonState } from '../button-state';
import { type OpenWire, useOpenWireContext } from '../open-wire';

interface OwnProps {
  open$?: OpenWire;
}

export type Props = PropsWithChildren<OwnProps>;

export function CloseButtonStateProvider(props: Props) {
  const { open$: open$Prop, children } = props;
  const open$ = useOpenWireContext(open$Prop);
  const onClick = useCallback(() => {
    open$.fns.close();
  }, [open$]);
  const state = useButtonState();
  return (
    <ButtonStateProvider {...state} onClick={onClick}>
      {children}
    </ButtonStateProvider>
  );
}
