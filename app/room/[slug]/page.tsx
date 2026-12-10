import { Suspense } from "react";
import RoomClient from "@/components/RoomClient";

async function Inner({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <RoomClient slug={decodeURIComponent(slug).toLowerCase()} />;
}

export default function RoomPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={null}>
      <Inner params={params} />
    </Suspense>
  );
}
