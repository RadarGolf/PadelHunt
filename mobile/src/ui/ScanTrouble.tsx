import { View } from "react-native";
import type { ScanMessage } from "@/lib/scan-result";
import { colors, fonts } from "@/theme";
import { Lift } from "./Lift";
import { Txt } from "./kit";
import { noWidow } from "./quest";

/** Why a scan didn't count, in one panel, with one thing to do next. */
export function ScanTrouble({ msg, onRetry, onLeave }: { msg: ScanMessage | null; onRetry: () => void; onLeave: () => void }) {
  const retry = msg?.tone === "error";
  return (
    <Lift
      open={!!msg}
      onClose={onRetry}
      onDone={retry ? onRetry : onLeave}
      title={noWidow(msg?.title ?? "")}
      done={retry ? "Try again" : msg?.tone === "desk" || msg?.tone === "saved" ? "Done" : "Back to the map"}
    >
      <Txt style={{ fontSize: 17, lineHeight: 24, color: "#E3D8D1", marginTop: -8, marginBottom: 18 }}>{noWidow(msg?.body ?? "")}</Txt>
      {msg?.code ? (
        <View style={{ backgroundColor: colors.white, borderRadius: 26, paddingVertical: 18, alignItems: "center", marginBottom: 14 }} accessible accessibilityLabel={`Desk code ${msg.code.split("").join(" ")}`}>
          <Txt style={{ fontFamily: fonts.win, fontSize: 46, letterSpacing: 12, marginRight: -12, color: colors.black }}>{msg.code}</Txt>
        </View>
      ) : null}
    </Lift>
  );
}
