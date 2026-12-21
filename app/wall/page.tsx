import { SignatureWall } from "@/components/SignatureWall";
import { event } from "@/lib/event";
import { getAppOrigin } from "@/lib/origin";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: `${event.name} · LED`,
  description: event.wallTitle,
};

export const dynamic = "force-dynamic";

export default async function WallPage() {
  const origin = await getAppOrigin();

  return <SignatureWall signUrl={`${origin}/sign`} />;
}
