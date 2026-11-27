import { useFn } from '@forminator/react-wire';
import { type PropsWithChildren, useCallback } from 'react';

import { type OpenWire } from './OpenWire';
import { OpenWireContextProvider, useOpenWireContext } from './OpenWireContext';

interface OwnProps {
  open$?: OpenWire;
  openLogic?: React.ReactNode;
  closeLogic?: React.ReactNode;
  toggleLogic?: React.ReactNode;
}

export type Props = PropsWithChildren<OwnProps>;

export function OpenWireLogic(props: Props) {
  const open$ = useOpenWireContext(props.open$);

  const { openLogic = <OpenLogic />, closeLogic = <CloseLogic />, toggleLogic = <ToggleLogic /> } = props;

  return (
    <OpenWireContextProvider value={open$}>
      {openLogic}
      {closeLogic}
      {toggleLogic}
    </OpenWireContextProvider>
  );
}

export function OpenLogic(props: { open$?: OpenWire }) {
  const open$ = useOpenWireContext(props.open$);
  const onOpen = useCallback(() => {
    open$.setValue(true);
    open$.fns.opened();
  }, [open$]);
  useFn(open$, 'open', onOpen);

  return null;
}

export function CloseLogic(props: { open$?: OpenWire }) {
  const open$ = useOpenWireContext(props.open$);
  const onClose = useCallback(() => {
    open$.setValue(false);
    open$.fns.closed();
  }, [open$]);
  useFn(open$, 'close', onClose);

  return null;
}

export function ToggleLogic(props: { open$?: OpenWire }) {
  const open$ = useOpenWireContext(props.open$);
  const onToggle = useCallback(() => {
    let open = open$.getValue();
    if (open) {
      open$.fns.close();
    } else {
      open$.fns.open();
    }
  }, [open$]);
  useFn(open$, 'toggle', onToggle);

  return null;
}
