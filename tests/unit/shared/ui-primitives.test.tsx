import { haptics } from "@lib/haptics";
import { AppHeader, Button, Card, EmptyState, Input } from "@ui/index";
import type { ReactElement } from "react";
import { Text } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { press, screenText } from "../../support/screen";

jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock("@lib/haptics", () => ({ haptics: { tap: jest.fn() } }));

const render = async (element: ReactElement): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(element);
  });
  if (!renderer) throw new Error("did not render");
  return renderer;
};

const textField = (renderer: ReactTestRenderer) =>
  renderer.root.findAll(
    (node) =>
      typeof node.props.onFocus === "function" &&
      typeof node.props.className === "string" &&
      node.props.className.includes("h-12"),
  )[0];

const fire = async (renderer: ReactTestRenderer, handler: "onFocus" | "onBlur"): Promise<void> => {
  const callback = textField(renderer)?.props[handler];
  if (typeof callback !== "function") throw new Error(`no ${handler}`);
  await act(async () => callback({}));
};

describe("Input", () => {
  it("highlights the border while focused and forwards focus events", async () => {
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    const renderer = await render(
      <Input label="Peso" hint="em kg" onFocus={onFocus} onBlur={onBlur} />,
    );
    expect(screenText(renderer)).toBe("Pesoem kg");
    await fire(renderer, "onFocus");
    expect(textField(renderer)?.props.className).toContain("border-forest-500");
    await fire(renderer, "onBlur");
    expect(textField(renderer)?.props.className).toContain("border-border");
    expect(onFocus).toHaveBeenCalled();
    expect(onBlur).toHaveBeenCalled();
  });

  it("shows the error instead of the hint and works without handlers", async () => {
    const renderer = await render(<Input error="Obrigatório" hint="em kg" />);
    expect(screenText(renderer)).toBe("Obrigatório");
    expect(textField(renderer)?.props.className).toContain("border-error");
    await fire(renderer, "onFocus");
    await fire(renderer, "onBlur");
    expect(textField(renderer)?.props.className).toContain("border-error");
  });
});

describe("AppHeader", () => {
  it("shows the bell with the unread dot and opens the profile from the avatar", async () => {
    const onPressBell = jest.fn();
    const onPressAvatar = jest.fn();
    const renderer = await render(
      <AppHeader
        avatarUrl="https://example.com/a.png"
        hasNotifications
        onPressBell={onPressBell}
        onPressAvatar={onPressAvatar}
      />,
    );
    const dots = renderer.root.findAll(
      (node) =>
        typeof node.props.className === "string" &&
        node.props.className.includes("rounded-full bg-forest-500"),
    );
    expect(dots.length).toBeGreaterThan(0);
    await press(renderer, "Notificações");
    await press(renderer, "Abrir perfil");
    expect(onPressBell).toHaveBeenCalled();
    expect(onPressAvatar).toHaveBeenCalled();
  });

  it("hides the dot, and both buttons when not asked for", async () => {
    const withBell = await render(<AppHeader onPressBell={jest.fn()} />);
    expect(
      withBell.root.findAll(
        (node) =>
          typeof node.props.className === "string" &&
          node.props.className.includes("rounded-full bg-forest-500"),
      ),
    ).toEqual([]);
    const bare = await render(<AppHeader showBell={false} />);
    expect(bare.root.findAll((node) => node.props.accessibilityRole === "button")).toEqual([]);
  });
});

describe("Card", () => {
  it("defaults to the medium padded card and accepts other variants", async () => {
    const plain = await render(
      <Card>
        <Text>conteúdo</Text>
      </Card>,
    );
    expect(
      plain.root.findAll(
        (node) =>
          typeof node.props.className === "string" && node.props.className.startsWith("rounded-xl"),
      )[0]?.props.className,
    ).toContain("p-5 bg-bg-raised border border-border");
    const accent = await render(<Card variant="accent" padding="none" className="mt-2" />);
    expect(
      accent.root.findAll(
        (node) =>
          typeof node.props.className === "string" && node.props.className.startsWith("rounded-xl"),
      )[0]?.props.className,
    ).toContain("p-0 bg-bg-raised border border-forest-500/40 mt-2");
  });
});

describe("EmptyState", () => {
  it("renders a custom icon, and hides the action without a handler", async () => {
    const renderer = await render(
      <EmptyState title="Vazio" icon={<Text>ícone</Text>} actionLabel="Tentar" />,
    );
    expect(screenText(renderer)).toBe("íconeVazio");
  });
});

describe("Button", () => {
  const handler = (renderer: ReactTestRenderer, name: "onPressIn" | "onPressOut" | "onPress") => {
    const callback = renderer.root.findAll(
      (node) => node.props.accessibilityRole === "button" && typeof node.props[name] === "function",
    )[0]?.props[name];
    if (typeof callback !== "function") throw new Error(`no ${name}`);
    return callback;
  };

  it("forwards press in and out and skips the haptic when turned off", async () => {
    const onPressIn = jest.fn();
    const onPressOut = jest.fn();
    const onPress = jest.fn();
    const renderer = await render(
      <Button
        label="Salvar"
        haptic={false}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={onPress}
      />,
    );
    await act(async () => {
      handler(renderer, "onPressIn")({});
      handler(renderer, "onPressOut")({});
      handler(renderer, "onPress")({});
    });
    expect(onPressIn).toHaveBeenCalled();
    expect(onPressOut).toHaveBeenCalled();
    expect(onPress).toHaveBeenCalled();
    expect(haptics.tap).not.toHaveBeenCalled();
  });

  it("animates without handlers and taps by default", async () => {
    const renderer = await render(<Button label="Salvar" />);
    await act(async () => {
      handler(renderer, "onPressIn")({});
      handler(renderer, "onPressOut")({});
      handler(renderer, "onPress")({});
    });
    expect(haptics.tap).toHaveBeenCalled();
  });
});
