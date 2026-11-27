import { type AriaAttributes, type PropsWithChildren, createContext, useContext, useMemo } from 'react';

export type ButtonAriaContextType = AriaAttributes;
export const ButtonAriaContext = createContext<ButtonAriaContextType>({});

export function useButtonAriaContext(): ButtonAriaContextType {
  return useContext(ButtonAriaContext);
}

interface OwnProps {
  value: ButtonAriaContextType;
  disableInheritance?: boolean;
}

type Props = PropsWithChildren<OwnProps>;

export function ButtonAriaContextProvider(props: Props) {
  const inherited = useButtonAriaContext();
  const value = useMemo(
    () => (props.disableInheritance ? props.value : { ...inherited, ...props.value }),
    [inherited, props.value, props.disableInheritance],
  );
  return <ButtonAriaContext.Provider value={value}>{props.children}</ButtonAriaContext.Provider>;
}
