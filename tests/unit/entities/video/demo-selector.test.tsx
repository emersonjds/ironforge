import type { ExerciseDemo } from "@entities/video";
import { DemoSelector } from "@entities/video/ui/demo-selector";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { hasPressable, press, screenText } from "../../../support/screen";

jest.mock("expo-image", () => ({ Image: () => null }));

const CATALOG_DEMO: ExerciseDemo = {
  exerciseId: "ex-bench-barbell",
  videoId: "video-catalog",
  title: "Catálogo",
  source: "youtube",
  performerGender: "all",
  coachNote: null,
  isPrimary: true,
  ownedByCoach: false,
  coach: null,
  playback: {
    kind: "youtube",
    youtubeVideoId: "abc",
    embedUrl: "https://youtube.com/embed/abc",
    watchUrl: "https://youtube.com/watch?v=abc",
    thumbnailUrl: "https://img.youtube.com/abc.jpg",
  },
};

const ORPHAN_COACH_DEMO: ExerciseDemo = {
  ...CATALOG_DEMO,
  videoId: "video-coach",
  source: "upload",
  ownedByCoach: true,
  coach: null,
  playback: { kind: "unavailable", reason: "processing" },
};

const renderSelector = async (
  demos: ExerciseDemo[],
  onSelect = jest.fn(),
): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<DemoSelector demos={demos} activeIndex={0} onSelect={onSelect} />);
  });
  if (!renderer) throw new Error("selector did not render");
  return renderer;
};

describe("DemoSelector", () => {
  it("renders nothing for a single demo", async () => {
    const renderer = await renderSelector([CATALOG_DEMO]);
    expect(renderer.root.children).toEqual([]);
  });

  it("names a coach demo generically when the coach is unknown and selects it", async () => {
    const onSelect = jest.fn();
    const renderer = await renderSelector([CATALOG_DEMO, ORPHAN_COACH_DEMO], onSelect);
    expect(screenText(renderer)).toContain("CatálogoPersonal");
    expect(hasPressable(renderer, "Demonstração do catálogo")).toBe(true);
    await press(renderer, "Demonstração de seu personal, seu personal");
    expect(onSelect).toHaveBeenCalledWith(1);
  });
});
