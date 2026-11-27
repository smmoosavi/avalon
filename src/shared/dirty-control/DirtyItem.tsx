import { type PropsWithChildren } from 'react';

import { useDirtyItem } from './use-dirty-item';

interface OwnProps {
  when: boolean;
}

export type Props = PropsWithChildren<OwnProps>;

export function DirtyItem(props: Props) {
  const { when } = props;
  useDirtyItem(when);
  return null;
}
