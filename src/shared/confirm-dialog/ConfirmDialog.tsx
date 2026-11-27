import { DialogContent, DialogTitle } from '@mui/material';
import { type PropsWithChildren, useId } from 'react';

import { Modal } from '../modal';

import { ConfirmDialogActions, type Props as ConfirmDialogActionsProps } from './ConfirmDialogActions';

interface OwnProps {
  header?: string;
  color?: ConfirmDialogActionsProps['color'];
  cancelText?: string;
  confirmText?: string;
}

export type Props = PropsWithChildren<OwnProps>;

export function ConfirmDialog(props: Props) {
  const { header = null, children = null, color } = props;
  const titleId = useId();
  const hasHeader = header !== null;
  const hasChildren = children !== null;

  return (
    <Modal fullWidth maxWidth="sm" aria-labelledby={hasHeader ? titleId : undefined}>
      {hasHeader && <DialogTitle id={titleId}>{header}</DialogTitle>}
      {hasChildren && <DialogContent>{children}</DialogContent>}
      <ConfirmDialogActions color={color} cancelText={props.cancelText} confirmText={props.confirmText} />
    </Modal>
  );
}
