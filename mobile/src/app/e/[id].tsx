import { Redirect, useLocalSearchParams } from "expo-router";

/** A shared event link, padelhunt.co.uk/e/…, opened on a phone that has the app. */
export default function SharedEvent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: "/event/[id]", params: { id } }} />;
}
