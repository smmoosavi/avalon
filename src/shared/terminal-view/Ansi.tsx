import { type PropsWithChildren } from 'react';

import { ansiRender } from './ansi-render';

interface OwnProps {
  text: string;
}

export type Props = PropsWithChildren<OwnProps>;

export function Ansi(props: Props) {
  return ansiRender(props.text);
}
