import { WeekConfigNote } from "@features/workout/components/week-config-note";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { screenText } from "../../../support/screen";

const renderNote = async (
  props: Parameters<typeof WeekConfigNote>[0],
): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<WeekConfigNote {...props} />);
  });
  if (!renderer) throw new Error("note did not render");
  return renderer;
};

const labelled = (renderer: ReactTestRenderer, label: string) =>
  renderer.root.findAll((node) => node.props.accessibilityLabel === label);

describe("WeekConfigNote", () => {
  it("shows the week, volume, target RIR and the coach's note", async () => {
    const renderer = await renderNote({
      config: { weekNumber: 3, volumeMultiplier: 0.9, rir: 2, intensityNote: "Semana de deload" },
    });

    expect(screenText(renderer)).toContain("Semana 3 · Volume 90% · RIR 2");
    expect(screenText(renderer)).toContain("Semana de deload");
    expect(
      labelled(renderer, "Semana 3, volume 90 por cento, RIR alvo 2, Semana de deload").length,
    ).toBeGreaterThan(0);
  });

  it("shows only the parts the coach set", async () => {
    const renderer = await renderNote({
      config: { weekNumber: 2, volumeMultiplier: 1, rir: null, intensityNote: "Foco na técnica" },
    });

    expect(screenText(renderer)).toContain("Semana 2");
    expect(screenText(renderer)).not.toContain("Volume");
    expect(screenText(renderer)).not.toContain("RIR");
    expect(labelled(renderer, "Semana 2, Foco na técnica").length).toBeGreaterThan(0);
  });

  it("renders nothing without a config", async () => {
    const renderer = await renderNote({ config: null });

    expect(screenText(renderer)).toBe("");
  });
});
