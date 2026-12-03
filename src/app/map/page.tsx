import { getFacilities, getMapPins } from "@/lib/data/clubs";
import { publicEnv } from "@/lib/env";
import { ClubMap } from "./club-map";

export const metadata = {
  title: "Club map",
  description: "Every padel club in the UK on one map. Filter by facilities, distance and partner clubs.",
};

export default async function MapPage() {
  const [pins, facilities] = await Promise.all([getMapPins(), getFacilities()]);
  return (
    <main className="flex h-[calc(100dvh-var(--app-top)-var(--app-bottom))] flex-col">
      <h1 className="sr-only">PadelHunt club map</h1>
      <ClubMap pins={pins} facilities={facilities} styleUrl={publicEnv.NEXT_PUBLIC_MAP_STYLE_URL} />
    </main>
  );
}
