import { BadgeCheck, Car, HandCoins, MapPin } from "lucide-react";

const highlights = [
  {
    title: "Certified pre-owned",
    description: "Every vehicle passes a multi-point inspection before it reaches our floor.",
    icon: BadgeCheck,
  },
  {
    title: "Transparent information",
    description: "Clear history, mileage, and pricing so you can decide with confidence.",
    icon: Car,
  },
  {
    title: "Financing assistance",
    description: "Guidance on loan options and paperwork tailored to your budget.",
    icon: HandCoins,
  },
  {
    title: "Showroom visits & test drives",
    description: "Schedule a visit in Bengaluru and experience the car before you commit.",
    icon: MapPin,
  },
] as const;

export function WhyOpenRoad() {
  return (
    <section className="border-y border-slate-200 bg-slate-50 px-6 py-20">
      <div className="mx-auto max-w-6xl">
        <div className="max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-600">Why us</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">Why Open Road</h2>
          <p className="mt-4 text-slate-600">
            Modern dealership standards with the personal touch—built for drivers who value honesty and great cars.
          </p>
        </div>
        <ul className="mt-12 grid list-none grid-cols-4 gap-6 p-0">
          {highlights.map((item) => (
            <li
              key={item.title}
              className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <item.icon className="size-8 text-amber-600" aria-hidden />
              <h3 className="mt-4 font-semibold text-slate-900">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}