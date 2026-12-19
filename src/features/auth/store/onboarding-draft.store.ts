import { create } from "zustand";
import type { Experience, Goal, UnitSystem } from "@/types/enums";

interface OnboardingDraftState {
  goal: Goal | null;
  experienceLevel: Experience | null;
  unitSystem: UnitSystem;
  bodyweightKg: number | null;
  restrictions: string[];
  setStep1: (data: { goal: Goal; experienceLevel: Experience; unitSystem: UnitSystem }) => void;
  setStep2: (data: { bodyweightKg: number | null; restrictions: string[] }) => void;
  reset: () => void;
}

// Not persisted — session-only store for passing data between onboarding steps
export const useOnboardingDraftStore = create<OnboardingDraftState>()((set) => ({
  goal: null,
  experienceLevel: null,
  unitSystem: "kg",
  bodyweightKg: null,
  restrictions: [],
  setStep1: (data) => set(data),
  setStep2: (data) => set(data),
  reset: () =>
    set({
      goal: null,
      experienceLevel: null,
      unitSystem: "kg",
      bodyweightKg: null,
      restrictions: [],
    }),
}));
