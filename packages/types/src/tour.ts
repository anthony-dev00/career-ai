export interface TourStatusResponse {
  completed: boolean;
  currentStep: number;
}

export interface TourProgressRequest {
  step: number;
  moduleId?: string;
}

export interface TourProgressResponse {
  success: boolean;
}

export interface TourCompleteRequest {
  moduleId?: string;
}

export interface TourCompleteResponse {
  success: boolean;
}
