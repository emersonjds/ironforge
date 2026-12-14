import { motion } from "@theme/motion";
import { Text } from "@ui/text";
import { cssInterop } from "nativewind";
import { useEffect } from "react";
import { type AccessibilityActionEvent, Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

cssInterop(Pressable, { className: "style" });
cssInterop(View, { className: "style" });

export type SetRowStatus = "done" | "active" | "pending";

export interface SetRowProps {
  index: number;
  status: SetRowStatus;
  previous?: { weight: number; reps: number } | null;
  weight?: number;
  reps?: number;
  rir?: number | null;
  targetReps?: string;
  onPress: () => void;
  onLog?: () => void;
  onDelete?: () => void;
}

export function SetRow({
  index,
  status,
  previous,
  weight,
  reps,
  rir,
  targetReps,
  onPress,
  onLog,
  onDelete,
}: SetRowProps) {
  const ringOpacity = useSharedValue(status === "active" ? 1 : 0);

  useEffect(() => {
    ringOpacity.value = withTiming(status === "active" ? 1 : 0, {
      duration: motion.duration.fast,
      easing: motion.easing.iron,
    });
  }, [status, ringOpacity]);

  const ringStyle = useAnimatedStyle(() => ({ opacity: ringOpacity.value }));

  const prevText = previous ? `${formatKg(previous.weight)}×${previous.reps}` : "—";
  const weightText = status !== "pending" && weight !== undefined ? formatKg(weight) : "—";
  const repsText =
    status !== "pending" && reps !== undefined
      ? String(reps)
      : status === "active"
        ? (targetReps ?? "—")
        : "—";
  const rirText = status === "done" && rir !== null && rir !== undefined ? String(rir) : "—";
  const load = weight !== undefined ? `${formatKg(weight)} quilos, ` : "";
  const accessibilityLabel =
    status === "active"
      ? `Série ${index}, prevista ${load}${repsText} repetições, editar`
      : status === "done"
        ? `Série ${index} registrada, ${load}${repsText} repetições, editar`
        : `Série ${index}`;
  const accessibilityActions =
    status === "active"
      ? [
          ...(onLog ? [{ name: "log", label: "Registrar como previsto" }] : []),
          { name: "edit", label: "Editar carga e reps" },
        ]
      : status === "done"
        ? [
            { name: "edit", label: "Editar" },
            { name: "delete", label: "Excluir" },
          ]
        : undefined;
  const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
    const actionName = event.nativeEvent.actionName;
    if (actionName === "log") onLog?.();
    else if (actionName === "delete") onDelete?.();
    else onPress();
  };

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={handleAccessibilityAction}
      className={`relative rounded-lg overflow-hidden ${
        status === "active" ? "bg-bg-raised" : status === "done" ? "bg-success/5" : "bg-bg-sunken"
      }`}
    >
      <Animated.View
        pointerEvents="none"
        style={ringStyle}
        className="absolute inset-0 rounded-lg border-2 border-forest-500"
      />
      <View className="flex-row items-center px-3 h-14">
        <Text
          className={`w-8 text-xs font-bold ${status === "active" ? "text-forest-400" : "text-text-tertiary"}`}
        >
          {index}
        </Text>
        <Text
          className={`w-24 text-xs font-mono ${status === "done" ? "text-text-tertiary" : "text-text-disabled"}`}
        >
          {prevText}
        </Text>
        <View className="flex-1 flex-row justify-center gap-3">
          <Text
            className={`w-16 text-center font-mono text-base font-semibold ${
              status === "done"
                ? "text-text-primary"
                : status === "active"
                  ? "text-text-tertiary"
                  : "text-text-disabled"
            }`}
          >
            {weightText}
          </Text>
          <Text
            className={`w-12 text-center font-mono text-base font-semibold ${
              status === "done"
                ? "text-text-primary"
                : status === "active"
                  ? "text-text-tertiary"
                  : "text-text-disabled"
            }`}
          >
            {repsText}
          </Text>
          <Text
            className={`w-10 text-center font-mono text-base ${
              status === "done" ? "text-text-secondary" : "text-text-disabled"
            }`}
          >
            {rirText}
          </Text>
        </View>
        <View className="w-7 items-center">
          {status === "done" ? (
            <View className="w-6 h-6 rounded-full bg-success items-center justify-center">
              <Text style={{ color: "#FFFFFF" }} className="text-xs font-bold">
                ✓
              </Text>
            </View>
          ) : status === "active" ? (
            <View className="w-6 h-6 rounded-full border-2 border-forest-500" />
          ) : (
            <View className="w-6 h-6 rounded-full border border-border-subtle" />
          )}
        </View>
      </View>
    </Pressable>
  );
}

function formatKg(v: number): string {
  return v % 1 === 0 ? String(v) : v.toFixed(1);
}
