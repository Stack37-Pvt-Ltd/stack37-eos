import * as React from 'react';

export function Card({ className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`ui-card rounded-[12px] border border-[#E5E7EB] bg-white p-6 ${className}`.trim()}
      {...props}
    />
  );
}

export function CardHeader({ className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`mb-5 space-y-1.5 ${className}`.trim()} {...props} />;
}

export function CardTitle({ className = '', as: Heading = 'h2', ...props }: React.HTMLAttributes<HTMLHeadingElement> & { as?: 'h1' | 'h2' | 'h3' }) {
  return <Heading className={`ui-card-title text-xl font-semibold tracking-tight text-slate-900 ${className}`.trim()} {...props} />;
}

export function CardDescription({ className = '', ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={`text-sm text-slate-500 leading-relaxed ${className}`.trim()} {...props} />;
}

export function CardContent({ className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`space-y-4 ${className}`.trim()} {...props} />;
}

export function CardFooter({ className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`ui-card-footer mt-5 pt-4 border-t border-[#E5E7EB] flex items-center justify-between text-sm ${className}`.trim()} {...props} />;
}
