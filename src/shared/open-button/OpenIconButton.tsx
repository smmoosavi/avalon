import { type PropsWithChildren } from 'react';

import { BaseIconButton, type BaseIconButtonProps } from '../base-button';
import { type OpenWire } from '../open-wire';

import { OpenButtonStateProvider } from './OpenButtonStateProvider';

interface OwnProps extends Omit<BaseIconButtonProps, 'onClick'> {
  open$?: OpenWire;
}

export type Props = PropsWithChildren<OwnProps>;

export function OpenIconButton(props: Props) {
  const { open$, ...buttonProps } = props;
  return (
    <OpenButtonStateProvider open$={open$}>
      <BaseIconButton {...buttonProps} />
    </OpenButtonStateProvider>
  );
}
