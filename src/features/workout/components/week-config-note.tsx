import type { WeekConfig } from "@entities/plan";
import { Text, VStack } from "@ui/index";
import { cssInterop } from "nativewind";
import { View } from "react-native";

cssInterop(View, { className: "style" });

export function WeekConfigNote({ config }: { config: WeekConfig | null }) {
  if (!config) return null;
  const volumePercent = Math.round(config.volumeMultiplier * 100);
  const hasVolume = config.volumeMultiplier !== 1;
  const hasRir = config.rir !== null;

  const chipParts = [`Semana ${config.weekNumber}`];
  const spokenParts = [`Semana ${config.weekNumber}`];
  if (hasVolume) {
    chipParts.push(`Volume ${volumePercent}%`);
    spokenParts.push(`volume ${volumePercent} por cento`);
  }
  if (hasRir) {
    chipParts.push(`RIR ${config.rir}`);
    spokenParts.push(`RIR alvo ${config.rir}`);
  }
  if (config.intensityNote) spokenParts.push(config.intensityNote);

  return (
    <VStack space={1} accessible accessibilityLabel={spokenParts.join(", ")}>
      <View className="self-start rounded-full bg-bg-sunken px-3 py-1">
        <Text className="text-xs font-semibold text-text-secondary">{chipParts.join(" · ")}</Text>
      </View>
      {config.intensityNote ? (
        <Text className="text-sm text-text-secondary">{config.intensityNote}</Text>
      ) : null}
    </VStack>
  );
}
