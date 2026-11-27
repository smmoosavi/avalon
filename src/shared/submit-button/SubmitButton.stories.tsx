import { expect, waitFor } from "storybook/test";
import { useFn } from '@forminator/react-wire';
import type { Meta, StoryFn, StoryObj } from '@storybook/react-vite';
import { useCallback } from 'react';
import { action } from 'storybook/actions';

import { delay } from '../delay';
import { SubmitControl, useSubmit, useSubmitWire, useSubmitWireContext } from '../submit-wire';

import { type Props, SubmitButton } from './SubmitButton';

export default {
  title: 'Button/SubmitButton',
  component: SubmitButton,
  argTypes: {},
  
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
    <SubmitButton {...args} submit$={submit$}>
      wait for 1s
    </SubmitButton>
  );
};

export const Simple = Template.bind({});
Simple.args = {
  variant: 'contained',
  color: 'primary',
};

export const Disabled = Template.bind({});
Disabled.args = {
  variant: 'contained',
  color: 'primary',
  disabled: true,
};

const TemplateWithControl: StoryFn<Props> = (args) => {
  return (
    <SubmitControl>
      <SubmitButton {...args}>wait for 1s</SubmitButton>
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
      <SubmitButton {...args} submit$={submit$}>
        submit
      </SubmitButton>
    </>
  );
};

export const WidthReturnType = TemplateWidthReturnType.bind({});

import { SubmitExample, lifecycle } from './story-examples';
export const Lifecycle: StoryObj = { render: () => <SubmitExample  />, play: lifecycle };
export const FastSubmit: StoryObj = {
  render: () => <SubmitExample fast />,
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole('button', { name: 'Save changes' });
    const rect = button.getBoundingClientRect();
    await userEvent.click(button);
    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('saved 42'));
    await expect(button).toBeEnabled();
    await expect(button).toHaveAccessibleName('Save changes');
    await expect(button.getBoundingClientRect().width).toBe(rect.width);
    await expect(button.getBoundingClientRect().height).toBe(rect.height);
  },
};
