import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material'
import type { Input } from '../../shared/command-configuration'

function clearOnUnmount(form: HTMLFormElement | null) {
  if (form) return () => form.reset()
}

export function CommandInputDialog({ title, inputs, cancel, submit }: {
  title: string
  inputs: Record<string, Input>
  cancel: () => void
  submit: (values: Record<string, string>) => void
}) {
  const fields = Object.entries(inputs)
  return <Dialog open onClose={cancel} fullWidth maxWidth="xs">
    <form ref={clearOnUnmount} autoComplete="off" method="post" onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      submit(Object.fromEntries(fields.map(([key]) => [key, data.get(`input-${key}`) as string])))
    }}>
      <DialogTitle sx={{ overflowWrap: 'anywhere' }}>Run {title}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ py: 1 }}>
          {fields.map(([key, { label, secret }], index) =>
            <TextField key={key} name={`input-${key}`} label={label} required autoFocus={index === 0}
              type={secret ? 'password' : 'text'} autoComplete={secret ? 'new-password' : 'off'}
              slotProps={{ htmlInput: { spellCheck: false, autoCapitalize: 'none' } }} />)}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={cancel}>Cancel</Button>
        <Button variant="contained" type="submit">Run</Button>
      </DialogActions>
    </form>
  </Dialog>
}
