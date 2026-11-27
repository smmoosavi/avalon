import { type PropsWithChildren, createContext, useContext } from 'react';

import { type SubmitWire } from './submit-wire';

export type SubmitWireContextType<R> = SubmitWire<R>;
export const UseSubmitWireContext = createContext<SubmitWireContextType<any> | undefined>(undefined);

export function useSubmitWireContext<R = any>(value?: SubmitWireContextType<R>): SubmitWireContextType<R> {
  const context = useContext(UseSubmitWireContext);
  if (value) {
    return value;
  }
  if (context === undefined) {
    throw new Error('useUseSubmitWireContext must be used inside the <UseSubmitWireContextProvider/>');
  }
  return context;
}

interface OwnProps<R> {
  value: SubmitWireContextType<R>;
}

type Props<R> = PropsWithChildren<OwnProps<R>>;

export function SubmitWireContextProvider<R>(props: Props<R>) {
  return <UseSubmitWireContext.Provider value={props.value}>{props.children}</UseSubmitWireContext.Provider>;
}
