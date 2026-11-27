import { expect, waitFor } from 'storybook/test';
import { useFn } from '@forminator/react-wire';
const CachedIcon = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 4a8 8 0 1 0 8 8h-2a6 6 0 1 1-2-4.5L13 11h8V3l-3.6 3.6A8 8 0 0 0 12 4Z" /></svg>;
import type { Meta, StoryFn, StoryObj } from '@storybook/react-vite';
import { useCallback } from 'react';
import { action } from 'storybook/actions';

import { delay } from '../delay';
import { SubmitControl, useSubmit, useSubmitWire, useSubmitWireContext } from '../submit-wire';

import { type Props, SubmitIconButton } from './SubmitIconButton';

export default {
  title: 'Button/SubmitIconButton',
  component: SubmitIconButton,
  argTypes: {},
  args: { 'aria-label': 'Submit' },
  play: async ({ canvas, args, userEvent }) => {
    const button = canvas.getByRole('button');
    if (args.disabled) {
      await expect(button).toBeDisabled();
    } else {
      await userEvent.click(button);
      await expect(button).toBeDisabled();
      await waitFor(() => expect(button).toBeEnabled(), { timeout: 2500 });
    }
  },
} satisfies Meta<Props>;

const SampleSubmit = () => {
  const submit$ = useSubmitWireContext();
  useSubmit(
    submit$,
    useCallback(async () => {
      await delay(1000);
    }, []),
  );
  return null;
};

const Template: StoryFn<Props> = (args) => {
  const submit$ = useSubmitWire();
  useSubmit(
    submit$,
    useCallback(async () => {
      await delay(1000);
    }, []),
  );
  return (
    <SubmitIconButton {...args} submit$={submit$}>
      <CachedIcon />
    </SubmitIconButton>
  );
};

export const Simple = Template.bind({});
Simple.args = {
  color: 'primary',
};

export const Disabled = Template.bind({});
Disabled.args = {
  color: 'primary',
  disabled: true,
};

const TemplateWithControl: StoryFn<Props> = (args) => {
  return (
    <SubmitControl>
      <SubmitIconButton {...args}>
        <CachedIcon />
      </SubmitIconButton>
      <SampleSubmit />
    </SubmitControl>
  );
};
export const WithControl = TemplateWithControl.bind({});
WithControl.args = {
  color: 'primary',
};

const resultAction = action('result');

const TemplateWidthReturnType: StoryFn<Props> = (args) => {
  const submit$ = useSubmitWire<number>();
  useFn(submit$, 'success', (r) => {
    resultAction(r);
  });
  useSubmit(
    submit$,
    useCallback(async () => {
      await delay(1000);
      return 5;
    }, []),
  );
  return (
    <>
      <SubmitIconButton {...args} submit$={submit$}>
        <CachedIcon />
      </SubmitIconButton>
    </>
  );
};

export const WidthReturnType = TemplateWidthReturnType.bind({});

import { SubmitExample, lifecycle } from './story-examples';
export const Lifecycle: StoryObj = { render: () => <SubmitExample icon />, play: lifecycle };
