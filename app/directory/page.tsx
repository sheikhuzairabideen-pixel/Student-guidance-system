import type { Metadata } from "next";
import { OfficeDirectory } from "@/components/directory/office-directory";
import { getOffices } from "@/lib/offices";

export const metadata: Metadata = {
  title: "Office Directory",
  description: "Find University of Karachi offices, services, and where each one is located.",
};

export const dynamic = "force-dynamic";

export default async function DirectoryPage() {
  const offices = await getOffices();

  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-16 pt-8 sm:px-6">
      <div className="mb-6 max-w-2xl">
        <p className="label-caps text-accent">Office directory</p>
        <h1 className="mt-1 font-display text-3xl font-semibold leading-tight sm:text-4xl">
          Every office, in one place.
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Search the curated directory of University of Karachi offices, departments, and campus
          facilities. Each card links to a walking route and shows the handbook page it came from.
        </p>
      </div>
      <OfficeDirectory offices={offices} />
    </main>
  );
}
