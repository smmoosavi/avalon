import { createContext, useContext, useState, type ReactNode } from 'react'
import CssBaseline from '@mui/material/CssBaseline'
import { ThemeProvider } from '@mui/material/styles'
import { useMediaQuery } from '@mui/material'
import { darkTheme, theme } from './theme'

type Mode = 'light' | 'dark' | 'auto'
const ThemeMode = createContext<{ mode: Mode; setMode: (mode: Mode) => void } | null>(null)

export function useThemeMode() {
  const value = useContext(ThemeMode)
  if (!value) throw new Error('Missing AppThemeProvider')
  return value
}

function readMode(key: string | null): Mode {
  try {
    const saved = key && localStorage.getItem(key)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Storage can be blocked even when reading.
  }
  return 'auto'
}

export function AppThemeProvider({ children, storageKey = 'command-center-theme' }: {
  children: ReactNode
  storageKey?: string | null
}) {
  const [mode, select] = useState(() => readMode(storageKey))
  const systemDark = useMediaQuery(mode === 'auto' ? '(prefers-color-scheme: dark)' : 'not all')
  const dark = mode === 'auto' ? systemDark : mode === 'dark'

  function setMode(next: Mode) {
    select(next)
    try {
      if (storageKey) localStorage.setItem(storageKey, next)
    } catch {
      // Keep the selection for this session.
    }
  }

  return <ThemeMode.Provider value={{ mode, setMode }}>
    <MuiThemeProvider dark={dark}>{children}</MuiThemeProvider>
  </ThemeMode.Provider>
}

export function MuiThemeProvider({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return <ThemeProvider theme={dark ? darkTheme : theme}>
    <CssBaseline enableColorScheme />
    {children}
  </ThemeProvider>
}
