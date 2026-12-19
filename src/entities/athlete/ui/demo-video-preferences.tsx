import { HStack, Text, VStack } from "@ui/index";
import { cssInterop } from "nativewind";
import { Pressable } from "react-native";
import type { Gender, OwnPreferencesInput, VideoPerformerPref } from "../schema";

cssInterop(Pressable, { className: "style" });

const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: "female", label: "Feminino" },
  { value: "male", label: "Masculino" },
];

const PERFORMER_OPTIONS: { value: VideoPerformerPref; label: string }[] = [
  { value: "same", label: "Pessoas do mesmo sexo" },
  { value: "any", label: "Tanto faz" },
];

function Choice({
  label,
  checked,
  disabled,
  onPress,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked, disabled }}
      className={`min-h-11 flex-1 items-center justify-center rounded-xl border px-3 py-2 active:opacity-80 ${
        checked ? "bg-forest-500 border-forest-500" : "bg-bg-raised border-border"
      } ${disabled ? "opacity-50" : ""}`}
    >
      <Text
        className={`text-sm font-semibold text-center ${checked ? "text-text-inverse" : "text-text-primary"}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function DemoVideoPreferences({
  gender,
  videoPerformerPref,
  disabled = false,
  onChange,
}: {
  gender: Gender | null;
  videoPerformerPref: VideoPerformerPref | null;
  disabled?: boolean;
  onChange: (input: OwnPreferencesInput) => void;
}) {
  return (
    <VStack space={4}>
      <VStack space={2}>
        <Text variant="label">Sexo</Text>
        <HStack space={2}>
          {GENDER_OPTIONS.map((option) => (
            <Choice
              key={option.value}
              label={option.label}
              checked={gender === option.value}
              disabled={disabled}
              onPress={() => onChange({ gender: option.value })}
            />
          ))}
        </HStack>
      </VStack>
      <VStack space={2}>
        <Text variant="label">Quem aparece nos vídeos</Text>
        <HStack space={2}>
          {PERFORMER_OPTIONS.map((option) => (
            <Choice
              key={option.value}
              label={option.label}
              checked={videoPerformerPref === option.value}
              disabled={disabled || (option.value === "same" && gender === null)}
              onPress={() => onChange({ videoPerformerPref: option.value })}
            />
          ))}
        </HStack>
        {gender === null ? (
          <Text variant="bodySmall" className="text-text-tertiary">
            Informe o sexo para usar esta opção.
          </Text>
        ) : null}
      </VStack>
    </VStack>
  );
}
