import Image from "next/image";

import { ChatButton } from "@/components/dealership/chat-button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  priceFormatter,
  vehicleDisplayName,
  vehicleImagePath,
  type Vehicle,
} from "@/data/inventory";

type VehicleCardProps = {
  vehicle: Vehicle;
  widgetConfigured: boolean;
  chatReady: boolean;
  onOpenChat: () => void;
};

export function VehicleCard({ vehicle, widgetConfigured, chatReady, onOpenChat }: VehicleCardProps) {
  const title = vehicleDisplayName(vehicle);

  return (
    <Card className="overflow-hidden border-slate-200 bg-white py-0 shadow-md">
      <div className="relative aspect-[16/10] w-full bg-slate-100">
        <Image
          src={vehicleImagePath(vehicle)}
          alt={title}
          fill
          className="object-cover"
          sizes="(min-width: 1024px) 33vw, 50vw"
        />
      </div>
      <CardHeader className="gap-1 px-5 pt-5 pb-0">
        <CardTitle className="text-lg font-semibold text-slate-900">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 px-5 pb-2 text-sm text-slate-600">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Kilometres</dt>
            <dd className="font-medium text-slate-800">
              {vehicle.kilometersDriven.toLocaleString("en-IN")} km
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Fuel</dt>
            <dd className="font-medium text-slate-800">{vehicle.fuelType}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Transmission</dt>
            <dd className="font-medium text-slate-800">{vehicle.transmission}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Asking price</dt>
            <dd className="font-semibold text-slate-900">{priceFormatter.format(vehicle.price)}</dd>
          </div>
        </dl>
      </CardContent>
      <CardFooter className="px-5 pb-5">
        <ChatButton
          widgetConfigured={widgetConfigured}
          ready={chatReady}
          onOpenChat={onOpenChat}
          context={title}
          variant="outline"
          className="w-full border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100"
        >
          Enquire about this car
        </ChatButton>
      </CardFooter>
    </Card>
  );
}