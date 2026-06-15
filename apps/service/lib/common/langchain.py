import os
from langchain_openai import ChatOpenAI


if not os.environ.get("OPENAI_API_KEY"):
    raise ValueError("OPENAI_API_KEY is not set")

OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY")
OPENAI_MODEL = os.environ.get("OPENAI_MODEL", "gpt-5-mini")

model = ChatOpenAI(model=OPENAI_MODEL, api_key=OPENAI_API_KEY)
