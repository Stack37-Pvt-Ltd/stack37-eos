import { CustomerPortal } from '../../../components/stackies/customer-portal';

export default async function StackiesShopCustomerPage({
  params,
}: {
  params: Promise<{ shopSlug: string }>;
}) {
  const { shopSlug } = await params;
  return <CustomerPortal shopSlug={shopSlug} />;
}
