import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Register Business — Stackies',
  description: 'Register your business organization and establish your enterprise workspace.',
};

export default function RegistrationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
