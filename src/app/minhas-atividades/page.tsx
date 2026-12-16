import { IndividualActivity } from "@/components/individual-activity";

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; months?: string }>;
}) {
  return <IndividualActivity query={await searchParams} />;
}
