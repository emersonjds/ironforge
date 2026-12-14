import type { Playback } from "@entities/video";
import { DemoPlayer } from "@entities/video/ui/demo-player";
import { Alert, InteractionManager, Linking } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { press, screenText } from "../../../support/screen";

const mockIframe = jest.fn((_props: { mute: boolean; onError: () => void }) => null);
jest.mock(
  "react-native-youtube-iframe",
  () => (props: { mute: boolean; onError: () => void }) => mockIframe(props),
);

const mockPlayer = { loop: false };
const mockVideoView = jest.fn((_props: { accessibilityLabel: string }) => null);
jest.mock("expo-video", () => ({
  useVideoPlayer: (_source: { uri: string }, setup: (player: { loop: boolean }) => void) => {
    setup(mockPlayer);
    return mockPlayer;
  },
  VideoView: (props: { accessibilityLabel: string }) => mockVideoView(props),
}));

const YOUTUBE: Playback = {
  kind: "youtube",
  youtubeVideoId: "abc",
  embedUrl: "https://youtube.com/embed/abc",
  watchUrl: "https://youtube.com/watch?v=abc",
  thumbnailUrl: "https://img.youtube.com/abc.jpg",
};

const renderPlayer = async (element: React.ReactElement): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(element);
  });
  if (!renderer) throw new Error("player did not render");
  return renderer;
};

const lastIframeProps = () => {
  const props = mockIframe.mock.calls.at(-1)?.[0];
  if (!props) throw new Error("youtube player not mounted");
  return props;
};

describe("DemoPlayer", () => {
  beforeEach(() => jest.clearAllMocks());

  it("plays YouTube with sound, mutes on tap and offers the app when the embed fails", async () => {
    const openSpy = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    const renderer = await renderPlayer(<DemoPlayer playback={YOUTUBE} width={320} />);

    expect(lastIframeProps().mute).toBe(false);
    await press(renderer, "Silenciar vídeo");
    expect(lastIframeProps().mute).toBe(true);
    await press(renderer, "Ativar som");
    expect(lastIframeProps().mute).toBe(false);

    await act(async () => lastIframeProps().onError());
    expect(screenText(renderer)).toContain("Este vídeo não abre aqui.");
    await press(renderer, "Assistir no YouTube, abre outro aplicativo");
    expect(openSpy).toHaveBeenCalledWith("https://youtube.com/watch?v=abc");
  });

  it("refuses a watch link outside YouTube and says so", async () => {
    const openSpy = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const renderer = await renderPlayer(
      <DemoPlayer
        playback={{ ...YOUTUBE, watchUrl: "https://youtube.com.evil.io/watch" }}
        width={320}
      />,
    );
    await act(async () => lastIframeProps().onError());
    await press(renderer, "Assistir no YouTube, abre outro aplicativo");
    expect(openSpy).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith("Não foi possível abrir este link.");
  });

  it("shows the poster until the entering transition ends", async () => {
    const cancel = jest.fn();
    let finishTransition: () => void = () => undefined;
    jest.spyOn(InteractionManager, "runAfterInteractions").mockImplementation((task) => {
      finishTransition = () => {
        if (typeof task === "function") task();
      };
      return { cancel, then: jest.fn(), done: jest.fn() };
    });
    const renderer = await renderPlayer(<DemoPlayer playback={YOUTUBE} deferMount />);

    expect(mockIframe).not.toHaveBeenCalled();
    await act(async () => finishTransition());
    expect(mockIframe).toHaveBeenCalled();
    await act(async () => renderer.unmount());
    expect(cancel).toHaveBeenCalled();
  });

  it("loops an uploaded file in the native player", async () => {
    await renderPlayer(
      <DemoPlayer
        playback={{
          kind: "file",
          url: "https://cdn/v.mp4",
          expiresAt: "2026-12-31T00:00:00.000Z",
          thumbnailUrl: null,
        }}
      />,
    );

    expect(mockPlayer.loop).toBe(true);
    expect(mockVideoView.mock.calls[0]?.[0].accessibilityLabel).toBe(
      "Player de vídeo do exercício",
    );
  });

  it("says why the video is unavailable", async () => {
    const renderer = await renderPlayer(
      <DemoPlayer playback={{ kind: "unavailable", reason: "Vídeo em processamento" }} />,
    );

    expect(screenText(renderer)).toContain("Vídeo em processamento");
  });
});
