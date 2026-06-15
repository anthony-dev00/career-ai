import pytest
from pydantic import BaseModel

from lib.common.openai import OpenAIClient, OpenAIMessage


class _SampleModel(BaseModel):
    summary: str


@pytest.mark.asyncio
async def test_fake_structured_response(monkeypatch):
    monkeypatch.setenv("OPENAI_FAKE", "1")

    client = OpenAIClient()
    response = await client.response_structured(
        messages=OpenAIMessage(user_message="hi"),
        response_format=_SampleModel,
    )

    assert response.output_text == "fake-response"
    assert isinstance(response.output_parsed, _SampleModel)
    assert response.output_parsed.summary


@pytest.mark.asyncio
async def test_fake_text_response(monkeypatch):
    monkeypatch.setenv("OPENAI_FAKE", "1")

    client = OpenAIClient()
    response = await client.response_text(
        messages=OpenAIMessage(user_message="hi")
    )

    assert response.output_text == "fake-response"
