import type { Meta, StoryFn } from '@storybook/react-vite';

import { type Props, TerminalView } from './TerminalView';

export default {
  title: 'Terminal/TerminalView',
  component: TerminalView,
  argTypes: {
    children: {
      control: { type: 'text' },
    },
  },
} as Meta;

const Template: StoryFn<Props> = (args) => <TerminalView {...args} />;

export const Simple = Template.bind({});
Simple.args = {};

export const WithText = Template.bind({});
WithText.args = {
  children: 'this is some text.',
};

let t = 'this is very very long text.';
let ts = t + t + t + t + t + t + t + t + t + t + '\n';
let tn = ts + ts + ts + ts;

export const WithLongText = Template.bind({});
WithLongText.args = {
  children: tn,
};
