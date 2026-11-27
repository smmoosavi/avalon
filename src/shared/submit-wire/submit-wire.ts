import { type Wire } from '@forminator/react-wire';

export interface SubmitWireFns<R> {
  submit: () => void;
  beforeSubmit: () => void;
  startLoading: () => void;
  stopLoading: () => void;
  success: (r: R) => void;
  error: () => void;
  afterSubmit: () => void;
}

export type SubmitWire<R = any> = Wire<boolean, SubmitWireFns<R>>;
