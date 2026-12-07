import { Suspense } from "react";
import { SessionDetailView } from "@/features/history";

async function SessionDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SessionDetailView sessionId={id} />;
}

export default function HistorySessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-dvh items-center justify-center bg-neutral-50 p-6 text-sm font-bold text-neutral-600">
          Cargando recuerdo completo…
        </main>
      }
    >
      <SessionDetailLoader params={params} />
    </Suspense>
  );
}
