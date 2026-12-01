import * as React from 'react';
import { Brand } from '../ui/brand';

export interface AuthShellProps { children: React.ReactNode; }

export function AuthShell({ children }: AuthShellProps) {
  return (
    <div className="auth-frame">
      <div className="auth-brand">
        <Brand />
      </div>
      <main id="main-content" className="auth-content">
        <div className="auth-form">
          {children}
        </div>
      </main>
    </div>
  );
}
