import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { TerminalView, Ansi } from './index';

const meta = { title: 'Ansi', component: Ansi, render: args => <TerminalView data-testid="terminal"><Ansi {...args} /></TerminalView> } satisfies Meta<typeof Ansi>;

type Story = StoryObj<typeof meta>;
export const ColorsAndReset: Story = {
  render: meta.render,
  args: { text: '\u001b[31mred\u001b[32mgreen\u001b[0mplain\n\u001b[37;41mbackground\u001b[0m' },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('red')).toHaveStyle({ color: 'rgb(187, 0, 0)' });
    await expect(canvas.getByText('green')).toHaveStyle({ color: 'rgb(0, 187, 0)' });
    await expect(canvas.getByText('plain')).toHaveStyle({ color: 'rgb(129, 199, 132)' });
    await expect(canvas.getByText('background')).toHaveStyle({ backgroundColor: 'rgb(187, 0, 0)' });
    await expect(canvas.getByTestId('terminal')).toHaveStyle({ whiteSpace: 'pre-wrap', overflowWrap: 'break-word' });
  },
};
export const Decorations: Story = {
  render: meta.render,
  args: { text: '\u001b[1mbold\u001b[0m \u001b[2mdim\u001b[0m \u001b[3mitalic\u001b[0m \u001b[4munderline\u001b[0m \u001b[9mstrike\u001b[0m \u001b[8mhidden\u001b[0m plain' },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('bold')).toHaveStyle({ fontWeight: '900' });
    await expect(canvas.getByText('dim')).toHaveStyle({ opacity: '0.5' });
    await expect(canvas.getByText('italic')).toHaveStyle({ fontStyle: 'italic' });
    await expect(canvas.getByText('underline')).toHaveStyle({ textDecoration: 'underline' });
    await expect(canvas.getByText('strike')).toHaveStyle({ textDecoration: 'line-through' });
    await expect(canvas.getByText('hidden')).not.toBeVisible();
    await expect(canvas.getByText('plain')).toHaveStyle({ fontWeight: '400' });
  },
};
export const LiteralUntrustedOutput: Story = {
  render: meta.render,
  args: { text: '<script>window.compromised = true</script>\n\u001b[31m<img src=x onerror="alert(1)">\u001b[0m\n& <b>literal</b>' },
  play: async ({ canvas }) => {
    const terminal = canvas.getByTestId('terminal');
    await expect(terminal.textContent).toBe('<script>window.compromised = true</script>\n<img src=x onerror="alert(1)">\n& <b>literal</b>');
    await expect(terminal.querySelector('script,img,b')).toBeNull();
  },
};
export const LongMultilineOutput: Story = {
  render: meta.render,
  args: { text: ('A long line '+ 'word'.repeat(100) + '\n').repeat(4) },
  play: async ({ canvas, args }) => {
    await expect(canvas.getByTestId('terminal').textContent).toBe(args.text);
  },
};
