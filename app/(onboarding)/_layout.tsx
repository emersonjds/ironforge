import { colors } from "@theme/colors";
import { Stack } from "expo-router";

export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg.DEFAULT },
      }}
    >
      <Stack.Screen name="goal" />
      <Stack.Screen name="restrictions" />
      <Stack.Screen name="demo-videos" />
    </Stack>
  );
}
