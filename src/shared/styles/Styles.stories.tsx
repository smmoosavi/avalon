import { Box } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { createStyles, mapResponsive, mergeSx, resolveResponsive, useResponsiveValue } from './index';
import { useTheme } from '@mui/material/styles';
import { useId } from '../id-utils';

function ResponsiveExample() {
  const theme = useTheme();
  const value = useResponsiveValue({ xs: 'small', md: 'large' });
  const id = useId('example-');
  const styles = createStyles({ box: { padding: 2 } });
  return <Box id={id} sx={mergeSx(styles.box, { color: 'primary.main', display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr)', gap: 2 })}>
    <span>Responsive value</span><output>{value}</output>
    <span>Resolved value</span><span data-testid="resolved">{resolveResponsive({ xs: 'small', md: 'large' }, theme)}</span>
    <span>Mapped values</span><span data-testid="mapped">{JSON.stringify(mapResponsive([1, null, 3], n => n * 2))}</span>
  </Box>;
}
export default { title: 'Styles/Responsive', component: ResponsiveExample } satisfies Meta<typeof ResponsiveExample>;
export const Responsive: StoryObj<typeof ResponsiveExample> = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status').textContent).toBe(canvas.getByTestId('resolved').textContent);
    await expect(canvas.getByTestId('mapped')).toHaveTextContent('[2,null,6]');
  },
};
