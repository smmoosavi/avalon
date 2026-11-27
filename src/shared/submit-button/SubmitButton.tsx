import { type PropsWithChildren } from 'react';

import { BaseButton, type BaseButtonProps } from '../base-button';
import { type SubmitWire } from '../submit-wire';

import { SubmitButtonStateProvider } from './SubmitButtonStateProvider';

interface OwnProps extends Omit<BaseButtonProps, 'onClick'> {
  submit$?: SubmitWire;
}

export type Props = PropsWithChildren<OwnProps>;

export function SubmitButton(props: Props) {
  const { submit$, ...buttonProps } = props;

  return (
    <SubmitButtonStateProvider submit$={submit$}>
      <BaseButton {...buttonProps} />
    </SubmitButtonStateProvider>
  );
}
