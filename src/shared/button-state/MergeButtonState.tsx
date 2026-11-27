import { type PropsWithChildren, useMemo } from 'react';

import { type ButtonDisabledContextType } from './ButtonDisabledContext';
import { type ButtonLoadingContextType } from './ButtonLoadingContext';
import { type ButtonOnClickContextType } from './ButtonOnClickContext';
import { ButtonStateProvider } from './ButtonStateProvider';
import { type ButtonVariantContextType } from './ButtonVariantContext';
import { useButtonState } from './useButtonState';

interface OwnProps {
  loading?: ButtonLoadingContextType;
  disabled?: ButtonDisabledContextType;
  onClick?: ButtonOnClickContextType;
  variant?: ButtonVariantContextType;
}

export type Props = PropsWithChildren<OwnProps>;

export function MergeButtonState(props: Props) {
  const { onClick, children } = props;
  const ctx = useButtonState();
  const newState = useMemo(() => {
    const disabled = props.disabled || ctx.disabled || false;
    const loading = props.loading || ctx.loading || false;
    const variant = props.variant ?? ctx.variant;
    return {
      disabled,
      loading,
      variant,
    };
  }, [ctx.disabled, ctx.loading, props.disabled, props.loading, ctx.variant, props.variant]);
  return (
    <ButtonStateProvider {...newState} onClick={onClick}>
      {children}
    </ButtonStateProvider>
  );
}
