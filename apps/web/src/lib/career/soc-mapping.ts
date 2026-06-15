import { ONET_CODE_REGEX, BLS_CODE_REGEX } from "./constants";

export function isValidOnetCode(code: string): boolean {
  return ONET_CODE_REGEX.test(code);
}

export function isValidBlsCode(code: string): boolean {
  return BLS_CODE_REGEX.test(code);
}

/**
 * Convert an O*NET-SOC code (e.g., "15-1252.00") to a BLS SOC code (e.g., "15-1252").
 * Strips the two-digit decimal suffix used by O*NET for occupation-level detail.
 */
export function onetCodeToBls(onetCode: string): string {
  return onetCode.replace(/\.\d{2}$/, "");
}

/**
 * Convert a BLS SOC code (e.g., "15-1252") to an O*NET-SOC code (e.g., "15-1252.00").
 * Appends ".00" as the default broad occupation suffix.
 * Returns the code unchanged if it already has a decimal suffix.
 */
export function blsCodeToOnet(blsCode: string): string {
  if (/\.\d{2}$/.test(blsCode)) return blsCode;
  return `${blsCode}.00`;
}
