import { hasCoinArt } from "@/ui/coin";

/** A county's own coin, by the county's name. West Yorkshire's stands in where one hasn't been made. */
export function countyCoin(name: string | null | undefined): string {
  const slug = `hunt-county-${(name ?? "").toLowerCase().replace(/&/g, "and").replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "")}`;
  return hasCoinArt(slug) ? slug : "hunt-county-west-yorkshire";
}
