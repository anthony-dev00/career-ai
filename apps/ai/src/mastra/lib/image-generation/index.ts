export {
  FAL_MODELS,
  type FalModelId,
  type ImagePreset,
  type ImagePresetTable,
  type ImageGenerationContext,
} from "./types";

export {
  STYLE_PREFIX,
  STYLE_SUFFIX,
  ENRICHMENT_SYSTEM_PROMPT,
  buildFullPrompt,
} from "./style";

export {
  WORK_SIMULATION_IMAGE_PRESETS,
  type WorkSimulationImageType,
} from "./presets/work-simulation";

export {
  CURRICULUM_IMAGE_PRESETS,
  type CurriculumImageType,
} from "./presets/curriculum";

export { generateFalImage, type FalGenerationResult } from "./fal";
export {
  getSignedR2Url,
  uploadImageToR2,
  type R2UploadResult,
} from "./r2";
export {
  generateImage,
  GeneratedImageResult,
  type GeneratedImageResultType,
} from "./generate-image";
