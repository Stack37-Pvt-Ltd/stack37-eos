import * as React from 'react';
import { AlertCircle, CheckCircle, Info, AlertTriangle } from 'lucide-react';

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'error' | 'success' | 'info' | 'warning';
  title?: string;
}

export function Alert({
  variant = 'info',
  title,
  children,
  className = '',
  ...props
}: AlertProps) {
  const variantStyles = {
    error: 'border-rose-200 bg-rose-50/80 text-rose-900',
    success: 'border-emerald-200 bg-emerald-50/80 text-emerald-900',
    info: 'border-blue-200 bg-blue-50/80 text-blue-900',
    warning: 'border-amber-200 bg-amber-50/80 text-amber-900',
  };

  const iconStyles = {
    error: 'text-rose-600',
    success: 'text-emerald-700',
    info: 'text-blue-600',
    warning: 'text-amber-600',
  };

  const Icons = {
    error: AlertCircle,
    success: CheckCircle,
    info: Info,
    warning: AlertTriangle,
  };

  const IconComponent = Icons[variant];

  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-[8px] border p-3.5 text-sm leading-relaxed ${variantStyles[variant]} ${className}`.trim()}
      {...props}
    >
      <IconComponent className={`h-4 w-4 shrink-0 mt-0.5 ${iconStyles[variant]}`} strokeWidth={1.5} />
      <div className="flex-1 space-y-1">
        {title && <h5 className="font-semibold text-[13px]">{title}</h5>}
        <div className="text-xs md:text-[13px] font-normal opacity-90">{children}</div>
      </div>
    </div>
  );
}
