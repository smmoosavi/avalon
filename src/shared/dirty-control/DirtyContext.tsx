import { type PropsWithChildren, createContext, useContext } from 'react';

import { type DirtyWire } from './types';

export type DirtyContextType = DirtyWire;
export const DirtyContext = createContext<DirtyContextType | undefined>(undefined);

export function useOptionalDirtyContext(wire?: DirtyContextType): DirtyContextType | undefined {
  const context = useContext(DirtyContext);
  return wire ?? context;
}

export function useDirtyContext(wire?: DirtyContextType): DirtyContextType {
  const context = useOptionalDirtyContext(wire);
  if (context === undefined) {
    throw new Error('useDirtyContext must be used inside the <DirtyControl/>');
  }
  return context;
}

interface OwnProps {
  value: DirtyContextType;
}

type Props = PropsWithChildren<OwnProps>;

export function DirtyProvider(props: Props) {
  return <DirtyContext.Provider value={props.value}>{props.children}</DirtyContext.Provider>;
}
