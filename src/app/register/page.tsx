import type { Metadata } from 'next';
import { AuthShell } from '../../components/auth/auth-shell';
import { SignupForm } from '../../components/auth/signup-form';

export const metadata: Metadata = {
  title: 'Create Account — Stackies',
  description: 'Create an account on Stackies.',
};

export default function RegisterPage() {
  return (
    <AuthShell>
      <SignupForm />
    </AuthShell>
  );
}
