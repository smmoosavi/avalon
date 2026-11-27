import { type PropsWithChildren } from 'react';

import { type OpenWire } from './OpenWire';
import { OpenWireContextProvider } from './OpenWireContext';
import { useOpenWire } from './useOpenWire';

interface OwnProps {
  open$?: OpenWire;
  initialValue?: boolean;
}

export type Props = PropsWithChildren<OwnProps>;

export function OpenControl(props: Props) {
  const open$ = useOpenWire(props.open$, props.initialValue);
  return <OpenWireContextProvider value={open$}>{props.children}</OpenWireContextProvider>;
}
