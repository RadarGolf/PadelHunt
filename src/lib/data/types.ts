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
  hasPerk: boolean;
  /** Part of a live area or club-list quest. */
  inQuest: boolean;
  /** Average player stars, shown once enough players have rated the club. */
  playerScore: number | null;
  reviewCount: number;
  /** Double XP is switched on at this club right now (club plans, later stage). Gold pin on the map. */
  doubleXp: boolean;
  /** In the signed-in player's collection. Filled in on the client; false for signed-out visitors. */
  collected: boolean;
};

export type FacilityCategory = Database["public"]["Enums"]["facility_category"];
export type Facility = {
  id: number;
  slug: string;
  label: string;
  icon: string | null;
  category: FacilityCategory;
};
