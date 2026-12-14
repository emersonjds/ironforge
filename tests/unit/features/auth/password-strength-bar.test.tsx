import { PasswordStrengthBar } from "@features/auth/components/password-strength-bar";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

const renderBar = (password: string): ReactTestRenderer => {
  let renderer: ReactTestRenderer | undefined;
  act(() => {
    renderer = create(<PasswordStrengthBar password={password} />);
  });
  if (!renderer) throw new Error("bar did not render");
  return renderer;
};

const strengthLabel = (password: string): string | null => {
  const renderer = renderBar(password);
  const labelled = renderer.root.findAll(
    (node) =>
      typeof node.props.accessibilityLabel === "string" &&
      node.props.accessibilityLabel.startsWith("Força"),
  )[0];
  const label = labelled?.props.accessibilityLabel;
  return typeof label === "string" ? label : null;
};

describe("PasswordStrengthBar", () => {
  it("renders nothing for an empty password", () => {
    expect(renderBar("").root.children).toEqual([]);
  });

  it.each([
    ["abc", "Fraca"],
    ["abcdefgh", "Regular"],
    ["abcdefg1", "Médio"],
    ["Abcdefgh", "Médio"],
    ["Abcdefg1", "Forte"],
    ["Abcdefghij1!", "Excelente"],
    ["Abcdefg1!", "Forte"],
  ])("rates %s as %s", (password, label) => {
    expect(strengthLabel(password)).toBe(`Força da senha: ${label}`);
  });
});
