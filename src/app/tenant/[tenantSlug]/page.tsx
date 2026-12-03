import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function TenantPage(props: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const params = await props.params;
  redirect(`/w/${encodeURIComponent(params.tenantSlug)}/retail`);
}
