import os
from dotenv import load_dotenv

from deepgram import DeepgramClient, DeepgramClientOptions

load_dotenv()

API_KEY = os.getenv("DEEPGRAM_API_KEY")

deepgram = DeepgramClient(api_key=API_KEY)
