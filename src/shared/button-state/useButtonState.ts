import { useButtonDisabledContext } from './ButtonDisabledContext';
import { useButtonLoadingContext } from './ButtonLoadingContext';
import { useButtonOnClickContext } from './ButtonOnClickContext';
import { useButtonVariantContext } from './ButtonVariantContext';

export function useButtonState() {
  const onClick = useButtonOnClickContext();
  const loading = useButtonLoadingContext();
  const disabled = useButtonDisabledContext();
  const variant = useButtonVariantContext();
  return {
    onClick,
    loading,
    disabled,
    variant,
  };
}
