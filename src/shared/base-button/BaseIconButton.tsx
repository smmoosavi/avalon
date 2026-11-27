import { CircularProgress, IconButton, type IconButtonProps } from '@mui/material';
import { type PropsWithChildren, type ReactNode } from 'react';

import {
  useButtonAriaContext,
  useButtonDisabledContext,
  useButtonLoadingContext,
  useButtonOnClickContext,
} from '../button-state';

interface OwnProps extends Omit<IconButtonProps, 'onClick'> {
  loading?: boolean;
  disabled?: boolean;
  progress?: ReactNode;
}

export const defaultProgress = <CircularProgress size="1em" color="inherit" />;

export type Props = PropsWithChildren<OwnProps>;

export function BaseIconButton(props: Props) {
  const { children, progress, ...buttonProps } = props;
  const loading = useButtonLoadingContext(props.loading);
  const disabled = useButtonDisabledContext(props.disabled);
  const onClick = useButtonOnClickContext();
  const aria = useButtonAriaContext();

  return (
    <IconButton {...aria} {...buttonProps} onClick={onClick} disabled={disabled} loading={loading} loadingIndicator={progress ?? buttonProps.loadingIndicator}>
      {children}
    </IconButton>
  );
}
