import { describe, expect, it } from "vitest";

import {
  onetCodeToBls,
  blsCodeToOnet,
  isValidOnetCode,
  isValidBlsCode,
} from "@/lib/career/soc-mapping";

describe("onetCodeToBls", () => {
  it("strips the decimal suffix from an O*NET code", () => {
    expect(onetCodeToBls("15-1252.00")).toBe("15-1252");
  });

  it("strips non-zero decimal suffixes", () => {
    expect(onetCodeToBls("11-1011.03")).toBe("11-1011");
  });

  it("returns the code unchanged if there is no decimal suffix", () => {
    expect(onetCodeToBls("15-1252")).toBe("15-1252");
  });
});

describe("blsCodeToOnet", () => {
  it("appends .00 to a BLS code", () => {
    expect(blsCodeToOnet("15-1252")).toBe("15-1252.00");
  });

  it("does not double-append if the code already has a decimal suffix", () => {
    expect(blsCodeToOnet("15-1252.00")).toBe("15-1252.00");
    expect(blsCodeToOnet("11-1011.03")).toBe("11-1011.03");
  });
});

describe("isValidOnetCode", () => {
  it("accepts valid O*NET-SOC codes", () => {
    expect(isValidOnetCode("15-1252.00")).toBe(true);
    expect(isValidOnetCode("11-1011.03")).toBe(true);
    expect(isValidOnetCode("29-1141.00")).toBe(true);
  });

  it("rejects codes without a decimal suffix", () => {
    expect(isValidOnetCode("15-1252")).toBe(false);
  });

  it("rejects codes with wrong digit counts", () => {
    expect(isValidOnetCode("1-1252.00")).toBe(false);
    expect(isValidOnetCode("15-125.00")).toBe(false);
    expect(isValidOnetCode("15-1252.0")).toBe(false);
  });

  it("rejects non-numeric characters", () => {
    expect(isValidOnetCode("AB-CDEF.GH")).toBe(false);
  });

  it("rejects empty string", () => {
    expect(isValidOnetCode("")).toBe(false);
  });
});

describe("isValidBlsCode", () => {
  it("accepts valid BLS SOC codes", () => {
    expect(isValidBlsCode("15-1252")).toBe(true);
    expect(isValidBlsCode("11-1011")).toBe(true);
    expect(isValidBlsCode("29-1141")).toBe(true);
  });

  it("rejects codes with a decimal suffix", () => {
    expect(isValidBlsCode("15-1252.00")).toBe(false);
  });

  it("rejects codes with wrong digit counts", () => {
    expect(isValidBlsCode("1-1252")).toBe(false);
    expect(isValidBlsCode("15-125")).toBe(false);
  });

  it("rejects non-numeric characters", () => {
    expect(isValidBlsCode("AB-CDEF")).toBe(false);
  });

  it("rejects empty string", () => {
    expect(isValidBlsCode("")).toBe(false);
  });
});
