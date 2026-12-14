import type { ExerciseDemo } from "@entities/video";
import { ExerciseDemoSection } from "@entities/video/ui/exercise-demo-section";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { press, screenText } from "../../../support/screen";

const mockDemos: { data: ExerciseDemo[] | undefined; isLoading: boolean; isError: boolean } = {
  data: undefined,
  isLoading: false,
  isError: false,
};
jest.mock("@entities/video/hooks/use-exercise-demos", () => ({
  useExerciseDemos: () => mockDemos,
}));

const mockPlayer = jest.fn((_props: { playback: ExerciseDemo["playback"] }) => null);
jest.mock("@entities/video/ui/demo-player", () => ({
  DemoPlayer: (props: { playback: ExerciseDemo["playback"] }) => mockPlayer(props),
}));

const mockImage = jest.fn((_props: { source: { uri: string } }) => null);
jest.mock("expo-image", () => ({
  Image: (props: { source: { uri: string } }) => mockImage(props),
}));

const COACH_DEMO: ExerciseDemo = {
  exerciseId: "ex-bench-barbell",
  videoId: "video-coach",
  title: "Do seu personal",
  source: "upload",
  performerGender: "all",
  coachNote: "Desça controlando.",
  isPrimary: true,
  ownedByCoach: true,
  coach: { id: "coach-1", name: "Rafa", avatarUrl: "https://example.com/rafa.png" },
  playback: { kind: "unavailable", reason: "processing" },
};

const LIBRARY_DEMO: ExerciseDemo = {
  ...COACH_DEMO,
  videoId: "video-library",
  title: "Biblioteca",
  coachNote: null,
  isPrimary: false,
  ownedByCoach: false,
  coach: null,
  playback: { kind: "unavailable", reason: "missing" },
};

const renderSection = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<ExerciseDemoSection exerciseId="ex-bench-barbell" />);
  });
  if (!renderer) throw new Error("section did not render");
  return renderer;
};

describe("ExerciseDemoSection", () => {
  beforeEach(() => {
    Object.assign(mockDemos, { data: undefined, isLoading: false, isError: false });
    jest.clearAllMocks();
  });

  it("shows only a spinner while demos load", async () => {
    mockDemos.isLoading = true;
    const renderer = await renderSection();
    expect(screenText(renderer)).toBe("");
    expect(mockPlayer).not.toHaveBeenCalled();
  });

  it("says there is no video when the exercise has no demo", async () => {
    mockDemos.data = [];
    const renderer = await renderSection();
    expect(screenText(renderer)).toBe("Sem vídeo para este exercício.");
  });

  it("says the video could not load on error", async () => {
    mockDemos.isError = true;
    const renderer = await renderSection();
    expect(screenText(renderer)).toBe("Não foi possível carregar o vídeo agora.");
  });

  it("credits the coach with the avatar, shows the note and switches demos", async () => {
    mockDemos.data = [COACH_DEMO, LIBRARY_DEMO];
    const renderer = await renderSection();
    const text = screenText(renderer);
    expect(text).toContain("Rafa · seu personal");
    expect(text).toContain("Desça controlando.");
    expect(text).toContain("Outras demonstrações");
    expect(mockImage).toHaveBeenCalledWith(
      expect.objectContaining({ source: { uri: "https://example.com/rafa.png" } }),
    );
    expect(mockPlayer).toHaveBeenLastCalledWith({ playback: COACH_DEMO.playback });

    await press(renderer, "Ver demonstração: Biblioteca");
    expect(mockPlayer).toHaveBeenLastCalledWith({ playback: LIBRARY_DEMO.playback });
    expect(screenText(renderer)).not.toContain("Rafa · seu personal");
    expect(screenText(renderer)).not.toContain("Execução");
  });

  it("falls back to an icon for a coach without avatar and hides the picker for one demo", async () => {
    mockDemos.data = [{ ...COACH_DEMO, coach: { id: "coach-1", name: "Rafa", avatarUrl: null } }];
    const renderer = await renderSection();
    expect(screenText(renderer)).toContain("Rafa · seu personal");
    expect(mockImage).not.toHaveBeenCalled();
    expect(screenText(renderer)).not.toContain("Outras demonstrações");
  });
});
