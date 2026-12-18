import type { Preview } from '@storybook/react-vite'
import { MuiThemeProvider } from '../src/client/AppThemeProvider'

const preview: Preview = {
  decorators: [
    (Story, { parameters }) => parameters.appTheme ? <Story /> : (
      <MuiThemeProvider><Story /></MuiThemeProvider>
    ),
  ],
  parameters: {
    layout: 'padded',
    // Keep the theme's canvas background rather than a toolbar override.
    backgrounds: { disable: true },
  },
}

export default preview
