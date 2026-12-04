import { Suspense } from "react";
import { redirect } from "next/navigation";

async function WalletIdRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return redirect(`/bank-wallet/${id}`);
}

export default function WalletsDetailRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <WalletIdRedirect params={params} />
    </Suspense>
  );
}
