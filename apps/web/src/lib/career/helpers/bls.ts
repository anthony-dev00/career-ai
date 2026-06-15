import {
  OEWS_AREA_NATIONAL,
  OEWS_INDUSTRY_CROSS_INDUSTRY,
} from "../constants/bls";

/**
 * Build an OEWS series ID.
 *
 * Format: `OEUM{area}{industry}{occupation}{datatype}`
 * - area: 7 chars (default national "0000000")
 * - industry: 6 chars (default cross-industry "000000")
 * - occupation: 6 chars — BLS SOC code with hyphen removed (e.g., "15-1252" -> "151252")
 * - datatype: 2 chars (e.g., "04" for median)
 */
export function buildOewsSeriesId(
  socCode: string,
  dataType: string,
  area: string = OEWS_AREA_NATIONAL,
  industry: string = OEWS_INDUSTRY_CROSS_INDUSTRY,
): string {
  const occupation = socCode.replaceAll("-", "");
  return `OEUM${area}${industry}${occupation}${dataType}`;
}

/**
 * Build an Employment Projections (EP) occupation series ID.
 *
 * Format: `EUUM{occupation}{datatype}`
 * - occupation: 6 chars — SOC code with hyphen removed
 * - datatype: 2 chars
 */
export function buildEpSeriesId(
  socCode: string,
  dataType: string,
): string {
  const occupation = socCode.replaceAll("-", "");
  return `EUUM${occupation}${dataType}`;
}
