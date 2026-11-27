import { useWireValue } from '@forminator/react-wire';
import { Dialog, type DialogProps } from '@mui/material';
import { type PropsWithChildren, useCallback } from 'react';

import { type OpenWire, useOpenWireContext } from '../open-wire';

interface OwnProps extends Omit<DialogProps, 'open' | 'onClose'> {
  open$?: OpenWire;
  disableBackdropClick?: boolean;
  disableEscapeKeyDown?: boolean;
  disableClose?: boolean;
}

export type Props = PropsWithChildren<OwnProps>;

export function Modal(props: Props) {
  const { open$: open$Prop, disableBackdropClick, disableEscapeKeyDown, disableClose, ...rest } = props;
  const open$ = useOpenWireContext(open$Prop);
  const open = useWireValue(open$);
  const onClose: DialogProps['onClose'] & {} = useCallback(
    (_event, reason) => {
      if (disableClose) return;
      if (disableBackdropClick && reason === 'backdropClick') return;
      if (disableEscapeKeyDown && reason === 'escapeKeyDown') return;
      open$.fns.close();
    },
    [open$, disableClose, disableBackdropClick, disableEscapeKeyDown],
  );

  return <Dialog {...rest} open={open} onClose={onClose} />;
}
