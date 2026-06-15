"""
Comprehensive Pydantic schemas for CV analysis API with unified models
"""

from typing import Optional, List, Dict, Any, Union
from datetime import datetime, timezone
from pydantic import BaseModel, Field, field_validator, ConfigDict
from enum import Enum


class AnalysisStatus(str, Enum):
    """CV Analysis session status enum"""

    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    ERROR = "error"
    CANCELLED = "cancelled"


class JobStatus(str, Enum):
    """CV Analysis job status enum (for background jobs)"""

    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class ProgressStage(str, Enum):
    """Analysis progress stage enum"""

    INITIALIZING = "initializing"
    EXTRACTING_PDF = "extracting_pdf"
    EXTRACTING_SECTIONS = "extracting_sections"
    ANALYZING_SECTIONS = "analyzing_sections"
    AGGREGATING_RESULTS = "aggregating_results"
    COMPLETED = "completed"
    ERROR = "error"
    CANCELLED = "cancelled"


# SSE Event Models
class SSEEventType(str, Enum):
    """SSE event types"""

    PROGRESS = "progress"
    SECTION_COMPLETE = "section_complete"
    SECTION_ERROR = "section_error"
    FINAL_RESULT = "final_result"
    ERROR = "error"
    CANCELLED = "cancelled"


# Response Models
class APIResponse(BaseModel):
    """Base API response model"""

    success: bool = Field(..., description="Whether the request was successful")
    message: Optional[str] = Field(None, description="Response message")


class CVAnalysisSessionData(BaseModel):
    """CV analysis session data model"""

    id: str = Field(..., description="Session ID")
    file_name: str = Field(..., description="Original file name")
    file_size: int = Field(..., description="File size in bytes")
    status: AnalysisStatus = Field(..., description="Analysis status")
    created_at: datetime = Field(..., description="Session creation timestamp")
    updated_at: datetime = Field(..., description="Last update timestamp")
    completed_at: Optional[datetime] = Field(None, description="Completion timestamp")


class CVAnalysisData(BaseModel):
    """CV analysis data model"""

    overall_score: Optional[float] = Field(None, description="Overall CV score")
    progress_stage: Optional[ProgressStage] = Field(
        None, description="Current analysis stage"
    )
    progress_percent: Optional[float] = Field(
        None, ge=0, le=100, description="Progress percentage"
    )
    analysis_data: Optional[Dict[str, Any]] = Field(
        None, description="Full analysis results"
    )
    created_at: datetime = Field(..., description="Analysis creation timestamp")
    updated_at: datetime = Field(..., description="Last update timestamp")


class CVAnalysisSessionWithData(CVAnalysisSessionData):
    """CV analysis session with optional analysis data"""

    analysis: Optional[CVAnalysisData] = Field(
        None, description="Analysis data if available"
    )


class CreateAnalysisResponse(APIResponse):
    """Response for creating a new CV analysis session"""

    session_id: str = Field(..., description="Created session ID")
    data: CVAnalysisSessionData = Field(..., description="Session data")


class GetAnalysisResponse(APIResponse):
    """Response for getting a specific analysis"""

    data: CVAnalysisSessionWithData = Field(
        ..., description="Analysis session and data"
    )


class GetAnalysesResponse(APIResponse):
    """Response for getting all user analyses"""

    data: List[CVAnalysisSessionWithData] = Field(
        ..., description="List of analysis sessions"
    )
    total: int = Field(..., description="Total number of analyses")


# Job Management Models
class CVAnalysisJobProgress(BaseModel):
    """Progress update for a CV analysis job"""

    job_id: str = Field(..., description="Unique job identifier")
    status: JobStatus = Field(..., description="Current job status")
    progress: float = Field(
        ..., ge=0, le=100, description="Progress percentage (0-100)"
    )
    stage: str = Field(..., description="Current processing stage")
    message: Optional[str] = Field(None, description="Status message")
    data: Optional[Dict[str, Any]] = Field(None, description="Additional data")
    timestamp: datetime = Field(..., description="Timestamp of this update")
    error: Optional[str] = Field(None, description="Error message if failed")
    result_ready: Optional[bool] = Field(
        None, description="Whether final result has been persisted"
    )
    section_completion_data: Optional[Dict[str, Any]] = Field(
        None, description="Section completion metadata for SSE event generation"
    )


class CVAnalysisJobInfo(BaseModel):
    """Complete information about a CV analysis job"""

    job_id: str = Field(..., description="Unique job identifier")
    status: JobStatus = Field(..., description="Current job status")
    progress: float = Field(
        ..., ge=0, le=100, description="Progress percentage (0-100)"
    )
    stage: str = Field(..., description="Current processing stage")
    message: Optional[str] = Field(None, description="Current status message")
    data: Optional[Dict[str, Any]] = Field(None, description="Additional job data")
    error: Optional[str] = Field(None, description="Error message if failed")
    result: Optional[Dict[str, Any]] = Field(None, description="Final analysis result")

    # Timestamps
    created_at: datetime = Field(..., description="Job creation timestamp")
    started_at: Optional[datetime] = Field(None, description="Job start timestamp")
    completed_at: Optional[datetime] = Field(
        None, description="Job completion timestamp"
    )


# Additional Response Models for better API documentation
class StartAnalysisResponse(APIResponse):
    """Response for starting CV analysis"""

    analysis_id: str = Field(..., description="Started analysis job ID")
    session_id: str = Field(..., description="CV analysis session ID")


class JobStatusResponse(APIResponse):
    """Response for job status endpoint"""

    data: CVAnalysisJobProgress = Field(..., description="Job status and progress")


class CancelJobResponse(APIResponse):
    """Response for canceling a job"""

    pass  # Just uses base APIResponse


class ListJobsResponse(APIResponse):
    """Response for listing user jobs"""

    data: Dict[str, CVAnalysisJobProgress] = Field(
        ..., description="Map of job_id to job progress"
    )
    total: int = Field(..., description="Total number of jobs")


# Streaming Event Models
class StreamingEventData(BaseModel):
    """Data structure for streaming events"""

    stage: Optional[str] = Field(None, description="Current processing stage")
    job_id: Optional[str] = Field(None, description="Job identifier")
    status: Optional[str] = Field(None, description="Current status")
    progress: Optional[float] = Field(
        None, ge=0, le=100, description="Progress percentage"
    )
    message: Optional[str] = Field(None, description="Status message")
    data: Optional[Dict[str, Any]] = Field(None, description="Additional data")
    error: Optional[str] = Field(None, description="Error message")

    # Section-specific data
    completed_section: Optional[str] = Field(
        None, description="Recently completed section"
    )
    completed_sections: Optional[List[str]] = Field(
        None, description="All completed sections"
    )
    failed_section: Optional[str] = Field(None, description="Failed section name")
    failed_sections: Optional[List[str]] = Field(
        None, description="All failed sections"
    )
    total_sections: Optional[int] = Field(None, description="Total sections to process")
    completed_count: Optional[int] = Field(
        None, description="Number of completed sections"
    )

    # Final result data
    result: Optional[Dict[str, Any]] = Field(None, description="Final analysis result")


class StreamingEvent(BaseModel):
    """Streaming event for SSE updates"""

    event_type: str = Field(
        ...,
        description="Type of event (progress, section_complete, section_error, final_result, error, cancelled)",
    )
    data: StreamingEventData = Field(..., description="Event data")
    timestamp: str = Field(..., description="ISO timestamp of the event")
    stage: Optional[str] = Field(None, description="Current processing stage")
    progress: Optional[float] = Field(
        None, ge=0, le=100, description="Progress percentage"
    )
    message: Optional[str] = Field(None, description="Human-readable message")


class SSEEvent(BaseModel):
    """SSE event model for server-sent events"""

    event_type: SSEEventType = Field(..., description="Event type")
    data: StreamingEventData = Field(..., description="Structured event data")
    timestamp: str = Field(..., description="Event timestamp")
    stage: Optional[str] = Field(None, description="Current stage")
    progress: Optional[float] = Field(
        None, ge=0, le=100, description="Progress percentage"
    )
    message: Optional[str] = Field(None, description="Event message")


# Typed Streaming Event Models for better type safety
class BaseStreamingEventData(BaseModel):
    """Base class for all streaming event data"""

    stage: Optional[str] = Field(None, description="Current processing stage")
    message: Optional[str] = Field(None, description="Status message")


class ProgressEventData(BaseStreamingEventData):
    """Data for progress events"""

    progress: float = Field(..., ge=0, le=100, description="Progress percentage")
    stage: str = Field(..., description="Current processing stage")
    result: Optional[Dict[str, Any]] = Field(
        None, description="Partial analysis result at this stage"
    )


class SectionCompleteEventData(BaseStreamingEventData):
    """Data for section completion events"""

    completed_section: str = Field(..., description="Recently completed section")
    completed_sections: List[str] = Field(..., description="All completed sections")
    total_sections: int = Field(..., description="Total sections to process")
    completed_count: int = Field(..., description="Number of completed sections")
    failed_sections: Optional[List[str]] = Field(
        default_factory=list, description="All failed sections"
    )
    progress: float = Field(..., ge=0, le=100, description="Progress percentage")
    result: Optional[Dict[str, Any]] = Field(
        None, description="Partial analysis result including completed sections"
    )


class SectionErrorEventData(BaseStreamingEventData):
    """Data for section error events"""

    failed_section: str = Field(..., description="Failed section name")
    error: str = Field(..., description="Error message")
    completed_sections: List[str] = Field(..., description="All completed sections")
    failed_sections: List[str] = Field(..., description="All failed sections")
    total_sections: int = Field(..., description="Total sections to process")
    completed_count: int = Field(..., description="Number of completed sections")
    progress: float = Field(..., ge=0, le=100, description="Progress percentage")
    result: Optional[Dict[str, Any]] = Field(
        None, description="Partial analysis result at time of error"
    )


class FinalResultEventData(BaseStreamingEventData):
    """Data for final result events"""

    result: Dict[str, Any] = Field(..., description="Complete analysis result")
    analysis_ready: bool = Field(True, description="Whether final analysis is persisted")
    overall_score: Optional[float] = Field(None, description="Overall CV score")
    progress: float = Field(
        100.0, ge=100, le=100, description="Progress percentage (always 100)"
    )


class ErrorEventData(BaseStreamingEventData):
    """Data for error events"""

    error: str = Field(..., description="Error message")
    errors: Optional[List[str]] = Field(
        default_factory=list, description="List of all errors"
    )


class CancelledEventData(BaseStreamingEventData):
    """Data for cancellation events"""

    reason: str = Field(..., description="Cancellation reason")


# Union type for all typed event data
TypedStreamingEventData = Union[
    ProgressEventData,
    SectionCompleteEventData,
    SectionErrorEventData,
    FinalResultEventData,
    ErrorEventData,
    CancelledEventData,
]


class TypedSSEEvent(BaseModel):
    """Typed SSE event with specific event data models for better type safety"""

    event_type: SSEEventType = Field(..., description="Event type")
    data: TypedStreamingEventData = Field(..., description="Typed event data")
    timestamp: str = Field(..., description="ISO timestamp of the event")
    job_id: Optional[str] = Field(None, description="Associated job ID")

    model_config = ConfigDict(use_enum_values=True)


class SSEFormatter(BaseModel):
    """Pydantic-based SSE formatter for structured event streaming"""

    @staticmethod
    def format_sse_event(event: TypedSSEEvent) -> str:
        """
        Format a TypedSSEEvent as an SSE-compliant string

        Args:
            event: The typed event to format

        Returns:
            SSE-formatted string ready for streaming
        """
        return f"data: {event.model_dump_json()}\n\n"

    @staticmethod
    def create_progress_event(
        stage: str,
        progress: float,
        message: str,
        job_id: Optional[str] = None,
        result: Optional[Dict[str, Any]] = None,
    ) -> TypedSSEEvent:
        """Create a progress event"""
        return TypedSSEEvent(
            event_type=SSEEventType.PROGRESS,
            data=ProgressEventData(
                stage=stage, progress=progress, message=message, result=result
            ),
            timestamp=datetime.now(timezone.utc).isoformat(),
            job_id=job_id,
        )

    @staticmethod
    def create_section_complete_event(
        completed_section: str,
        completed_sections: List[str],
        total_sections: int,
        completed_count: int,
        progress: float,
        message: str,
        failed_sections: Optional[List[str]] = None,
        job_id: Optional[str] = None,
        result: Optional[Dict[str, Any]] = None,
        stage: Optional[str] = "analyzing_sections",
    ) -> TypedSSEEvent:
        """Create a section completion event"""
        return TypedSSEEvent(
            event_type=SSEEventType.SECTION_COMPLETE,
            data=SectionCompleteEventData(
                stage=stage,
                completed_section=completed_section,
                completed_sections=completed_sections,
                total_sections=total_sections,
                completed_count=completed_count,
                failed_sections=failed_sections or [],
                progress=progress,
                message=message,
                result=result,
            ),
            timestamp=datetime.now(timezone.utc).isoformat(),
            job_id=job_id,
        )

    @staticmethod
    def create_section_error_event(
        failed_section: str,
        error: str,
        completed_sections: List[str],
        failed_sections: List[str],
        total_sections: int,
        completed_count: int,
        progress: float,
        message: str,
        job_id: Optional[str] = None,
        result: Optional[Dict[str, Any]] = None,
    ) -> TypedSSEEvent:
        """Create a section error event"""
        return TypedSSEEvent(
            event_type=SSEEventType.SECTION_ERROR,
            data=SectionErrorEventData(
                failed_section=failed_section,
                error=error,
                completed_sections=completed_sections,
                failed_sections=failed_sections,
                total_sections=total_sections,
                completed_count=completed_count,
                progress=progress,
                message=message,
                result=result,
            ),
            timestamp=datetime.now(timezone.utc).isoformat(),
            job_id=job_id,
        )

    @staticmethod
    def create_final_result_event(
        result: Dict[str, Any],
        message: str = "Analysis completed successfully",
        overall_score: Optional[float] = None,
        analysis_ready: bool = True,
        job_id: Optional[str] = None,
    ) -> TypedSSEEvent:
        """Create a final result event"""
        return TypedSSEEvent(
            event_type=SSEEventType.FINAL_RESULT,
            data=FinalResultEventData(
                stage="completed",
                result=result,
                analysis_ready=analysis_ready,
                overall_score=overall_score,
                progress=100.0,
                message=message,
            ),
            timestamp=datetime.now(timezone.utc).isoformat(),
            job_id=job_id,
        )

    @staticmethod
    def create_error_event(
        error: str,
        errors: Optional[List[str]] = None,
        message: Optional[str] = None,
        job_id: Optional[str] = None,
    ) -> TypedSSEEvent:
        """Create an error event"""
        return TypedSSEEvent(
            event_type=SSEEventType.ERROR,
            data=ErrorEventData(
                error=error,
                errors=errors or [],
                message=message or f"Analysis failed: {error}",
            ),
            timestamp=datetime.now(timezone.utc).isoformat(),
            job_id=job_id,
        )

    @staticmethod
    def create_cancelled_event(
        reason: str, message: Optional[str] = None, job_id: Optional[str] = None
    ) -> TypedSSEEvent:
        """Create a cancellation event"""
        return TypedSSEEvent(
            event_type=SSEEventType.CANCELLED,
            data=CancelledEventData(
                reason=reason, message=message or f"Analysis cancelled: {reason}"
            ),
            timestamp=datetime.now(timezone.utc).isoformat(),
            job_id=job_id,
        )


# Request Models
class GetAnalysesQuery(BaseModel):
    """Query parameters for getting CV analyses"""

    deep: bool = Field(False, description="Include full analysis data")


class ListJobsQuery(BaseModel):
    """Query parameters for listing analysis jobs"""

    limit: int = Field(
        50, ge=1, le=100, description="Maximum number of analyses to return"
    )


class StartAnalysisRequest(BaseModel):
    """Request body for starting analysis (if needed for additional options)"""

    priority: Optional[str] = Field(
        None, description="Analysis priority (low, normal, high)"
    )
    options: Optional[Dict[str, Any]] = Field(
        None, description="Additional analysis options"
    )
    target_role: Optional[str] = Field(
        None, description="Target job role to tailor the analysis"
    )
    target_focus: Optional[str] = Field(
        None, description="Target career focus or cluster"
    )
    ats_optimization: Optional[bool] = Field(
        None, description="Whether ATS optimization is requested"
    )
    simple_reading_mode: Optional[bool] = Field(
        None, description="Whether simple reading mode is requested"
    )


class FileUploadRequest(BaseModel):
    """File upload validation model"""

    file_name: str = Field(
        ..., min_length=1, max_length=255, description="Original file name"
    )
    file_size: int = Field(
        ..., ge=1, le=10 * 1024 * 1024, description="File size in bytes (max 10MB)"
    )
    content_type: str = Field(..., description="File MIME type")

    @field_validator("file_name")
    @classmethod
    def validate_pdf_extension(cls, v: str) -> str:
        if not v.lower().endswith(".pdf"):
            raise ValueError("Only PDF files are supported")
        return v

    @field_validator("content_type")
    @classmethod
    def validate_content_type(cls, v: str) -> str:
        if v not in ["application/pdf", "application/x-pdf"]:
            raise ValueError("Invalid content type for PDF file")
        return v


class AnalysisPathParams(BaseModel):
    """Path parameters for analysis endpoints"""

    analysis_id: str = Field(
        ..., min_length=1, description="Unique analysis job identifier"
    )


class SessionPathParams(BaseModel):
    """Path parameters for session endpoints"""

    session_id: str = Field(..., min_length=1, description="Unique session identifier")


# Enhanced Error Response Models
class ValidationErrorDetail(BaseModel):
    """Detailed validation error information"""

    field: str = Field(..., description="Field that failed validation")
    message: str = Field(..., description="Validation error message")
    value: Optional[Any] = Field(
        None, description="Invalid value that caused the error"
    )


class ErrorResponse(BaseModel):
    """Standard error response model"""

    success: bool = Field(False, description="Always false for error responses")
    message: str = Field(..., description="Error message")
    error_code: Optional[str] = Field(None, description="Specific error code")
    details: Optional[List[ValidationErrorDetail]] = Field(
        None, description="Detailed error information"
    )
    timestamp: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat(),
        description="Error timestamp",
    )


# File upload models
class FileUploadInfo(BaseModel):
    """File upload information"""

    file_key: str = Field(..., description="R2 storage key")
    file_name: str = Field(..., description="Original file name")
    file_size: int = Field(..., description="File size in bytes")
    content_type: str = Field(..., description="File MIME type")
    uploaded_at: datetime = Field(..., description="Upload timestamp")


# Enhanced Response Models with Better Documentation
class HealthCheckResponse(BaseModel):
    """Health check response for CV analysis system"""

    success: bool = Field(True, description="System health status")
    message: str = Field(
        "CV Analysis system is operational", description="Status message"
    )
    version: str = Field("1.0.0", description="API version")
    features: List[str] = Field(
        default=[
            "pdf_upload",
            "real_time_analysis",
            "typed_sse_events",
            "pydantic_validation",
        ],
        description="Available system features",
    )
    timestamp: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat(),
        description="Response timestamp",
    )


# Compatibility aliases for existing code
CVAnalysisJobStatus = JobStatus  # Alias for backwards compatibility
