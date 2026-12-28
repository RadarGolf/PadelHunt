import { createEventInCalendarAsync, requestCalendarPermissionsAsync } from "expo-calendar/legacy";
import { Platform } from "react-native";

export type PhoneEvent = { title: string; startsAt: string; endsAt: string; place: string; notes?: string };

/**
 * Opens the phone's own "new event" screen, filled in. We never read anyone's calendar.
 * Answers with what to say when it couldn't, or null when it opened.
 */
export async function addToPhone(e: PhoneEvent): Promise<string | null> {
  try {
    // Older iPhones ask before showing even that screen. Everything else needs no permission.
    if (Platform.OS === "ios" && parseInt(String(Platform.Version), 10) < 17 && !(await requestCalendarPermissionsAsync()).granted) return "Your phone won’t let us open its calendar. You can change that in its settings.";
    await createEventInCalendarAsync({ title: e.title, startDate: new Date(e.startsAt), endDate: new Date(e.endsAt), location: e.place, notes: e.notes, timeZone: "Europe/London" });
    return null;
  } catch {
    return "Couldn’t open your phone’s calendar.";
  }
}
