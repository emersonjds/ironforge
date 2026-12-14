import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { cssInterop } from "nativewind";
import { router } from "expo-router";
import { Screen, VStack, HStack, Text, Card, Button, Input } from "@ui/index";
import { SEED_MESOCYCLE } from "@features/plans/data/seed-plan";
import { getExercise } from "@features/exercises/data/catalog";
import {
  deltaVsPrevious,
  sessionTotalVolume,
  sessionDurationSeconds,
  type ExerciseDelta,
} from "@features/workout/lib/session-stats";
import {
  useLastFinishedSession,
  updateLastFinishedSessionNotes,
} from "@features/workout/hooks/use-last-finished-session";
import { useLoadHistoryStore, useRemoteLoadHistory } from "@entities/load-history";
import { formatDuration } from "@lib/utils/format";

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
  const sessionPlanDay = session?.planDayId
    ? SEED_MESOCYCLE.days.find((day) => day.id === session.planDayId)
    : undefined;

  useEffect(() => {
    if (!session || !sessionPlanDay) return;
    sessionPlanDay.exercises.forEach((planExercise) => {
      void hydrateForExercise(session.athleteId, planExercise.exerciseId);
    });
  }, [session, sessionPlanDay, hydrateForExercise]);

  const exerciseIdsWithoutLocalHistory = (sessionPlanDay?.exercises ?? [])
    .map((planExercise) => planExercise.exerciseId)
    .filter(
      (exerciseId) =>
        session &&
        historyEntries[`${session.athleteId}:${exerciseId}`] !== undefined &&
        !getPreviousSessionEntries(session.athleteId, exerciseId, session.id).length,
    );
  const remotePreviousSets = useRemoteLoadHistory(exerciseIdsWithoutLocalHistory, session?.id ?? "");

  const deltas = useMemo<ExerciseDelta[]>(() => {
    if (!session || !sessionPlanDay) return [];
    return sessionPlanDay.exercises.map((pe) => {
      const localPreviousSets = getPreviousSessionEntries(session.athleteId, pe.exerciseId, session.id);
      return deltaVsPrevious({
        currentSets: session.sets,
        previousSets: localPreviousSets.length ? localPreviousSets : (remotePreviousSets[pe.exerciseId] ?? []),
        planExerciseId: pe.id,
      });
    });
  }, [session, sessionPlanDay, historyEntries, getPreviousSessionEntries, remotePreviousSets]);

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

  const planDay = sessionPlanDay;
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
            <Text className="text-2xs text-success uppercase tracking-widest font-semibold">SESSÃO CONCLUÍDA</Text>
          </HStack>
          <Text variant="title">{planDay?.name ?? "Treino"}</Text>
          {/* Stats row */}
          <HStack space={3}>
            <Text variant="bodySmall">{formatDuration(durationS)}</Text>
            <Text className="text-text-disabled">·</Text>
            <Text variant="bodySmall">{totalSets} série{totalSets === 1 ? "" : "s"}</Text>
            <Text className="text-text-disabled">·</Text>
            <Text variant="bodySmall">{(totalVolume / 1000).toFixed(1)}t</Text>
          </HStack>
        </VStack>

        {/* Delta section */}
        <VStack space={4}>
          <Text variant="label">O QUE MUDOU vs. última sessão</Text>
          <Card variant="raised" padding="none">
            <VStack space={0}>
              {deltas.map((d, i) => {
                const exercise = (() => {
                  const pe = planDay?.exercises.find((p) => p.id === d.exerciseId);
                  return pe ? getExercise(pe.exerciseId) : undefined;
                })();
                const hasSets = session.sets.some((s) => s.planExerciseId === d.exerciseId);
                const isLast = i === deltas.length - 1;
                return (
                  <View key={d.exerciseId}>
                    <HStack justify="between" align="center" className="px-5 py-4">
                      <Text className="text-sm text-text-primary flex-1 mr-4">
                        {exercise?.name ?? "—"}
                      </Text>
                      <DeltaBadge delta={d} hasSets={hasSets} />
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
    return <Text variant="bodySmall" className="text-text-tertiary">não executado</Text>;
  }
  if (delta.status === "first_time") {
    return (
      <Text variant="bodySmall" className="text-text-secondary font-mono">
        {delta.currentBestWeight > 0 ? `${delta.currentBestWeight}kg` : ""}× {delta.currentBestReps}
      </Text>
    );
  }
  if (delta.status === "increase_weight" && delta.deltaKg !== null && delta.deltaKg > 0) {
    return <Text variant="bodySmall" className="text-success font-semibold">+{delta.deltaKg}kg ▲</Text>;
  }
  if (delta.status === "increase_reps" && delta.deltaReps !== null && delta.deltaReps > 0) {
    return <Text variant="bodySmall" className="text-success font-semibold">+{delta.deltaReps} rep ▲</Text>;
  }
  if (delta.status === "regression") {
    return <Text variant="bodySmall" className="text-warning font-semibold">-{Math.abs(delta.deltaKg ?? 0)}kg</Text>;
  }
  return <Text variant="bodySmall" className="text-text-secondary">mesmo peso</Text>;
}
