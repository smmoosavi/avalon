import { type PropsWithChildren } from 'react';

import { ButtonDisabledContextProvider, type ButtonDisabledContextType } from './ButtonDisabledContext';
import { ButtonLoadingContextProvider, type ButtonLoadingContextType } from './ButtonLoadingContext';
import { ButtonOnClickContextProvider, type ButtonOnClickContextType } from './ButtonOnClickContext';
import { ButtonVariantContextProvider, type ButtonVariantContextType } from './ButtonVariantContext';

interface OwnProps {
  loading?: ButtonLoadingContextType;
  disabled?: ButtonDisabledContextType;
  onClick?: ButtonOnClickContextType;
  variant?: ButtonVariantContextType;
}

export type Props = PropsWithChildren<OwnProps>;

export function ButtonStateProvider(props: Props) {
  const { onClick, loading = false, disabled = false, variant, children } = props;
  return (
    <ButtonOnClickContextProvider value={onClick}>
      <ButtonLoadingContextProvider value={loading}>
        <ButtonDisabledContextProvider value={disabled}>
          <ButtonVariantContextProvider value={variant}>{children}</ButtonVariantContextProvider>
        </ButtonDisabledContextProvider>
      </ButtonLoadingContextProvider>
    </ButtonOnClickContextProvider>
  );
}
