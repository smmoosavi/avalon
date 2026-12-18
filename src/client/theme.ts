import { createTheme, type ThemeOptions } from '@mui/material/styles'

const defaults: ThemeOptions = {
  typography: {
    fontFamily: 'Inter, system-ui, sans-serif',
    button: { textTransform: 'none', fontWeight: 600, fontSize: '0.875rem' },
  },
  shape: { borderRadius: 6 },
  components: {
    MuiCssBaseline: {
      styleOverrides: (theme) => ({
        ':root': { fontSynthesis: 'none', textRendering: 'optimizeLegibility' },
        body: { minWidth: 320 },
        ':focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 3 },
      }),
    },
    MuiDialog: {
      styleOverrides: {
        paper: ({ theme }) => ({
          borderRadius: 12,
          [theme.breakpoints.down('sm')]: { margin: 10, width: 'calc(100% - 20px)', maxHeight: 'calc(100% - 20px)' },
        }),
      },
    },
    MuiDialogTitle: { styleOverrides: { root: { fontWeight: 700, lineHeight: 1.35 } } },
    MuiAlert: { styleOverrides: { message: { minWidth: 0, overflowWrap: 'anywhere' } } },
    MuiButton: {
      defaultProps: { variant: 'outlined', disableElevation: true, disableFocusRipple: true },
      styleOverrides: {
        root: ({ ownerState, theme }) => ({
          ...(!ownerState.fullWidth && { width: 'fit-content' }),
          whiteSpace: 'nowrap',
          '&.Mui-focusVisible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
        }),
      },
    },
  },
}

export const theme = createTheme({
  ...defaults,
  palette: {
    mode: 'light',
    primary: { main: '#195cc4' },
    background: { default: '#f3f6fa' },
    text: { primary: '#172e4a', secondary: '#50647d' },
    divider: '#d8e1ec',
    action: { disabled: '#69798e', disabledBackground: '#edf1f6' },
  },
})

export const darkTheme = createTheme({
  ...defaults,
  palette: { mode: 'dark', background: { default: '#121212', paper: '#1e1e1e' } },
})
