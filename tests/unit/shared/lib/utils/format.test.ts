import { formatCurrencyBRL, formatDuration, formatSetLine, formatWeight } from "@lib/utils/format";

describe("formatCurrencyBRL", () => {
  it("formata centavos como reais no padrão pt-BR", () => {
    expect(formatCurrencyBRL(25000)).toBe("R$ 250,00");
  });

  it("formata valores quebrados corretamente", () => {
    expect(formatCurrencyBRL(1990)).toBe("R$ 19,90");
  });

  it("zero: formata como R$ 0,00", () => {
    expect(formatCurrencyBRL(0)).toBe("R$ 0,00");
  });
});

describe("formatWeight", () => {
  it("shows whole kilograms without decimals", () => {
    expect(formatWeight(100)).toBe("100 kg");
  });

  it("shows fractional kilograms with one decimal", () => {
    expect(formatWeight(102.5)).toBe("102.5 kg");
  });

  it("converts to pounds with one decimal", () => {
    expect(formatWeight(100, "lb")).toBe("220.5 lb");
  });

  it("shows zero pounds without decimals", () => {
    expect(formatWeight(0, "lb")).toBe("0 lb");
  });
});

describe("formatDuration", () => {
  it("pads minutes and seconds to two digits", () => {
    expect(formatDuration(65)).toBe("01:05");
  });
});

describe("formatSetLine", () => {
  it("joins weight and reps", () => {
    expect(formatSetLine(80, 10)).toBe("80 kg × 10");
  });
});
