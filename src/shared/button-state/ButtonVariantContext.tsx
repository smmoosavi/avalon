import type { ButtonProps } from '@mui/material/Button';
import { type PropsWithChildren, createContext, useContext } from 'react';

export type ButtonVariantContextType = ButtonProps['variant'] | undefined;
export const ButtonVariantContext = createContext<ButtonVariantContextType>(undefined);

export function useButtonVariantContext(value?: ButtonVariantContextType): ButtonVariantContextType {
  const context = useContext(ButtonVariantContext);
  if (value) {
    return value;
  }
  return context;
}

interface OwnProps {
  value: ButtonVariantContextType;
}

type Props = PropsWithChildren<OwnProps>;

export function ButtonVariantContextProvider(props: Props) {
  return <ButtonVariantContext.Provider value={props.value}>{props.children}</ButtonVariantContext.Provider>;
}
