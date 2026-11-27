import { type ButtonProps } from '@mui/material';
import { DialogActions } from '@mui/material';
import { type PropsWithChildren } from 'react';

import { CloseButton } from '../close-button';
import { DisabledButtonOnSubmitting } from '../open-submit';
import { SubmitButton } from '../submit-button';

interface OwnProps {
  color?: ButtonProps['color'];
  cancelText?: string;
  confirmText?: string;
}

export type Props = PropsWithChildren<OwnProps>;

export function ConfirmDialogActions(props: Props) {
  const { color = 'error', cancelText = 'Cancel', confirmText = 'Confirm' } = props;
  return (
    <DialogActions>
      <DisabledButtonOnSubmitting>
        <CloseButton>{cancelText}</CloseButton>
      </DisabledButtonOnSubmitting>
      <SubmitButton variant="contained" color={color}>
        {confirmText}
      </SubmitButton>
    </DialogActions>
  );
}
