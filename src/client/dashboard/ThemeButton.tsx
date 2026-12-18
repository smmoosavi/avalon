import { Button } from '@mui/material'
import { useThemeMode } from '../AppThemeProvider'

const labels = { light: 'Light', dark: 'Dark', auto: 'Auto' }
const nextMode = { light: 'dark', dark: 'auto', auto: 'light' } as const

export function ThemeButton() {
  const { mode, setMode } = useThemeMode()
  const next = nextMode[mode]
  return <Button size="small" title={`Switch to ${labels[next]}`} sx={{ minWidth: 108 }}
    onClick={() => setMode(next)}>
    Theme: {labels[mode]}
  </Button>
}
