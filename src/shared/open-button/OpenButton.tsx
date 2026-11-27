import { type PropsWithChildren } from 'react';

import { BaseButton, type BaseButtonProps } from '../base-button';
import { type OpenWire } from '../open-wire';

import { OpenButtonStateProvider } from './OpenButtonStateProvider';

interface OwnProps extends Omit<BaseButtonProps, 'onClick'> {
  open$?: OpenWire;
}

export type Props = PropsWithChildren<OwnProps>;

export function OpenButton(props: Props) {
  const { open$, ...buttonProps } = props;
  return (
    <OpenButtonStateProvider open$={open$}>
      <BaseButton {...buttonProps} />
    </OpenButtonStateProvider>
  );
}
