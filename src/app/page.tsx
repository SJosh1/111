import Link from "next/link";

export default function Home() {
  return (
    <div className="py-10 text-center">
      <h1 className="text-2xl font-bold">Drobe</h1>
      <p className="mt-2 text-black/60">Your wardrobe, scanned.</p>
      <Link
        href="/add"
        className="mt-6 inline-block rounded-full bg-ink px-5 py-2.5 font-medium text-paper"
      >
        Scan your first item
      </Link>
    </div>
  );
}
