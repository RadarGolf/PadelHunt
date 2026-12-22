import * as AppleAuthentication from "expo-apple-authentication";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { useSocialSignIn } from "@/lib/social-auth";
import { Button, Txt } from "./kit";

function GoogleG() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M22.5 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8Z" />
      <Path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.5-2.7c-1 .7-2.3 1-3.8 1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23Z" />
      <Path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.9l3.7-2.9Z" />
      <Path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.6l3.1-3.1A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4Z" />
    </Svg>
  );
}

/** Apple, Google and email, whichever are set up. The first one is always the white button. */
export function SocialButtons({ social, onEmail, emailLabel = "Continue with email" }: { social: ReturnType<typeof useSocialSignIn>; onEmail: () => void; emailLabel?: string }) {
  const { appleOk, googleOk, busy, error } = social;
  return (
    <View style={{ gap: 12 }}>
      {appleOk ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
          cornerRadius={18}
          style={{ height: 56 }}
          onPress={social.apple}
        />
      ) : null}
      {googleOk ? <Button kind={appleOk ? "secondary" : "primary"} icon={<GoogleG />} label="Continue with Google" busy={busy} onPress={social.google} /> : null}
      <Button kind={appleOk || googleOk ? "secondary" : "primary"} label={emailLabel} disabled={busy} onPress={onEmail} />
      {error ? (
        <Txt style={{ textAlign: "center" }} accessibilityLiveRegion="polite">
          {error}
        </Txt>
      ) : null}
    </View>
  );
}
