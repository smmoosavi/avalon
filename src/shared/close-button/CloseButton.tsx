import { type PropsWithChildren } from 'react';

import { BaseButton, type BaseButtonProps } from '../base-button';
import { type OpenWire } from '../open-wire';

import { CloseButtonStateProvider } from './CloseButtonStateProvider';

interface OwnProps extends Omit<BaseButtonProps, 'onClick'> {
  open$?: OpenWire;
}

export type Props = PropsWithChildren<OwnProps>;

export function CloseButton(props: Props) {
  const { open$, ...buttonProps } = props;
  return (
    <CloseButtonStateProvider open$={open$}>
      <BaseButton {...buttonProps} />
    </CloseButtonStateProvider>
  );
}
