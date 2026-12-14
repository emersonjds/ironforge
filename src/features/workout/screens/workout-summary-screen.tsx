import { useLoadHistoryStore, useRemoteLoadHistory } from "@entities/load-history";
import { ExerciseName } from "@features/workout/components/exercise-name";
import {
  updateLastFinishedSessionNotes,
  useLastFinishedSession,
} from "@features/workout/hooks/use-last-finished-session";
import { useSessionExercises } from "@features/workout/hooks/use-session-exercises";
import {
  deltaVsPrevious,
  type ExerciseDelta,
  sessionDurationSeconds,
  sessionTotalVolume,
} from "@features/workout/lib/session-stats";
import { formatDuration } from "@lib/utils/format";
import { Button, Card, HStack, Input, Screen, Text, VStack } from "@ui/index";
import { router } from "expo-router";
import { cssInterop } from "nativewind";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";

cssInterop(View, { className: "style" });

export function WorkoutSummaryScreen() {
  const session = useLastFinishedSession();
  const [comment, setComment] = useState("");

  useEffect(() => {
    if (session?.notes) setComment(session.notes);
  }, [session]);

  async function handleConclude() {
    await updateLastFinishedSessionNotes(comment);
    router.replace("/(app)");
  }

  const historyEntries = useLoadHistoryStore((state) => state.entries);
  const hydrateForExercise = useLoadHistoryStore((state) => state.hydrateForExercise);
  const getPreviousSessionEntries = useLoadHistoryStore((state) => state.getPreviousSessionEntries);
  const { planDay, rows } = useSessionExercises(session);

  useEffect(() => {
    if (!session) return;
    rows.forEach((row) => {
      void hydrateForExercise(session.athleteId, row.exerciseId);
    });
  }, [session, rows, hydrateForExercise]);

  const exerciseIdsWithoutLocalHistory = rows
    .map((row) => row.exerciseId)
    .filter(
      (exerciseId) =>
        session &&
        historyEntries[`${session.athleteId}:${exerciseId}`] !== undefined &&
        !getPreviousSessionEntries(session.athleteId, exerciseId, session.id).length,
    );
  const { previousSets: remotePreviousSets } = useRemoteLoadHistory(
    exerciseIdsWithoutLocalHistory,
    session?.id ?? "",
  );

  const deltas = useMemo<{ exerciseId: string; hasSets: boolean; delta: ExerciseDelta }[]>(() => {
    if (!session) return [];
    return rows.map((row) => {
      const localPreviousSets = getPreviousSessionEntries(
        session.athleteId,
        row.exerciseId,
        session.id,
      );
      return {
        exerciseId: row.exerciseId,
        hasSets: row.sets.length > 0,
        delta: deltaVsPrevious({
          currentSets: row.sets,
          previousSets: localPreviousSets.length
            ? localPreviousSets
            : (remotePreviousSets[row.exerciseId] ?? []),
          planExerciseId: row.id,
        }),
      };
    });
  }, [session, rows, historyEntries, getPreviousSessionEntries, remotePreviousSets]);

  if (!session) {
    return (
      <Screen>
        <VStack space={4} className="flex-1 items-center justify-center">
          <Text variant="title">Nada pra resumir ainda</Text>
          <Button label="Voltar" variant="outline" onPress={() => router.replace("/(app)")} />
        </VStack>
      </Screen>
    );
  }

  const totalVolume = sessionTotalVolume(session);
  const durationS = sessionDurationSeconds(session);
  const totalSets = session.sets.length;

  return (
    <Screen>
      <VStack space={8} className="flex-1 pt-8 pb-8">
        {/* Header */}
        <VStack space={4}>
          <HStack space={2} align="center">
            <View className="w-8 h-8 rounded-full bg-success/15 border border-success/40 items-center justify-center">
              <Text className="text-success text-sm font-bold">✓</Text>
            </View>
            <Text className="text-2xs text-success uppercase tracking-widest font-semibold">
              SESSÃO CONCLUÍDA
            </Text>
          </HStack>
          <Text variant="title">{planDay?.name ?? "Treino"}</Text>
          {/* Stats row */}
          <HStack space={3}>
            <Text variant="bodySmall">{formatDuration(durationS)}</Text>
            <Text className="text-text-disabled">·</Text>
            <Text variant="bodySmall">
              {totalSets} série{totalSets === 1 ? "" : "s"}
            </Text>
            <Text className="text-text-disabled">·</Text>
            <Text variant="bodySmall">{(totalVolume / 1000).toFixed(1)}t</Text>
          </HStack>
        </VStack>

        {/* Delta section */}
        <VStack space={4}>
          <Text variant="label">O QUE MUDOU vs. última sessão</Text>
          <Card variant="raised" padding="none">
            <VStack space={0}>
              {deltas.map(({ exerciseId, hasSets, delta }, i) => {
                const isLast = i === deltas.length - 1;
                return (
                  <View key={delta.exerciseId}>
                    <HStack justify="between" align="center" className="px-5 py-4">
                      <ExerciseName
                        exerciseId={exerciseId}
                        className="text-sm text-text-primary flex-1 mr-4"
                      />
                      <DeltaBadge delta={delta} hasSets={hasSets} />
                    </HStack>
                    {!isLast ? <View className="h-px bg-border-subtle mx-5" /> : null}
                  </View>
                );
              })}
            </VStack>
          </Card>
        </VStack>

        {/* Comentário do treino */}
        <VStack space={3}>
          <Text variant="label">Como foi o treino?</Text>
          <Input
            placeholder="Anote como você se sentiu, dores, energia… (opcional)"
            multiline
            value={comment}
            onChangeText={setComment}
            className="h-24 py-3"
            textAlignVertical="top"
          />
        </VStack>

        <View className="flex-1" />

        <Button
          label="CONCLUIR SESSÃO"
          variant="solid"
          size="xl"
          fullWidth
          onPress={handleConclude}
        />
      </VStack>
    </Screen>
  );
}

function DeltaBadge({ delta, hasSets }: { delta: ExerciseDelta; hasSets: boolean }) {
  if (!hasSets) {
    return (
      <Text variant="bodySmall" className="text-text-tertiary">
        não executado
      </Text>
    );
  }
  if (delta.status === "first_time") {
    return (
      <Text variant="bodySmall" className="text-text-secondary font-mono">
        {delta.currentBestWeight > 0 ? `${delta.currentBestWeight}kg` : ""}× {delta.currentBestReps}
      </Text>
    );
  }
  if (delta.status === "increase_weight" && delta.deltaKg !== null && delta.deltaKg > 0) {
    return (
      <Text variant="bodySmall" className="text-success font-semibold">
        +{delta.deltaKg}kg ▲
      </Text>
    );
  }
  if (delta.status === "increase_reps" && delta.deltaReps !== null && delta.deltaReps > 0) {
    return (
      <Text variant="bodySmall" className="text-success font-semibold">
        +{delta.deltaReps} rep ▲
      </Text>
    );
  }
  if (delta.status === "regression") {
    return (
      <Text variant="bodySmall" className="text-warning font-semibold">
        -{Math.abs(delta.deltaKg ?? 0)}kg
      </Text>
    );
  }
  return (
    <Text variant="bodySmall" className="text-text-secondary">
      mesmo peso
    </Text>
  );
}
