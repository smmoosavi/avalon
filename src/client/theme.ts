import { createTheme } from '@mui/material/styles'

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#a4caff' },
    background: { default: '#10151c', paper: '#171f2a' },
    text: { primary: '#dce4ee', secondary: '#98a8bc' },
    divider: '#2b3747',
    success: { main: '#87dfb4' },
    error: { main: '#ffaaaa' },
  },
  typography: {
    fontFamily: 'Inter, system-ui, sans-serif',
    button: { textTransform: 'none', fontWeight: 400, fontSize: '1rem' },
  },
  shape: { borderRadius: 6 },
  components: {
    MuiButton: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: {
        root: {
          width: 'fit-content',
          padding: '10px 14px',
          lineHeight: 'normal',
          color: '#e6effb',
          backgroundColor: '#253d5d',
          borderColor: '#607fa7',
          '&:hover': { backgroundColor: '#315079' },
        },
      },
    },
  },
})
