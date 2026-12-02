import type { Database } from "@/lib/database.types";

type PinRow = Database["public"]["Views"]["club_map_pins"]["Row"];

/** One club on the map. Kept small: this list is sent to the browser. */
export type MapPin = {
  id: number;
  slug: string;
  name: string;
  town: string | null;
  lat: number;
  lng: number;
  status: NonNullable<PinRow["status"]>;
  partner: boolean;
  chappersTour: boolean;
  chappersRating: number | null;
  approximate: boolean;
  hasBooking: boolean;
  /** Indoor + outdoor courts, or null when the club hasn't told us. */
  totalCourts: number | null;
  facilities: string[];
  areas: string[];
};

export type FacilityCategory = Database["public"]["Enums"]["facility_category"];
export type Facility = { id: number; slug: string; label: string; icon: string | null; category: FacilityCategory };
