import { customType } from "drizzle-orm/pg-core";

export const EMBEDDING_DIMENSIONS = 1536;

export function vectorToSql(values: number[]): string {
  return `[${values.join(",")}]`;
}

export function vectorFromSql(value: string): number[] {
  const trimmed = value.trim();
  if (trimmed.startsWith("[")) {
    return JSON.parse(trimmed) as number[];
  }
  return trimmed
    .slice(1, -1)
    .split(",")
    .map((s) => Number.parseFloat(s.trim()));
}

export const pgVector1536 = customType<{ data: number[]; driverData: string }>({
  dataType() {
    return `vector(${EMBEDDING_DIMENSIONS})`;
  },
  toDriver(value: number[]): string {
    return vectorToSql(value);
  },
  fromDriver(value: string): number[] {
    return vectorFromSql(value);
  },
});