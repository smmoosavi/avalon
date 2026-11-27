import { Button, type ButtonProps } from '@mui/material';
import { type PropsWithChildren } from 'react';

import {
  useButtonAriaContext,
  useButtonDisabledContext,
  useButtonLoadingContext,
  useButtonOnClickContext,
  useButtonVariantContext,
} from '../button-state';

interface OwnProps extends Omit<ButtonProps, 'onClick'> {
  loading?: boolean;
  disabled?: boolean;
}

export type Props = PropsWithChildren<OwnProps>;

export function BaseButton(props: Props) {
  const { children, ...buttonProps } = props;
  const loading = useButtonLoadingContext(props.loading);
  const disabled = useButtonDisabledContext(props.disabled);
  const variant = useButtonVariantContext(props.variant);
  const onClick = useButtonOnClickContext();
  const aria = useButtonAriaContext();

  return (
    <Button {...aria} {...buttonProps} onClick={onClick} disabled={disabled} loading={loading} variant={variant}>
      {children}
    </Button>
  );
}
