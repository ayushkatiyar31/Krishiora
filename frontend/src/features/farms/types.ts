export type Farm = {
  id: string;
  name: string;
  state: string;
  district: string;
  village: string;
  ownershipType: "OWNED" | "LEASED" | "SHARED";
  latitude?: number;
  longitude?: number;
  status: "ACTIVE" | "ARCHIVED";
  version: number;
};
export type Parcel = {
  id: string;
  name: string;
  area: number;
  unit: "ACRE" | "HECTARE" | "BIGHA";
  description: string;
  status: "ACTIVE" | "ARCHIVED";
  version: number;
};
export type Listing<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};
export type FarmDetail = Farm & {
  totals: {
    byUnit: Record<string, number>;
    hectares: number;
    complete: boolean;
  };
  parcels: Listing<Parcel>;
};
