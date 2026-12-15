import "../global.css";
import { hideDevMenuButton } from "@lib/dev-menu";
import { queryClient } from "@lib/query/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { colors } from "@theme/colors";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { cssInterop } from "nativewind";
import { useEffect } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

cssInterop(View, { className: "style" });

SplashScreen.preventAutoHideAsync();
hideDevMenuButton();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    // Placeholders — fontes reais adicionadas em Fase 1 polish
  });

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <View className="flex-1 bg-bg">
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.bg.DEFAULT },
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(onboarding)" />
            <Stack.Screen name="(app)" />
            <Stack.Screen name="coach-guidance" />
            <Stack.Screen
              name="(workout)"
              options={{ presentation: "fullScreenModal", gestureEnabled: false }}
            />
          </Stack>
        </View>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
