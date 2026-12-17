import { Box, Chip } from '@mui/material'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { Filler } from './index'

const meta = {
  title: 'Layout/Filler',
  component: Filler,
  decorators: [
    Story => <Box data-testid="frame" sx={{ width: 360, maxWidth: '100%', height: 180 }}><Story /></Box>,
  ],
} satisfies Meta<typeof Filler>
export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {
  play: async ({ canvas }) => {
    const frame = canvas.getByTestId('frame')
    const filler = frame.firstElementChild!
    await expect(filler).toBeEmptyDOMElement()
    await expect(filler.getBoundingClientRect().width).toBe(frame.clientWidth)
    await expect(filler.getBoundingClientRect().height).toBe(frame.clientHeight)
  },
}

export const Text: Story = {
  args: { children: 'Reserved space' },
  play: async ({ canvas }) => {
    const frame = canvas.getByTestId('frame').getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(canvas.getByText('Reserved space'))
    const text = range.getBoundingClientRect()
    await expect(text.left).toBe(frame.left)
    await expect(text.top).toBeLessThan(frame.top + text.height)
  },
}

export const Centered: Story = {
  args: { center: true, children: <span>Reserved space</span> },
  play: async ({ canvas }) => {
    const frame = canvas.getByTestId('frame').getBoundingClientRect()
    const label = canvas.getByText('Reserved space').getBoundingClientRect()
    await expect(label.left - frame.left).toBeCloseTo(frame.right - label.right, 0)
    await expect(label.top - frame.top).toBeCloseTo(frame.bottom - label.bottom, 0)
  },
}

export const CustomContent: Story = {
  args: {
    center: true,
    children: <Chip label="Preview" color="primary" />,
    sx: [{ boxShadow: 'none' }, theme => ({ bgcolor: theme.palette.action.selected, backgroundImage: 'none' })],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Preview')).toBeVisible()
    await expect(canvas.getByTestId('frame').firstElementChild).toHaveStyle({ boxShadow: 'none', backgroundImage: 'none' })
  },
}

export const Nested: Story = {
  args: {
    center: true,
    children: <Filler center sx={{ width: '50%', height: '50%', bgcolor: 'background.paper' }}>Inner space</Filler>,
  },
  play: async ({ canvas }) => {
    const frame = canvas.getByTestId('frame').getBoundingClientRect()
    const inner = canvas.getByText('Inner space').getBoundingClientRect()
    await expect(inner.width).toBe(frame.width / 2)
    await expect(inner.height).toBe(frame.height / 2)
    await expect(inner.left - frame.left).toBe(frame.width / 4)
    await expect(inner.top - frame.top).toBe(frame.height / 4)
  },
}
