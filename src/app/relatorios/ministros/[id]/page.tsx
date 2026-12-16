import { IndividualActivity } from "@/components/individual-activity";

export const dynamic = "force-dynamic";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ month?: string; months?: string }>;
}) {
  return (
    <IndividualActivity
      ministerId={(await params).id}
      query={await searchParams}
    />
  );
}
