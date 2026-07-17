import { prisma } from "@/lib/prisma";
import { serializeItem } from "@/lib/item";
import Wardrobe from "@/components/Wardrobe";

// Always read fresh from the DB — the wardrobe changes as items are added.
export const dynamic = "force-dynamic";

export default async function Home() {
  const rows = await prisma.item.findMany({ orderBy: { createdAt: "desc" } });
  const items = rows.map(serializeItem);

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-bold">Wardrobe</h1>
        <p className="text-sm text-black/55">
          {items.length} item{items.length === 1 ? "" : "s"} scanned
        </p>
      </div>
      <Wardrobe initialItems={items} />
    </div>
  );
}
