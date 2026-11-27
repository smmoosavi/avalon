import type { Meta, StoryFn } from '@storybook/react-vite';
import { useCallback } from 'react';
import { action } from 'storybook/actions';

import { delay } from '../delay';
import { ModalControl } from '../modal';
import { OpenButton } from '../open-button';
import { CloseOnSuccess, OpenSubmitWireLogic } from '../open-submit';
import { useOpenWire } from '../open-wire';
import { type OnSubmit, useSubmit, useSubmitWire } from '../submit-wire';

import { ConfirmDialog, type Props } from './ConfirmDialog';

export default {
  title: 'Dialog/ConfirmDialog',
  component: ConfirmDialog,
  argTypes: {},
} as Meta;

const deleteAction = action('delete');

const Template: StoryFn<Props & { onSubmit: OnSubmit<void> }> = (args) => {
  const submit$ = useSubmitWire();
  useSubmit(submit$, args.onSubmit);
  return (
    <ModalControl submit$={submit$}>
      <CloseOnSuccess />
      <OpenSubmitWireLogic noCloseOnSubmitting />
      <ConfirmDialog {...args}>Are you sure to delete item?</ConfirmDialog>
      <OpenButton variant="contained" color="error">
        delete
      </OpenButton>
    </ModalControl>
  );
};

export const Simple = Template.bind({});
Simple.args = { onSubmit: deleteAction };

export const WithDelay = Template.bind({});
WithDelay.args = {
  onSubmit: async () => {
    await delay(1000);
    deleteAction();
  },
};

export const WithError = Template.bind({});
WithError.args = {
  onSubmit: () => {
    deleteAction('Failed to delete');
    throw new Error('Failed to delete');
  },
};

export const WithDelayAndError = Template.bind({});
WithDelayAndError.args = {
  onSubmit: async () => {
    await delay(1000);
    deleteAction('Failed to delete');
    throw new Error('Failed to delete');
  },
};

const ContentTemplate: StoryFn<Props> = (args) => {
  const open$ = useOpenWire(null, true);
  const submit$ = useSubmitWire();
  useSubmit(
    submit$,
    useCallback(() => {
      deleteAction();
    }, []),
  );
  return (
    <ModalControl submit$={submit$} open$={open$}>
      <CloseOnSuccess />
      <OpenSubmitWireLogic noCloseOnSubmitting />
      <ConfirmDialog {...args} />
      <OpenButton variant="contained" color="error">
        delete
      </OpenButton>
    </ModalControl>
  );
};

export const WithHeader = ContentTemplate.bind({});
WithHeader.args = {
  header: 'Delete item',
};
export const WithContent = ContentTemplate.bind({});
WithContent.args = {
  children: 'Are you sure to delete item?',
};
export const WithBoth = ContentTemplate.bind({});
WithBoth.args = {
  header: 'Delete item',
  children: 'Are you sure to delete item?',
};
export const WithEmptyStringHeader = ContentTemplate.bind({});
WithEmptyStringHeader.args = {
  header: '',
  children: 'Are you sure to delete item?',
};
export const WithColor = ContentTemplate.bind({});
WithColor.args = {
  header: 'Buy item',
  children: 'Are you sure to buy item?',
  color: 'primary',
};
export const WithoutHeaderAndContent = ContentTemplate.bind({});
WithoutHeaderAndContent.args = {};

export const WithCustomText = ContentTemplate.bind({});
WithCustomText.args = {
  children: 'Are you sure to delete item?',
  cancelText: 'No',
  confirmText: 'Yes',
};

import { ConfirmCancelAndLifecycle as lifecycle, CustomLabels as customLabels } from './story-examples';
export const Lifecycle = lifecycle;
export const CustomLabels = customLabels;
