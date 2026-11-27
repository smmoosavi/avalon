import { Stack } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn} from 'storybook/test';
import { BaseButton, BaseIconButton } from '../base-button';
import { ButtonStateProvider, ButtonAriaContextProvider, MergeButtonState } from '../button-state';

const clicked = fn();
function StateExample() {
  return <ButtonStateProvider onClick={clicked} variant="contained">
    <ButtonAriaContextProvider value={{ 'aria-label': 'Inherited', 'aria-describedby': 'hint' }}>
      <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
      <span id="hint">Help text</span>
      <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
      <BaseButton>Action</BaseButton>
      <ButtonAriaContextProvider value={{ 'aria-label': 'Nested' }}><BaseIconButton><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2L5.8 21 7 14.2 2 9.3l6.9-1z" /></svg></BaseIconButton></ButtonAriaContextProvider>
      <BaseButton aria-label="Explicit">Explicit</BaseButton>
      <MergeButtonState disabled><BaseButton aria-label="Disabled" disabled={false}>Disabled</BaseButton></MergeButtonState>
      </Stack>
      </Stack>
    </ButtonAriaContextProvider>
  </ButtonStateProvider>;
}
export default { title: 'Button/ButtonState' } satisfies Meta;
export const ContextAndAria: StoryObj = {
  render: () => <StateExample />,
  beforeEach: () => { clicked.mockClear(); },
  play: async ({ canvas, userEvent }) => {
    const action = canvas.getByRole('button', { name: 'Inherited' });
    await expect(action).toHaveAccessibleDescription('Help text');
    await expect(action).toHaveClass('MuiButton-contained');
    await expect(canvas.getByRole('button', { name: 'Nested' })).toHaveAccessibleDescription('Help text');
    const iconButton = canvas.getByRole('button', { name: 'Nested' });
    await expect(iconButton).toHaveStyle({ borderRadius: '50%' });
    await expect(iconButton.getBoundingClientRect().width).toBe(iconButton.getBoundingClientRect().height);
    await expect(canvas.getByRole('button', { name: 'Explicit' })).toBeEnabled();
    await expect(canvas.getByText('Disabled').closest('button')).toBeDisabled();
    await userEvent.click(action);
    await expect(clicked).toHaveBeenCalledOnce();
  },
};
