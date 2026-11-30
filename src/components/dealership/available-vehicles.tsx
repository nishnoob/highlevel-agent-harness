import { VehicleCard } from "@/components/dealership/vehicle-card";
import { inventory } from "@/data/inventory";

type AvailableVehiclesProps = {
  widgetConfigured: boolean;
  chatReady: boolean;
  onOpenChat: () => void;
};

export function AvailableVehicles({ widgetConfigured, chatReady, onOpenChat }: AvailableVehiclesProps) {
  return (
    <section id="vehicles" className="bg-white px-6 py-20">
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-600">Inventory</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">Available vehicles</h2>
          <p className="mt-4 text-lg text-slate-600">
            Certified pre-owned cars, inspected and ready for Bengaluru roads. Browse our current selection below.
          </p>
        </div>
        <ul className="mt-14 grid list-none grid-cols-3 gap-8 p-0">
          {inventory.vehicles.map((vehicle) => (
            <li key={vehicle.id}>
              <VehicleCard
                vehicle={vehicle}
                widgetConfigured={widgetConfigured}
                chatReady={chatReady}
                onOpenChat={onOpenChat}
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}