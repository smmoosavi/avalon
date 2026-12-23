import type { Meta, StoryFn } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { useState } from 'react';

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

export const AutoScroll: StoryFn<Props> = function AutoScroll() {
  const [output, setOutput] = useState(tn);
  return (
    <div style={{ height: 100 }}>
      <button onClick={() => setOutput(output + tn)}>Append output</button>
      <TerminalView fillHeight autoScroll role="region">{output}</TerminalView>
    </div>
  );
};
AutoScroll.play = async ({ canvas, userEvent }) => {
  const terminal = canvas.getByRole('region');
  const checkEnd = () => expect(Math.abs(terminal.scrollHeight - terminal.clientHeight - terminal.scrollTop)).toBeLessThan(1);
  expect(terminal.scrollTop).toBeGreaterThan(0);
  checkEnd();
  const append = canvas.getByRole('button', { name: 'Append output' });
  const resume = { name: /Scroll to end/ };
  for (const method of ['button', 'manual']) {
    terminal.scrollTop = (terminal.scrollHeight - terminal.clientHeight) / 2;
    const button = await canvas.findByRole('button', resume);
    const position = terminal.scrollTop;
    await userEvent.click(append);
    expect(terminal.scrollTop).toBe(position);

    if (method === 'button') await userEvent.click(button);
    else terminal.scrollTop = terminal.scrollHeight;
    await waitFor(() => expect(canvas.queryByRole('button', resume)).toBeNull());
    checkEnd();
    await userEvent.click(append);
    await waitFor(checkEnd);
  }
};
