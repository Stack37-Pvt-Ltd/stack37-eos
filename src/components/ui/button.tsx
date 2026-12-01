import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { Slot } from '@radix-ui/react-slot';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'link';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className = '',
      variant = 'primary',
      size = 'md',
      isLoading = false,
      asChild = false,
      disabled = false,
      children,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center rounded-[8px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none';

    const variantStyles = {
      primary:
        'bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-hover)] active:opacity-95',
      secondary:
        'bg-slate-100 text-slate-900 hover:bg-slate-200 active:bg-slate-300 focus-visible:ring-slate-400',
      outline:
        'border border-[#E5E7EB] bg-white text-slate-800 hover:bg-[#F9FAFB] active:bg-slate-100 focus-visible:ring-slate-400',
      ghost:
        'text-slate-700 hover:bg-[#F9FAFB] active:bg-slate-100 focus-visible:ring-slate-400',
      link:
        'text-[var(--accent-text)] hover:opacity-80 underline-offset-4 hover:underline p-0 h-auto',
    };

    const sizeStyles = {
      sm: 'min-h-9 px-3 text-xs gap-1.5',
      md: 'min-h-10 px-4 text-sm gap-2',
      lg: 'min-h-11 px-5 text-sm gap-2',
    };

    const appliedSize = variant === 'link' ? '' : sizeStyles[size];
    const Component = asChild ? Slot : 'button';

    return (
      <Component
        ref={ref}
        {...(!asChild ? { type, disabled: disabled || isLoading } : {})}
        aria-busy={isLoading || undefined}
        className={`${baseStyles} ${variantStyles[variant]} ${appliedSize} ${className}`.trim()}
        {...props}
      >
        {asChild ? children : <>{isLoading && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-current shrink-0" />}{children}</>}
      </Component>
    );
  }
);

Button.displayName = 'Button';
