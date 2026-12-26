import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { btnCls, ghostCls, mintBtnCls } from './styles';

export type ButtonVariant = 'primary' | 'mint' | 'ghost';
const VARIANTS: Record<ButtonVariant, string> = { primary: btnCls, mint: mintBtnCls, ghost: ghostCls };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}
export function Button({ variant = 'primary', className, type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={cn(VARIANTS[variant], className)} {...rest} />;
}
