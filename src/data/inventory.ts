import inventoryJson from "@/data/inventory.json";

export type Vehicle = {
  id: string;
  make: string;
  model: string;
  variant: string;
  year: number;
  price: number;
  kilometersDriven: number;
  fuelType: string;
  transmission: string;
  owners: number;
  color: string;
  description: string;
  imageUrl: string;
  imageAttribution: string;
  imageLicense: string;
  imageSource: string;
};

export type Inventory = {
  business: string;
  currency: string;
  location: string;
  vehicles: Vehicle[];
};

const raw = inventoryJson as Inventory;

const localImageById: Record<string, string> = {
  "ORD-001": "/images/cars/ORD-001.jpg",
  "ORD-002": "/images/cars/ORD-002.jpg",
  "ORD-003": "/images/cars/ORD-003.jpg",
  "ORD-004": "/images/cars/ORD-004.jpg",
  "ORD-005": "/images/cars/ORD-005.jpg",
  "ORD-006": "/images/cars/ORD-006.jpg",
};

export function vehicleImagePath(vehicle: Vehicle): string {
  return localImageById[vehicle.id] ?? vehicle.imageUrl;
}

export function vehicleDisplayName(vehicle: Vehicle): string {
  return `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.variant}`;
}

export const inventory: Inventory = raw;

export const priceFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: raw.currency,
  maximumFractionDigits: 0,
});