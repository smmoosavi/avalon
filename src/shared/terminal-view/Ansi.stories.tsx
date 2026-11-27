import type { Meta, StoryFn } from '@storybook/react-vite';

import { Ansi, type Props } from './Ansi';
import { TerminalView } from './TerminalView';

export default {
  title: 'Terminal/Ansi',
  component: Ansi,
  argTypes: {},
} as Meta;

const Template: StoryFn<Props> = (args) => (
  <TerminalView>
    <Ansi {...args} />
  </TerminalView>
);

export const Simple = Template.bind({});
Simple.args = {
  text: 'Hello, World!',
};

export const Color = Template.bind({});
Color.args = {
  text: 'Hello, \u001b[31mWorld!\u001b[0m',
};

export const MultiColor = Template.bind({});
MultiColor.args = {
  text: '\u001b[31mHello, \u001b[32mWorld!\u001b[0m',
};

export const Bold = Template.bind({});
Bold.args = {
  text: 'Hello, \u001b[1mWorld!\u001b[0m',
};

export const Dim = Template.bind({});
Dim.args = {
  text: 'Hello, \u001b[2mWorld!\u001b[0m',
};

export const Underline = Template.bind({});
Underline.args = {
  text: 'Hello, \u001b[4mWorld!\u001b[0m',
};

export const Reverse = Template.bind({});
Reverse.args = {
  text: 'Hello, \u001b[7mWorld!\u001b[0m',
};

export const Hidden = Template.bind({});
Hidden.args = {
  text: 'Hello, \u001b[8mWorld!\u001b[0m',
};

export const Strike = Template.bind({});
Strike.args = {
  text: 'Hello, \u001b[9mWorld!\u001b[0m',
};

export const Foreground = Template.bind({});
Foreground.args = {
  text: 'Hello, \u001b[31mWorld!\u001b[0m',
};

export const Background = Template.bind({});
Background.args = {
  text: 'Hello, \u001b[41mWorld!\u001b[0m',
};

export const ForegroundBackground = Template.bind({});
ForegroundBackground.args = {
  text: 'Hello, \u001b[37;41mWorld!\u001b[0m',
};

export const ForegroundBackgroundBold = Template.bind({});
ForegroundBackgroundBold.args = {
  text: 'Hello, \u001b[37;41;1mWorld!\u001b[0m',
};

import * as checks from './ansi-checks';
export const ColorsAndReset = checks.ColorsAndReset;
export const Decorations = checks.Decorations;
export const LiteralUntrustedOutput = checks.LiteralUntrustedOutput;
export const LongMultilineOutput = checks.LongMultilineOutput;
