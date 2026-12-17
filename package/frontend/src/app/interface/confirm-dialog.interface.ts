export type ConfirmDialogColor =
  'primary' | 'secondary' | 'tertiary' | 'error' | 'neutral' | 'warning';

export interface ConfirmDialogData {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  config?: ConfirmDialogConfig;
}

export type ConfirmDialogConfig = {
  disableClose?: boolean;
  confirmColor?: ConfirmDialogColor;
  cancelColor?: ConfirmDialogColor;
};
