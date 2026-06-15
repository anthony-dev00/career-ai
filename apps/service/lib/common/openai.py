from loguru import logger
import os
from typing import Optional, Any, get_origin, get_args
from openai import AsyncOpenAI
from pydantic import BaseModel, Field
from openai.types.responses import ResponseInputParam, EasyInputMessage

class OpenAIMessage(BaseModel):
    user_message: str = Field(description="The user message to generate a response for")
    system_message: Optional[str] = Field(
        default=None, description="The system message to generate a response for"
    )
    developer_message: Optional[str] = Field(
        default=None, description="The developer message to generate a response for"
    )


class OpenAIClient:
    def __init__(
        self,
        model: str = os.getenv("OPENAI_MODEL", "gpt-5-mini"),
        api_key: Optional[str] = None,
        use_fake: Optional[bool] = None,
    ):
        self.model = model
        self.fake = use_fake if use_fake is not None else os.getenv("OPENAI_FAKE") == "1"
        self._api_key = api_key or os.getenv("OPENAI_API_KEY")
        self.client: Optional[AsyncOpenAI] = None

        if self.fake:
            # No network calls should be made when fake mode is enabled
            logger.info("OpenAI client running in fake mode; no API calls will be made.")
            return

        if not self._api_key:
            logger.warning(
                "OpenAI API key is not configured. Features that rely on OpenAI will be disabled until OPENAI_API_KEY is set."
            )
            return

        self.client = AsyncOpenAI(
            api_key=self._api_key,
        )

    @property
    def is_configured(self) -> bool:
        return self.fake or self.client is not None

    def _ensure_client(self) -> AsyncOpenAI:
        if self.fake:
            raise RuntimeError(
                "OpenAI client is running in fake mode and does not have a live HTTP client."
            )
        if not self.client:
            raise RuntimeError(
                "OpenAI API key is not configured. Please set OPENAI_API_KEY to enable this feature."
            )
        return self.client

    def _fake_value_for_field(self, field) -> Any:
        """Produce a minimal value for a pydantic field to satisfy validation."""
        annotation = field.annotation
        origin = get_origin(annotation)
        args = get_args(annotation)

        # Handle Optional/Union types by picking the first non-None option
        if origin in (list, set, tuple, dict):
            return origin()  # empty collection of the right type

        if origin is not None:
            # Optional[T] / Union[T, None]
            non_none_args = [arg for arg in args if arg is not type(None)]  # noqa: E721
            if non_none_args:
                annotation = non_none_args[0]
                origin = get_origin(annotation)
                args = get_args(annotation)

        if annotation is str:
            return "fake"
        if annotation is bool:
            return False
        if annotation is int:
            return 0
        if annotation is float:
            return 0.0
        if origin is not None and getattr(origin, "__name__", "") == "Literal" and args:
            return args[0]
        if annotation and isinstance(annotation, type) and issubclass(annotation, BaseModel):
            return self._fake_model_instance(annotation)
        return None

    def _fake_model_instance(self, model_cls: type[BaseModel]) -> BaseModel:
        values: dict[str, Any] = {}
        for name, field in model_cls.model_fields.items():
            if not field.is_required:
                continue
            values[name] = self._fake_value_for_field(field)
        return model_cls.model_validate(values)

    def _fake_structured_response(self, response_format: Any):
        parsed = (
            self._fake_model_instance(response_format)
            if isinstance(response_format, type) and issubclass(response_format, BaseModel)
            else None
        )
        return type("FakeResponse", (), {"output_text": "fake-response", "output_parsed": parsed})

    def _fake_text_response(self):
        return type("FakeResponse", (), {"output_text": "fake-response"})

    async def response_structured(
        self,
        messages: OpenAIMessage,
        response_format: Any,
    ):
        if self.fake:
            return self._fake_structured_response(response_format)

        client = self._ensure_client()
        text: ResponseInputParam = []
        if messages.system_message:
            text.append(
                EasyInputMessage(role="system", content=messages.system_message)
            )
        if messages.developer_message:
            text.append(
                EasyInputMessage(role="developer", content=messages.developer_message)
            )
        text.append(EasyInputMessage(role="user", content=messages.user_message))

        params = {
            "model": self.model,
            "input": text,
            "text_format": response_format,
        }

        return await client.responses.parse(**params)

    async def response_text(self, messages: OpenAIMessage):
        if self.fake:
            return self._fake_text_response()

        client = self._ensure_client()
        text: ResponseInputParam = []
        if messages.system_message:
            text.append(
                EasyInputMessage(role="system", content=messages.system_message)
            )
        if messages.developer_message:
            text.append(
                EasyInputMessage(role="developer", content=messages.developer_message)
            )
        if messages.user_message:
            text.append(EasyInputMessage(role="user", content=messages.user_message))

        return await client.responses.create(
            model=self.model,
            input=text,
        )
