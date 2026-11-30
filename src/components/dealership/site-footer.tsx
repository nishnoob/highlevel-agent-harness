import { inventory } from "@/data/inventory";

export function SiteFooter() {
  const attributions = inventory.vehicles.map(
    (v) =>
      `${v.make} ${v.model}: © ${v.imageAttribution}, ${v.imageLicense}, via Wikimedia Commons`,
  );

  return (
    <footer className="border-t border-slate-200 bg-white px-6 py-14 text-slate-600">
      <div className="mx-auto max-w-6xl">
        <p className="text-lg font-semibold text-slate-900">{inventory.business}</p>
        <p className="mt-1 text-sm">{inventory.location}</p>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed">
          Certified pre-owned car dealership offering inspected vehicles, transparent pricing, and support through
          financing and test drives. Start a chat anytime to connect with our team.
        </p>
        <p className="mt-8 text-xs leading-relaxed text-slate-400">
          Vehicle photos: {attributions.join(" · ")}
        </p>
      </div>
    </footer>
  );
}