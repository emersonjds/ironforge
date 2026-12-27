import { useExercise } from "@entities/exercise";
import {
  useLoadHistoryStore,
  useRemoteLoadHistory,
  useSuggestNextSet,
} from "@entities/load-history";
import { useAuthStore } from "@features/auth/store";
import {
  type KeypadValues,
  NumericKeypadSheet,
} from "@features/workout/components/numeric-keypad-sheet";
import { RestTimerBar } from "@features/workout/components/rest-timer-bar";
import { SetRow } from "@features/workout/components/set-row";
import { persistLastFinishedSession } from "@features/workout/hooks/use-last-finished-session";
import { useRestTimer } from "@features/workout/hooks/use-rest-timer";
import { useSessionTimer } from "@features/workout/hooks/use-session-timer";
import { useWeekVolumeMultiplier } from "@features/workout/hooks/use-week-volume-multiplier";
import { bestE1RM } from "@features/workout/lib/e1rm";
import { detectPRs } from "@features/workout/lib/pr-detection";
import { useActiveSessionStore } from "@features/workout/store";
import { haptics } from "@lib/haptics";
import { formatDuration } from "@lib/utils/format";
import { colors } from "@theme/colors";
import { HStack, Text, VStack } from "@ui/index";
import { router, useFocusEffect } from "expo-router";
import { cssInterop } from "nativewind";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PlanExercise } from "@/types/domain";

cssInterop(Pressable, { className: "style" });
cssInterop(View, { className: "style" });
cssInterop(ScrollView, { className: "style" });

export const PENDING_SETS_NOTICE_DELAY_MS = 3000;
const NO_EXTERNAL_LOAD: string[] = ["bodyweight", "band"];

export function WorkoutLoggerScreen() {
  const session = useActiveSessionStore((s) => s.session);
  const planDay = useActiveSessionStore((s) => s.planDay);
  const currentIdx = useActiveSessionStore((s) => s.currentExerciseIndex);
  const logSet = useActiveSessionStore((s) => s.logSet);
  const editSet = useActiveSessionStore((s) => s.editSet);
  const deleteSet = useActiveSessionStore((s) => s.deleteSet);
  const nextExercise = useActiveSessionStore((s) => s.nextExercise);
  const prevExercise = useActiveSessionStore((s) => s.prevExercise);
  const endSession = useActiveSessionStore((s) => s.endSession);
  const cancelSession = useActiveSessionStore((s) => s.cancelSession);
  const setsForExercise = useActiveSessionStore((s) => s.setsForExercise);
  const pendingSets = useActiveSessionStore(
    (s) => s.session?.sets.filter((setLog) => setLog.syncedAt === null).length ?? 0,
  );
  const hasPendingSets = pendingSets > 0;
  const [pendingNoticeVisible, setPendingNoticeVisible] = useState(false);
  useEffect(() => {
    if (!hasPendingSets) {
      setPendingNoticeVisible(false);
      return;
    }
    const timer = setTimeout(() => setPendingNoticeVisible(true), PENDING_SETS_NOTICE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [hasPendingSets]);
  const clearPendingAction = useActiveSessionStore((s) => s.clearPendingAction);

  const signedInId = useAuthStore((s) => s.user?.id ?? "user-ricardo");
  const athleteId = session?.athleteId ?? signedInId;
  const elapsed = useSessionTimer(session?.startedAt ?? null);
  const timer = useRestTimer();
  const insets = useSafeAreaInsets();
  const [keypadVisible, setKeypadVisible] = useState(false);
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [lastPRMessage, setLastPRMessage] = useState<string | null>(null);

  const planExercise: PlanExercise | undefined = planDay?.exercises[currentIdx];

  useFocusEffect(
    useCallback(() => {
      const pending = useActiveSessionStore.getState().pendingAction;
      if (pending?.type === "openKeypad" && pending.planExerciseId === planExercise?.id) {
        clearPendingAction();
        setKeypadVisible(true);
      }
    }, [planExercise?.id, clearPendingAction]),
  );
  const chosenExerciseId = useActiveSessionStore((s) =>
    planExercise ? (s.exerciseChoices[planExercise.id] ?? planExercise.exerciseId) : null,
  );
  const { exercise, isLoading: exerciseLoading } = useExercise(chosenExerciseId);
  const supersetPartnerId = planExercise?.isSupersetWith ?? null;
  const supersetPartner =
    (supersetPartnerId ? planDay?.exercises.find((e) => e.id === supersetPartnerId) : null) ?? null;
  const { exercise: supersetPartnerExercise } = useExercise(supersetPartner?.exerciseId ?? null);

  const doneSets = planExercise ? setsForExercise(planExercise.id) : [];

  // Historical suggestion from LoadHistory (cross-session, persisted)
  const activeExerciseId = chosenExerciseId ?? "";
  const activeMovementPattern = exercise?.movementPattern ?? "push_h";
  const activePlanExercise = planExercise ?? {
    id: "",
    exerciseId: "",
    order: 0,
    targetSets: 1,
    repRangeMin: 1,
    repRangeMax: 12,
    restSeconds: 90,
    targetRir: 2,
    isSupersetWith: null,
    coachNote: null,
  };
  const localEntries = useLoadHistoryStore(
    (state) => state.entries[`${athleteId}:${activeExerciseId}`],
  );
  const localPreviousSets = useLoadHistoryStore
    .getState()
    .getPreviousSessionEntries(athleteId, activeExerciseId, session?.id ?? "");
  const needsRemoteHistory =
    Boolean(activeExerciseId) && localEntries !== undefined && !localPreviousSets.length;
  const remoteHistory = useRemoteLoadHistory(
    needsRemoteHistory ? [activeExerciseId] : [],
    session?.id ?? "",
  );
  const remotePreviousSets = remoteHistory.previousSets[activeExerciseId] ?? [];
  const volumeMultiplier = useWeekVolumeMultiplier(planDay?.id);
  const historicalSuggestion = useSuggestNextSet({
    athleteId,
    exerciseId: activeExerciseId,
    planExercise: activePlanExercise,
    movementPattern: activeMovementPattern,
    equipment: exercise?.equipment ?? "barbell",
    volumeMultiplier,
    fallbackEntries: remotePreviousSets,
    fallbackLoading: remoteHistory.isLoading,
    sessionId: session?.id ?? "",
  });
  const previousSessionSets = (
    localPreviousSets.length ? localPreviousSets : remotePreviousSets
  ).sort((first, second) => first.performedAt.localeCompare(second.performedAt));
  const lastDoneSet = doneSets.at(-1);
  const prefill = lastDoneSet
    ? { weight: lastDoneSet.weight, reps: lastDoneSet.reps }
    : historicalSuggestion && historicalSuggestion.reason !== "first_time"
      ? historicalSuggestion
      : null;

  if (!session || !planDay || !planExercise) {
    return (
      <View className="flex-1 bg-bg items-center justify-center">
        <Text variant="title">Nenhuma sessão ativa</Text>
        <Pressable onPress={() => router.dismiss()} className="mt-4">
          <Text variant="bodySmall" className="text-text-accent">
            voltar para home
          </Text>
        </Pressable>
      </View>
    );
  }

  if (!exercise) {
    return (
      <View className="flex-1 bg-bg items-center justify-center">
        {exerciseLoading ? (
          <ActivityIndicator color={colors.forest[500]} />
        ) : (
          <Text variant="bodySmall">Não foi possível carregar este exercício agora.</Text>
        )}
      </View>
    );
  }

  const totalSets = planExercise.targetSets;
  const totalExercises = planDay.exercises.length;
  const activeSetIndex = Math.max(0, ...doneSets.map((set) => set.setIndex)) + 1;
  const isLastSet = doneSets.length >= totalSets;
  const isLastExercise = currentIdx === totalExercises - 1;
  const hydratingHistory = !doneSets.length && historicalSuggestion === null;
  const canOneTap =
    !hydratingHistory &&
    prefill !== null &&
    (prefill.weight > 0 || NO_EXTERNAL_LOAD.includes(exercise.equipment));
  const prefillLoad = prefill && prefill.weight > 0 ? prefill.weight : undefined;
  const hint = !doneSets.length ? (historicalSuggestion?.note ?? null) : null;
  const editingSet = doneSets.find((set) => set.id === editingSetId) ?? null;

  function handleOpenKeypad() {
    if (isLastSet) return;
    setKeypadVisible(true);
  }

  function handleLogPrefill() {
    if (prefill) handleConfirmSet({ kg: prefill.weight, reps: prefill.reps, rir: null });
  }

  function closeKeypad() {
    setKeypadVisible(false);
    setEditingSetId(null);
  }

  function openEdit(setId: string) {
    setEditingSetId(setId);
    setKeypadVisible(true);
  }

  function handleEditSet(values: KeypadValues) {
    if (editingSetId)
      editSet(editingSetId, { weight: values.kg, reps: values.reps, rir: values.rir });
    setLastPRMessage(null);
    haptics.setLogged();
    closeKeypad();
  }

  function confirmDelete(setId: string, setNumber: number) {
    Alert.alert(`Excluir a série ${setNumber}?`, undefined, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () => {
          deleteSet(setId);
          setLastPRMessage(null);
          closeKeypad();
        },
      },
    ]);
  }

  function handleConfirmSet(values: KeypadValues) {
    if (!planExercise || !exercise) return;
    if (setsForExercise(planExercise.id).length > doneSets.length) return;
    setKeypadVisible(false);
    const logged = logSet({
      planExerciseId: planExercise.id,
      exerciseId: planExercise.exerciseId,
      setIndex: activeSetIndex,
      weight: values.kg,
      reps: values.reps,
      rir: values.rir,
      restTakenSeconds: null,
    });
    haptics.setLogged();

    const prs = detectPRs({
      currentSet: { weight: logged.weight, reps: logged.reps },
      history: doneSets
        .filter((s) => s.planExerciseId === planExercise.id)
        .map((s) => ({ weight: s.weight, reps: s.reps })),
    });
    if (prs.length) {
      const e1rm = prs.find((p) => p.type === "e1rm");
      const repMax = prs.find((p) => p.type === "rep_max");
      if (e1rm) setLastPRMessage(`🏆 Novo recorde de força! ~${e1rm.weight.toFixed(1)}kg`);
      else if (repMax) setLastPRMessage(`🏆 Novo recorde! ${repMax.weight}kg × ${repMax.reps}`);
      haptics.pr();
    } else {
      setLastPRMessage(null);
    }

    const isSecondOfSuperset =
      supersetPartner !== null && planExercise.order > supersetPartner.order;
    const shouldStartTimer = !supersetPartner || isSecondOfSuperset;
    if (shouldStartTimer) {
      timer.start(planExercise.restSeconds);
    }
  }

  async function handleEndSession() {
    const finished = endSession();
    if (finished) {
      await persistLastFinishedSession(finished);
      router.replace("/(workout)/summary");
    }
  }

  function confirmCancel() {
    Alert.alert(
      "Encerrar treino?",
      `${doneSets.length} série${doneSets.length === 1 ? "" : "s"} registrada${doneSets.length === 1 ? "" : "s"}.`,
      [
        { text: "Continuar treinando", style: "cancel" },
        {
          text: "Salvar e sair",
          onPress: handleEndSession,
        },
        {
          text: "Descartar",
          style: "destructive",
          onPress: () => {
            cancelSession();
            router.dismiss();
          },
        },
      ],
    );
  }

  const previousHistorySummary = doneSets.map((s) => `${s.weight}×${s.reps}`).join(", ") || "—";

  const sessionBestE1RM = bestE1RM(doneSets.map((s) => ({ weight: s.weight, reps: s.reps })));

  // iOS: insets.top já inclui status bar + notch/Dynamic Island
  // Android: StatusBar.currentHeight cobre a barra de status
  const topPad = Platform.OS === "android" ? (StatusBar.currentHeight ?? 24) : insets.top;
  const bottomPad = Math.max(insets.bottom, 20);

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: topPad }}>
      {/* ── Navbar ─────────────────────────────────── */}
      <View className="px-4 pb-3 border-b border-border-subtle">
        <HStack justify="between" align="center" className="h-14">
          {/* Botão X — área de toque 44×44, claramente fora do status bar */}
          <Pressable
            onPress={confirmCancel}
            hitSlop={12}
            accessibilityLabel="Encerrar treino"
            accessibilityRole="button"
            className="w-10 h-10 rounded-full border border-border bg-bg-raised items-center justify-center active:opacity-60"
          >
            <Text className="text-text-primary text-sm font-bold">✕</Text>
          </Pressable>

          <Text className="font-mono text-text-primary text-xl font-bold tabular-nums">
            {formatDuration(elapsed)}
          </Text>

          <View className="w-10" />
        </HStack>

        {/* Barra de progresso */}
        <View className="h-1 rounded-full bg-bg-sunken overflow-hidden">
          <View
            className="h-full bg-forest-500 rounded-full"
            style={{ width: `${((currentIdx + 1) / totalExercises) * 100}%` }}
          />
        </View>
        <HStack justify="between" align="center" className="mt-2">
          <Text className="text-2xs text-text-tertiary tracking-widest uppercase">
            exercício {currentIdx + 1} de {totalExercises}
          </Text>
          <Text className="text-2xs text-text-tertiary tracking-widest uppercase">
            {planDay.name}
          </Text>
        </HStack>
        {pendingNoticeVisible && hasPendingSets && (
          <Text accessibilityLiveRegion="polite" className="mt-1 text-2xs text-text-tertiary">
            {pendingSets} {pendingSets === 1 ? "série" : "séries"} aguardando conexão
          </Text>
        )}
      </View>

      {/* ── Conteúdo scrollável ─────────────────────── */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: 24 }}
      >
        <VStack space={6}>
          {supersetPartner && supersetPartnerExercise ? (
            <View className="self-start px-3 py-2 rounded-full bg-forest-500/15 border border-forest-500/40">
              <Text className="text-2xs font-semibold tracking-widest text-forest-400 uppercase">
                SUPERSET · com {supersetPartnerExercise.name}
              </Text>
            </View>
          ) : null}

          <VStack space={2}>
            <HStack space={2} align="center">
              <Text variant="title" className="text-text-primary flex-1">
                {exercise.name}
              </Text>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: "/(workout)/exercise/[planExerciseId]",
                    params: {
                      planExerciseId: planExercise.id,
                      exerciseId: exercise.id,
                      targetSets: String(planExercise.targetSets),
                      repRangeMin: String(planExercise.repRangeMin),
                      repRangeMax: String(planExercise.repRangeMax),
                      targetRir: String(planExercise.targetRir),
                      ...(planExercise.coachNote ? { coachNote: planExercise.coachNote } : {}),
                    },
                  })
                }
                hitSlop={8}
                accessibilityLabel={`Detalhes de ${exercise.name}`}
                accessibilityRole="button"
                className="w-8 h-8 rounded-full border border-border items-center justify-center active:opacity-60"
              >
                <Text className="text-sm font-bold text-text-tertiary">ⓘ</Text>
              </Pressable>
            </HStack>
            <HStack space={2} align="center">
              <Text className="text-xs text-text-tertiary uppercase tracking-widest">
                {prettyEquipment(exercise.equipment)}
              </Text>
              {sessionBestE1RM > 0 ? (
                <>
                  <View className="w-px h-3 bg-border" />
                  <Text className="text-xs text-text-tertiary">
                    máx. estimado {sessionBestE1RM.toFixed(1)}kg
                  </Text>
                </>
              ) : null}
            </HStack>
          </VStack>

          {hint ? (
            <Text
              accessibilityRole="text"
              accessibilityLiveRegion="polite"
              className="text-xs text-text-secondary"
            >
              {hint}
            </Text>
          ) : null}

          {previousHistorySummary !== "—" ? (
            <View className="flex-row items-center gap-3 px-4 py-3 rounded-lg bg-bg-sunken border border-border-subtle">
              <Text className="text-2xs text-text-tertiary uppercase tracking-widest">Sessão:</Text>
              <Text className="text-xs font-mono text-text-secondary flex-1">
                {previousHistorySummary}
              </Text>
            </View>
          ) : null}

          <VStack space={3}>
            <HStack className="px-3 pb-2">
              <Text variant="label" className="w-8">
                #
              </Text>
              <Text variant="label" className="w-24">
                anterior
              </Text>
              <View className="flex-1 flex-row justify-center gap-3">
                <Text variant="label" className="w-16 text-center">
                  kg
                </Text>
                <Text variant="label" className="w-12 text-center">
                  reps
                </Text>
                <Text variant="label" className="w-10 text-center">
                  rir
                </Text>
              </View>
              <View className="w-6" />
            </HStack>

            {Array.from({ length: totalSets }).map((_, i) => {
              const done = doneSets[i];
              const setNumber = done ? done.setIndex : activeSetIndex + i - doneSets.length;
              const status = done ? "done" : setNumber === activeSetIndex ? "active" : "pending";
              return (
                <SetRow
                  key={setNumber}
                  index={setNumber}
                  status={status}
                  previous={previousSessionSets[i] ?? null}
                  weight={
                    done ? done.weight : status === "active" && canOneTap ? prefillLoad : undefined
                  }
                  reps={
                    done ? done.reps : status === "active" && canOneTap ? prefill?.reps : undefined
                  }
                  rir={done?.rir}
                  targetReps={`${planExercise.repRangeMin}-${planExercise.repRangeMax}`}
                  onPress={done ? () => openEdit(done.id) : handleOpenKeypad}
                  onLog={canOneTap ? handleLogPrefill : undefined}
                  onDelete={done ? () => confirmDelete(done.id, setNumber) : undefined}
                />
              );
            })}
          </VStack>

          {lastPRMessage ? (
            <View className="self-start px-3 py-2 rounded-full bg-success/15 border border-success/40">
              <Text className="text-success font-bold uppercase tracking-widest text-2xs">
                {lastPRMessage}
              </Text>
            </View>
          ) : null}
        </VStack>
      </ScrollView>

      {/* ── Rest timer ──────────────────────────────── */}
      {timer.active ? (
        <RestTimerBar
          remainingSeconds={timer.remainingSeconds}
          totalSeconds={timer.totalSeconds}
          onAdjust={timer.adjust}
          onSkip={timer.stop}
        />
      ) : null}

      {/* ── CTA bottom — home indicator iOS / nav bar Android ── */}
      <View
        className="px-5 pt-4 border-t border-border-subtle bg-bg"
        style={{ paddingBottom: bottomPad }}
      >
        {isLastSet ? (
          <VStack space={3}>
            <Text className="text-xs text-text-tertiary text-center uppercase tracking-widest">
              Exercício concluído
            </Text>
            <HStack space={3}>
              <Pressable
                onPress={() => prevExercise()}
                disabled={currentIdx === 0}
                accessibilityLabel="Exercício anterior"
                className={`flex-1 h-14 rounded-xl border border-border items-center justify-center ${currentIdx === 0 ? "opacity-30" : "active:opacity-60"}`}
              >
                <Text className="text-text-secondary font-semibold text-sm">◄ voltar</Text>
              </Pressable>
              {isLastExercise ? (
                <Pressable
                  onPress={handleEndSession}
                  accessibilityLabel="Finalizar treino"
                  className="flex-[2] h-14 rounded-xl bg-forest-500 items-center justify-center active:opacity-80"
                >
                  <Text className="text-white font-bold uppercase tracking-wider text-base">
                    ✓ finalizar
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => {
                    nextExercise();
                    timer.stop();
                    setLastPRMessage(null);
                  }}
                  accessibilityLabel="Próximo exercício"
                  className="flex-[2] h-14 rounded-xl bg-forest-500 items-center justify-center active:opacity-80"
                >
                  <Text className="text-white font-bold uppercase tracking-wider text-base">
                    próximo ►
                  </Text>
                </Pressable>
              )}
            </HStack>
          </VStack>
        ) : (
          <Pressable
            onPress={canOneTap ? handleLogPrefill : handleOpenKeypad}
            onLongPress={handleOpenKeypad}
            accessibilityRole="button"
            accessibilityLabel={
              canOneTap && prefill
                ? `Registrar série ${activeSetIndex}: ${prefillLoad ? `${formatKg(prefillLoad)} quilos, ` : ""}${prefill.reps} repetições`
                : hydratingHistory
                  ? `Registrar série ${activeSetIndex}`
                  : `Definir carga da série ${activeSetIndex}`
            }
            accessibilityHint="Toque duas vezes para registrar. Mantenha pressionado para editar."
            className="h-16 rounded-xl bg-forest-500 items-center justify-center flex-row gap-3 active:opacity-80"
          >
            <Text className="text-white font-bold uppercase tracking-wider text-base">
              {canOneTap || hydratingHistory
                ? `✓ REGISTRAR SÉRIE ${activeSetIndex}`
                : "DEFINIR CARGA"}
            </Text>
            {canOneTap && prefill ? (
              <Text className="text-sm font-medium" style={{ color: colors.text.inverse }}>
                {prefillLoad ? `${formatKg(prefillLoad)}kg×` : ""}
                {prefill.reps}
              </Text>
            ) : hydratingHistory ? (
              <Text className="text-sm font-medium" style={{ color: colors.text.inverse }}>
                {planExercise.repRangeMin}-{planExercise.repRangeMax}
              </Text>
            ) : null}
          </Pressable>
        )}
      </View>

      <NumericKeypadSheet
        visible={keypadVisible}
        initial={
          editingSet
            ? { kg: editingSet.weight, reps: editingSet.reps, rir: editingSet.rir }
            : {
                kg: prefill?.weight ?? 0,
                reps: prefill?.reps ?? planExercise.repRangeMin,
                rir: planExercise.targetRir,
              }
        }
        previous={
          doneSets.length
            ? (() => {
                const last = doneSets[doneSets.length - 1]!;
                return { kg: last.weight, reps: last.reps, rir: last.rir };
              })()
            : null
        }
        suggestion={historicalSuggestion}
        onClose={closeKeypad}
        onConfirm={editingSet ? handleEditSet : handleConfirmSet}
        onDelete={editingSet ? () => confirmDelete(editingSet.id, editingSet.setIndex) : undefined}
      />
    </View>
  );
}

function prettyEquipment(eq: string): string {
  const map: Record<string, string> = {
    barbell: "barra",
    dumbbell: "halteres",
    machine: "máquina",
    cable: "cabo",
    bodyweight: "peso corporal",
    kettlebell: "kettlebell",
    smith: "smith",
  };
  return map[eq] ?? eq;
}

function formatKg(v: number): string {
  return v % 1 === 0 ? String(v) : v.toFixed(1);
}
