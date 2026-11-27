import { type PropsWithChildren, createContext, useContext } from 'react';

import { type OpenWire } from './OpenWire';

export type OpenWireContextType = OpenWire;
export const UseOpenWireContext = createContext<OpenWireContextType | undefined>(undefined);

export function useOpenWireContext(value?: OpenWireContextType): OpenWireContextType {
  const context = useContext(UseOpenWireContext);
  if (value) {
    return value;
  }
  if (context === undefined) {
    throw new Error('useUseOpenWireContext must be used inside the <UseOpenWireContextProvider/>');
  }
  return context;
}

interface OwnProps {
  value: OpenWireContextType;
}

type Props = PropsWithChildren<OwnProps>;

export function OpenWireContextProvider(props: Props) {
  return <UseOpenWireContext.Provider value={props.value}>{props.children}</UseOpenWireContext.Provider>;
}
