import { type ButtonDisabledContextType } from './ButtonDisabledContext';
import { type ButtonLoadingContextType } from './ButtonLoadingContext';
import { type ButtonOnClickContextType } from './ButtonOnClickContext';
import { type ButtonVariantContextType } from './ButtonVariantContext';

export interface ButtonState {
  loading?: ButtonLoadingContextType;
  disabled?: ButtonDisabledContextType;
  onClick?: ButtonOnClickContextType;
  variant?: ButtonVariantContextType;
}
