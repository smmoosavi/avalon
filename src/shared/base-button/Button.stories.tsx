import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { BaseButton } from './index';

const variants = ['text', 'outlined', 'contained'] as const;
const colors = ['primary', 'secondary', 'success', 'error', 'info', 'warning', 'inherit'] as const;
const sizes = ['small', 'medium', 'large'] as const;

function ButtonGallery() {
  return (
    <Box sx={{ display: 'grid', gap: 4, maxWidth: 900 }}>
      <Typography component="h1" variant="h5">Button variants, colors and sizes</Typography>
      {variants.map(variant => (
        <Box component="section" key={variant} aria-labelledby={`button-${variant}`}>
          <Typography component="h2" variant="h6" id={`button-${variant}`} sx={{ mb: 1, textTransform: 'capitalize' }}>
            {variant}
          </Typography>
          <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 1 }}>
            <Table aria-label={`${variant} buttons`} sx={{ minWidth: 520, tableLayout: 'fixed' }}>
              <TableHead>
                <TableRow>
                  <TableCell>Color</TableCell>
                  {sizes.map(size => <TableCell key={size} sx={{ textTransform: 'capitalize' }}>{size}</TableCell>)}
                </TableRow>
              </TableHead>
              <TableBody>
                {colors.map(color => (
                  <TableRow key={color} sx={{ '&:last-child td, &:last-child th': { borderBottom: 0 } }}>
                    <TableCell component="th" scope="row" sx={{ color: 'text.secondary' }}>{color}</TableCell>
                    {sizes.map(size => (
                      <TableCell key={size} sx={{ height: 76 }}>
                        <BaseButton variant={variant} color={color} size={size} aria-label={`${color} ${variant} ${size}`}>
                          Button
                        </BaseButton>
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      ))}
    </Box>
  );
}

export default {
  title: 'Button/Overview',
  component: BaseButton,
} satisfies Meta<typeof BaseButton>;

export const AllVariantsColorsAndSizes: StoryObj<typeof BaseButton> = {
  render: () => <ButtonGallery />,
  play: async ({ canvas }) => {
    for (const size of sizes) {
      const outlined = canvas.getByRole('button', { name: 'primary outlined ' + size });
      await expect(outlined).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0)', borderStyle: 'solid', borderWidth: '1px' });
    }
    for (const variant of variants) {
      const small = canvas.getByRole('button', { name: 'primary ' + variant + ' small' }).getBoundingClientRect();
      const medium = canvas.getByRole('button', { name: 'primary ' + variant + ' medium' }).getBoundingClientRect();
      const large = canvas.getByRole('button', { name: 'primary ' + variant + ' large' }).getBoundingClientRect();
      await expect(medium.height).toBeGreaterThan(small.height);
      await expect(large.height).toBeGreaterThan(medium.height);
      await expect(large.width).toBeGreaterThan(medium.width);
    }
  },
};

export const LoadingPositions: StoryObj<typeof BaseButton> = {
  render: () => (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
      {(['start', 'center', 'end'] as const).map(position => (
        <BaseButton key={position} sx={{ transition: 'none' }} loading loadingPosition={position} aria-label={`Loading ${position}`}>
          Save changes
        </BaseButton>
      ))}
    </Box>
  ),
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getAllByRole('progressbar')).toHaveLength(3));
    for (const spinner of canvas.getAllByRole('progressbar')) {
      await expect(spinner).toBeVisible();
      await expect(getComputedStyle(spinner).color).not.toBe('rgba(0, 0, 0, 0)');
    }
    for (const position of ['start', 'end']) {
      const button = canvas.getByRole('button', { name: `Loading ${position}` });
      await expect(button).toBeDisabled();
      await expect(getComputedStyle(button).color).not.toBe('rgba(0, 0, 0, 0)');
    }
  },
};

export const FullWidth: StoryObj<typeof BaseButton> = {
  render: () => (
    <Box data-testid="button-container" sx={{ display: 'grid', gap: 2, width: 320, maxWidth: '100%' }}>
      <BaseButton fullWidth>Full width</BaseButton>
      <BaseButton>Content width</BaseButton>
    </Box>
  ),
  play: async ({ canvas }) => {
    const container = canvas.getByTestId('button-container').getBoundingClientRect();
    await expect(canvas.getByRole('button', { name: 'Full width' }).getBoundingClientRect().width).toBe(container.width);
    await expect(canvas.getByRole('button', { name: 'Content width' }).getBoundingClientRect().width).toBeLessThan(container.width);
  },
};
