import { useFn } from '@forminator/react-wire';
import { type PropsWithChildren, useCallback } from 'react';

import { DirtyProvider, useOptionalDirtyContext } from './DirtyContext';
import { ParentDirtyItem } from './ParentDirtyItem';
import { type DirtyWire } from './types';
import { useDirtyWire } from './use-dirty-wire';

interface OwnProps {
  dirty$?: DirtyWire;
  /** Override the context parent, e.g. across React roots. Omit to use context, or become a root if none exists. */
  parent$?: DirtyWire;
  /** Exclude this scope from parent dirty tracking and parent clean actions. */
  isolated?: boolean;
}

export type Props = PropsWithChildren<OwnProps>;

/** Tracks local items and participating descendants; clean actions stay within this subtree. */
export function DirtyControl(props: Props) {
  const { children, isolated = false } = props;
  const state$ = useDirtyWire(props.dirty$);
  const parent$ = useOptionalDirtyContext(props.parent$);

  useFn(
    isolated ? undefined : parent$,
    'clean',
    useCallback(() => state$.fns.clean(), [state$]),
  );

  return (
    <>
      {!isolated && parent$ && <ParentDirtyItem scope$={state$} parent$={parent$} />}
      <DirtyProvider value={state$}>{children}</DirtyProvider>
    </>
  );
}
