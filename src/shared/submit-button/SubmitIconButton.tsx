import { type PropsWithChildren } from 'react';

import { BaseIconButton, type BaseIconButtonProps } from '../base-button';
import { type SubmitWire } from '../submit-wire';

import { SubmitButtonStateProvider } from './SubmitButtonStateProvider';

interface OwnProps extends Omit<BaseIconButtonProps, 'onClick'> {
  submit$?: SubmitWire;
}

export type Props = PropsWithChildren<OwnProps>;

export function SubmitIconButton(props: Props) {
  const { submit$, ...buttonProps } = props;

  return (
    <SubmitButtonStateProvider submit$={submit$}>
      <BaseIconButton {...buttonProps} />
    </SubmitButtonStateProvider>
  );
}
