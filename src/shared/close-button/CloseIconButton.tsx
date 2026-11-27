import { type PropsWithChildren } from 'react';

import { BaseIconButton, type BaseIconButtonProps } from '../base-button';
import { type OpenWire } from '../open-wire';

import { CloseButtonStateProvider } from './CloseButtonStateProvider';

interface OwnProps extends Omit<BaseIconButtonProps, 'onClick'> {
  open$?: OpenWire;
}

export type Props = PropsWithChildren<OwnProps>;

export function CloseIconButton(props: Props) {
  const { open$, ...buttonProps } = props;
  return (
    <CloseButtonStateProvider open$={open$}>
      <BaseIconButton {...buttonProps} />
    </CloseButtonStateProvider>
  );
}
