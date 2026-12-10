import { Suspense } from "react";
import CardPage from "@/components/CardPage";

async function Inner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CardPage id={id} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      <Inner params={params} />
    </Suspense>
  );
}
