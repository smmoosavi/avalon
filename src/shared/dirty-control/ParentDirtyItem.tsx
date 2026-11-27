import { useWireValue } from '@forminator/react-wire';

import { type DirtyWire } from './types';
import { useDirtyItem } from './use-dirty-item';
import { useDirtySelector } from './use-dirty-value';

interface Props {
  scope$: DirtyWire;
  parent$: DirtyWire;
}

/** Represents a child scope as one dirty item in its resolved parent. */
export function ParentDirtyItem(props: Props) {
  const dirty = useWireValue(useDirtySelector(props.scope$));
  useDirtyItem(dirty, props.parent$);
  return null;
}
