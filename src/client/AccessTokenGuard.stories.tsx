import { useWire } from '@forminator/react-wire'
import { AccessControl, type AccessState } from './AccessControl'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, fn, waitFor } from 'storybook/test'
import { AccessTokenGuard } from './AccessTokenGuard'
import { CommandRunner, type CommandRunnerData } from './command-runner/CommandRunner'

const data = {
  list: fn(async () => []),
  start: fn(),
  stop: fn(),
  source: fn(),
} satisfies CommandRunnerData

function Example({ initialToken, toggle = false }: { initialToken: boolean; toggle?: boolean }) {
  const access$ = useWire<AccessState>(null, initialToken ? 'present' : 'missing')
  const [client] = useState(() => new QueryClient())
  function toggleAccess() {
    access$.setValue(access$.getValue() === 'present' ? 'missing' : 'present')
  }
  return <QueryClientProvider client={client}>
    {toggle && <button onClick={toggleAccess}>Toggle access</button>}
    <AccessControl access$={access$}>
      <AccessTokenGuard>
        <CommandRunner data={data} />
      </AccessTokenGuard>
    </AccessControl>
  </QueryClientProvider>
}

export default {
  title: 'App/AccessTokenGuard',
  parameters: { layout: 'fullscreen' },
  beforeEach: () => { data.list.mockClear() },
} satisfies Meta

export const MissingToken: StoryObj = {
  render: () => <Example initialToken={false} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'Connect to Command Center' })).toBeVisible()
    await expect(canvas.getByRole('status')).toHaveTextContent(
      'Open the full URL printed in the terminal when you started Command Center. It includes your access token.',
    )
    await expect(canvas.queryByRole('textbox')).not.toBeInTheDocument()
    await expect(canvas.queryByRole('button')).not.toBeInTheDocument()
    await expect(data.list).not.toHaveBeenCalled()
  },
}

export const PresentToken: StoryObj = {
  render: () => <Example initialToken />,
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Command')).toBeVisible()
    await expect(canvas.queryByText(/Open the full URL/)).not.toBeInTheDocument()
    await waitFor(() => expect(data.list).toHaveBeenCalled())
  },
}

export const TokenChanges: StoryObj = {
  render: () => <Example initialToken={false} toggle />,
  play: async ({ canvas, userEvent }) => {
    const toggle = canvas.getByRole('button', { name: 'Toggle access' })
    await expect(data.list).not.toHaveBeenCalled()
    await userEvent.click(toggle)
    await waitFor(() => expect(data.list).toHaveBeenCalled())
    await expect(canvas.getByLabelText('Command')).toBeVisible()
    await expect(canvas.queryByText(/Open the full URL/)).not.toBeInTheDocument()
    await userEvent.click(toggle)
    await expect(canvas.getByRole('status')).toHaveTextContent('Open the full URL')
    await expect(canvas.queryByLabelText('Command')).not.toBeInTheDocument()
  },
}
