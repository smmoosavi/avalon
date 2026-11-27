import { createTheme } from '@mui/material/styles'

export const theme = createTheme({
  palette: { mode: 'light' },
  typography: {
    fontFamily: 'Inter, system-ui, sans-serif',
    button: { textTransform: 'none', fontWeight: 400, fontSize: '1rem' },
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
    MuiButton: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: {
        root: ({ ownerState }) => ownerState.fullWidth ? {} : { width: 'fit-content' },
      },
    },
  },
})
