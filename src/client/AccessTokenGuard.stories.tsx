import { useWire } from '@forminator/react-wire'
import { AccessControl, type AccessState } from './AccessControl'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect } from 'react'
import { expect, fn, waitFor } from 'storybook/test'
import { AccessTokenGuard } from './AccessTokenGuard'

const mounted = fn()
const unmounted = fn()

function ProtectedContent() {
  useEffect(() => {
    mounted()
    return () => { unmounted() }
  }, [])
  return <p>Protected content</p>
}

function Example({ initialToken, toggle = false }: { initialToken: boolean; toggle?: boolean }) {
  const access$ = useWire<AccessState>(null, initialToken ? 'present' : 'missing')
  function toggleAccess() {
    access$.setValue(access$.getValue() === 'present' ? 'missing' : 'present')
  }
  return <AccessControl access$={access$}>
    {toggle && <button onClick={toggleAccess}>Toggle access</button>}
    <AccessTokenGuard>
      <ProtectedContent />
    </AccessTokenGuard>
  </AccessControl>
}

export default {
  title: 'App/AccessTokenGuard',
  parameters: { layout: 'fullscreen' },
  beforeEach: () => {
    mounted.mockClear()
    unmounted.mockClear()
  },
} satisfies Meta

export const MissingToken: StoryObj = {
  render: () => <Example initialToken={false} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'Connect to Command Center' })).toBeVisible()
    await expect(canvas.getByRole('status')).toHaveTextContent(
      'Open the full URL printed in the terminal when you started Command Center. It includes your access token.',
    )
    await expect(canvas.queryByText('Protected content')).not.toBeInTheDocument()
    await expect(canvas.queryByRole('button')).not.toBeInTheDocument()
    await expect(mounted).not.toHaveBeenCalled()
  },
}

export const PresentToken: StoryObj = {
  render: () => <Example initialToken />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Protected content')).toBeVisible()
    await expect(canvas.queryByText(/Open the full URL/)).not.toBeInTheDocument()
    await waitFor(() => expect(mounted).toHaveBeenCalled())
  },
}

export const TokenChanges: StoryObj = {
  render: () => <Example initialToken={false} toggle />,
  play: async ({ canvas, userEvent }) => {
    const toggle = canvas.getByRole('button', { name: 'Toggle access' })
    await expect(mounted).not.toHaveBeenCalled()
    await userEvent.click(toggle)
    await waitFor(() => expect(mounted).toHaveBeenCalled())
    await expect(canvas.getByText('Protected content')).toBeVisible()
    await expect(canvas.queryByText(/Open the full URL/)).not.toBeInTheDocument()
    unmounted.mockClear()
    await userEvent.click(toggle)
    await expect(canvas.getByRole('status')).toHaveTextContent('Open the full URL')
    await expect(canvas.queryByText('Protected content')).not.toBeInTheDocument()
    await waitFor(() => expect(unmounted).toHaveBeenCalled())
  },
}
