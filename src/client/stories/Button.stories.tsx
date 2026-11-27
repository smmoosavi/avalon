import Button from '@mui/material/Button'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'

const meta = {
  title: 'MUI/Button',
  component: Button,
  args: {
    children: 'Save changes',
    color: 'primary',
    size: 'medium',
    disabled: false,
    onClick: fn(),
  },
  argTypes: {
    children: { control: 'text' },
    variant: { control: 'select', options: ['text', 'outlined', 'contained'] },
    color: {
      control: 'select',
      options: ['primary', 'secondary', 'success', 'error', 'info', 'warning', 'inherit'],
    },
    size: { control: 'inline-radio', options: ['small', 'medium', 'large'] },
    disabled: { control: 'boolean' },
  },
  parameters: {
    controls: { include: ['children', 'variant', 'color', 'size', 'disabled'] },
  },
  play: async ({ canvas, args, userEvent }) => {
    const button = canvas.getByRole('button', { name: String(args.children) })
    await expect(button).toBeVisible()
    // Computed browser styles verify the real shared theme and CssBaseline.
    await expect(document.body).toHaveStyle({ backgroundColor: 'rgb(16, 21, 28)' })
    await expect(document.documentElement).toHaveStyle({ colorScheme: 'dark' })
    await expect(button).toHaveStyle({ fontWeight: '400' })

    if (args.disabled) {
      await expect(button).toBeDisabled()
      await userEvent.tab()
      await expect(button).not.toHaveFocus()
      await userEvent.keyboard('{Enter}')
      await expect(args.onClick).not.toHaveBeenCalled()
    } else {
      await expect(button).toBeEnabled()
      await userEvent.click(button)
      await expect(args.onClick).toHaveBeenCalledOnce()
    }
    await expect(button).toHaveAccessibleName(String(args.children))
  },
} satisfies Meta<typeof Button>

export default meta
type Story = StoryObj<typeof meta>

// No variant prop: exercise the shared theme's default outlined button.
export const ThemeDefault = {} satisfies Story
export const Outlined = { args: { variant: 'outlined' } } satisfies Story
export const Contained = { args: { variant: 'contained' } } satisfies Story
export const Text = { args: { variant: 'text' } } satisfies Story
export const Disabled = { args: { disabled: true } } satisfies Story
export const Small = { args: { size: 'small' } } satisfies Story
export const Large = { args: { size: 'large' } } satisfies Story
