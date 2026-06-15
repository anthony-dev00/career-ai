import argparse
import asyncio
import json
import math
import os
from datetime import datetime, UTC
from pathlib import Path
from typing import Optional

import dotenv
import fitz
import tiktoken
from openai import AsyncOpenAI
from pinecone import PineconeAsyncio, ServerlessSpec

# ==========================================================
#                    ENVIRONMENT CONFIG
# ==========================================================
dotenv.load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
PINECONE_API_KEY = os.getenv("PINECONE_API_KEY")
INDEX_NAME = os.getenv("PINECONE_INDEX_NAME", "pdf-embeddings")

client = AsyncOpenAI(api_key=OPENAI_API_KEY)
enc = tiktoken.encoding_for_model("text-embedding-3-large")

STATE_ROOT = Path(__file__).resolve().parent / "batches"
STATE_ROOT.mkdir(parents=True, exist_ok=True)


# ==========================================================
#                 PDF → EMBEDDINGS → PINECONE
# ==========================================================
class PDFVectorizer:
    def __init__(
        self,
        path: Optional[str] = None,
        *,
        state_dir: Optional[Path] = None,
        storage_root: Optional[Path] = None,
        max_tokens: int = 1024,
        batch_size: int = 10,
    ):
        self.storage_root = Path(storage_root or STATE_ROOT)
        self.storage_root.mkdir(parents=True, exist_ok=True)

        if state_dir is not None:
            self.state_dir = Path(state_dir)
        else:
            if not path:
                raise ValueError("PDF path is required when state_dir is not provided.")
            slug = Path(path).stem.replace(" ", "_")
            timestamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
            self.state_dir = self.storage_root / f"{timestamp}-{slug}"
        self.state_dir.mkdir(parents=True, exist_ok=True)

        self.progress_file = self.state_dir / "progress.json"
        self.batch_file = self.state_dir / "batch_input.jsonl"
        self.chunks_file = self.state_dir / "chunks.jsonl"
        self.embeddings_file = self.state_dir / "embeddings.jsonl"

        self.path = path
        self.max_tokens = max_tokens
        self.batch_size = batch_size
        self.chunks: list[str] = []
        self.embeddings: list[list[float]] = []

        progress = self.load_progress()
        if not self.path:
            self.path = progress.get("pdf_path")
        if not self.path:
            raise ValueError("PDF path could not be determined from progress.")

        self.save_progress(
            {
                "pdf_path": self.path,
                "state_dir": str(self.state_dir),
                "max_tokens": self.max_tokens,
                "batch_size": self.batch_size,
            }
        )

    @classmethod
    def from_batch_id(
        cls,
        batch_id: str,
        *,
        storage_root: Optional[Path] = None,
        max_tokens: int = 1024,
        batch_size: int = 10,
    ):
        search_root = Path(storage_root or STATE_ROOT)
        for candidate in search_root.iterdir():
            progress_path = candidate / "progress.json"
            if not progress_path.exists():
                continue
            try:
                with open(progress_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
            except json.JSONDecodeError:
                continue
            if data.get("batch_id") == batch_id:
                pdf_path = data.get("pdf_path")
                return cls(
                    path=pdf_path,
                    state_dir=candidate,
                    storage_root=search_root,
                    max_tokens=max_tokens,
                    batch_size=batch_size,
                )
        raise FileNotFoundError(f"State directory for batch ID '{batch_id}' not found.")

    # ---------- Persistence ----------
    def save_progress(self, data: dict):
        current = self.load_progress()
        current.update(data)
        with open(self.progress_file, "w", encoding="utf-8") as f:
            json.dump(current, f, indent=2)

    def load_progress(self):
        if self.progress_file.exists():
            with open(self.progress_file, "r", encoding="utf-8") as f:
                return json.load(f)
        return {}

    def save_chunks(self):
        with open(self.chunks_file, "w", encoding="utf-8") as f:
            for chunk in self.chunks:
                f.write(json.dumps(chunk) + "\n")
        self.save_progress(
            {
                "chunks_file": str(self.chunks_file),
                "chunk_count": len(self.chunks),
            }
        )

    def load_chunks(self):
        if self.chunks_file.exists():
            with open(self.chunks_file, "r", encoding="utf-8") as f:
                self.chunks = [json.loads(line) for line in f if line.strip()]
        return self.chunks

    def save_embeddings(self):
        with open(self.embeddings_file, "w", encoding="utf-8") as f:
            for embedding in self.embeddings:
                f.write(json.dumps(embedding) + "\n")
        self.save_progress(
            {
                "embeddings_file": str(self.embeddings_file),
                "embeddings_count": len(self.embeddings),
            }
        )

    def load_embeddings(self):
        if self.embeddings_file.exists():
            with open(self.embeddings_file, "r", encoding="utf-8") as f:
                self.embeddings = [json.loads(line) for line in f if line.strip()]
        return self.embeddings

    # ---------- PDF & Chunking ----------
    def extract_text(self):
        print("[1/6] Extracting text from PDF...")
        pdf = fitz.open(self.path)
        pages = [page.get_text("text") for page in pdf]
        pdf.close()
        return pages

    def chunk_text(self, text: str):
        tokens = enc.encode(text)
        for i in range(0, len(tokens), self.max_tokens):
            chunk = enc.decode(tokens[i:i + self.max_tokens])
            self.chunks.append(chunk)

    def chunk_pdf(self):
        if self.chunks_file.exists():
            print("Chunks already exist on disk – loading cached chunks.")
            self.load_chunks()
            print(f"Total chunks: {len(self.chunks)}")
            return

        print("[2/6] Splitting into ~1024-token chunks...")
        for page in self.extract_text():
            self.chunk_text(page)
        print(f"Total chunks: {len(self.chunks)}")
        self.save_chunks()

    # ---------- OpenAI Batch ----------
    def prepare_batch_file(self):
        if not self.chunks:
            self.load_chunks()
        if not self.chunks:
            raise RuntimeError("No chunks available. Run chunk_pdf() first.")

        print("[3/6] Writing OpenAI batch JSONL...")
        with open(self.batch_file, "w", encoding="utf-8") as f:
            for i, chunk in enumerate(self.chunks):
                req = {
                    "custom_id": f"chunk-{i}",
                    "method": "POST",
                    "url": "/v1/embeddings",
                    "body": {
                        "model": "text-embedding-3-large",
                        "input": chunk
                    }
                }
                f.write(json.dumps(req) + "\n")
        self.save_progress({"batch_input_file": str(self.batch_file)})
        print(f"Batch input saved → {self.batch_file}")

    async def submit_batch(self):
        print("[4/6] Uploading batch file to OpenAI...")
        with open(self.batch_file, "rb") as batch_fp:
            file = await client.files.create(file=batch_fp, purpose="batch")
        print(f"Uploaded. File ID: {file.id}")

        batch = await client.batches.create(
            input_file_id=file.id,
            endpoint="/v1/embeddings",
            completion_window="24h"
        )

        info = {
            "batch_id": batch.id,
            "file_id": file.id,
            "status": batch.status,
            "submitted": datetime.now(UTC).isoformat()
        }
        self.save_progress(info)
        print(f"State directory → {self.state_dir}")
        print(f"Batch submitted → ID {batch.id}")
        return batch.id

    async def poll_batch_status(self, batch_id, interval: int = 60):
        print(f"Polling batch status every {interval} s...")
        while True:
            batch = await client.batches.retrieve(batch_id)
            status = batch.status
            print(f"Status: {status}")
            self.save_progress({
                "batch_id": batch_id,
                "status": status,
                "last_check": datetime.now(UTC).isoformat()
            })
            if status in ("completed", "failed", "cancelled"):
                return batch
            await asyncio.sleep(interval)

    async def retrieve_batch(self, batch_id):
        batch = await client.batches.retrieve(batch_id)
        self.save_progress({
            "batch_id": batch_id,
            "status": batch.status,
            "last_check": datetime.now(UTC).isoformat()
        })
        return batch

    async def parse_batch_output(self, batch_id, force: bool = False):
        if self.embeddings_file.exists() and not force:
            print("[5/6] Embeddings already parsed – loading cached vectors.")
            self.load_embeddings()
            return

        print("[5/6] Parsing batch output...")
        batch = await client.batches.retrieve(batch_id)
        output_file = batch.output_file_id
        if not output_file:
            raise RuntimeError("❌ No output file found; batch failed.")
        file_resp = await client.files.content(output_file)
        lines = file_resp.text.strip().split("\n")
        data = [json.loads(line) for line in lines if line.strip()]
        self.embeddings = [item["response"]["body"]["data"][0]["embedding"] for item in data]
        print(f"Embeddings parsed: {len(self.embeddings)}")
        self.save_embeddings()
        self.save_progress(
            {
                "output_file_id": output_file,
                "parsed_at": datetime.now(UTC).isoformat(),
            }
        )

    # ---------- Pinecone Upsert ----------
    async def upsert_to_pinecone(self, namespace: str = "default"):
        print("[6/6] Uploading embeddings to Pinecone …")
        progress = self.load_progress()
        if "batch_id" not in progress:
            raise RuntimeError("Batch ID missing – run embedding step first.")
        if progress.get("pinecone_synced"):
            print("Pinecone upload already recorded as complete. Skipping.")
            return

        if not self.chunks:
            self.load_chunks()
        if not self.embeddings:
            self.load_embeddings()
        if not self.chunks or not self.embeddings:
            raise RuntimeError("Embeddings or chunks missing – ensure steps 1-5 are complete.")
        if len(self.chunks) != len(self.embeddings):
            raise RuntimeError("Mismatch between chunk count and embedding count.")

        namespace = namespace or "default"

        async with PineconeAsyncio(api_key=PINECONE_API_KEY) as pc:
            if not await pc.has_index(INDEX_NAME):
                print("Creating index in Pinecone …")
                await pc.create_index(
                    name=INDEX_NAME,
                    dimension=3072,
                    metric="cosine",
                    spec=ServerlessSpec(cloud="aws", region="us-east-1"),
                    deletion_protection="disabled"
                )

            desc = await pc.describe_index(INDEX_NAME)
            host = desc.host

            async with pc.IndexAsyncio(host=host) as index:
                total = len(self.embeddings)
                cursor = 0
                current_batch = max(1, self.batch_size)

                while cursor < total:
                    end = min(cursor + current_batch, total)
                    vectors = [
                        {
                            "id": f"chunk-{i}",
                            "values": self.embeddings[i],
                            "metadata": {
                                "text": self.chunks[i][:1500],
                                "source": os.path.basename(self.path),
                                "timestamp": datetime.now(UTC).isoformat(),
                                "batch_id": progress["batch_id"]
                            }
                        }
                        for i in range(cursor, end)
                    ]

                    try:
                        await index.upsert(vectors=vectors, namespace=namespace)
                    except Exception as e:
                        current_range = end - cursor
                        print(f"⚠️ Upsert failed [{cursor}:{end}] → {e}")
                        if current_range == 1:
                            raise
                        current_batch = max(1, current_range // 2)
                        print(f"Retrying with smaller batch size ({current_batch}).")
                        await asyncio.sleep(3)
                        continue

                    pct = math.ceil((end / total) * 100)
                    print(f"Uploaded {end}/{total} ({pct}%)")
                    cursor = end
                    current_batch = max(1, self.batch_size)
                    await asyncio.sleep(0)

        progress["pinecone_synced"] = True
        progress["synced_at"] = datetime.now(UTC).isoformat()
        progress["namespace"] = namespace
        self.save_progress(progress)
        print("✅ Upload complete and batch ID saved.")


# ==========================================================
#                         CLI HELPERS
# ==========================================================
async def handle_submit(args):
    vectorizer = PDFVectorizer(
        path=args.pdf,
        max_tokens=args.max_tokens,
        batch_size=args.batch_size,
    )
    vectorizer.chunk_pdf()
    vectorizer.prepare_batch_file()
    batch_id = await vectorizer.submit_batch()
    print(f"📎 Batch ID: {batch_id}")
    print(f"🗂️ State directory: {vectorizer.state_dir}")

    if args.poll:
        batch = await vectorizer.poll_batch_status(batch_id, interval=args.interval)
        if batch.status != "completed":
            print(f"Batch finished with status: {batch.status}")
            return
        await vectorizer.parse_batch_output(batch_id, force=args.force)
        await vectorizer.upsert_to_pinecone(namespace=args.namespace)


async def handle_finalize(args):
    vectorizer = PDFVectorizer.from_batch_id(
        args.batch_id,
        max_tokens=args.max_tokens,
        batch_size=args.batch_size,
    )
    if args.pdf:
        vectorizer.path = args.pdf
        vectorizer.save_progress({"pdf_path": vectorizer.path})

    if args.poll:
        batch = await vectorizer.poll_batch_status(args.batch_id, interval=args.interval)
    else:
        batch = await vectorizer.retrieve_batch(args.batch_id)

    if batch.status != "completed":
        print(f"Batch status is '{batch.status}'. Complete the batch before syncing.")
        return

    await vectorizer.parse_batch_output(args.batch_id, force=args.force)
    await vectorizer.upsert_to_pinecone(namespace=args.namespace)


def build_parser():
    parser = argparse.ArgumentParser(description="PDF → OpenAI Batch → Pinecone pipeline.")
    subparsers = parser.add_subparsers(dest="command", required=True)

    submit = subparsers.add_parser("submit", help="Chunk a PDF and submit an embeddings batch.")
    submit.add_argument("pdf", help="Path to the PDF to ingest.")
    submit.add_argument("--max-tokens", type=int, default=1024, help="Max tokens per chunk.")
    submit.add_argument(
        "--batch-size",
        type=int,
        default=10,
        help="Vectors per Pinecone upsert request (lower avoids payload limits).",
    )
    submit.add_argument(
        "--poll",
        action="store_true",
        help="Wait for the batch to complete and sync immediately.",
    )
    submit.add_argument(
        "--interval",
        type=int,
        default=60,
        help="Polling interval in seconds when --poll is used.",
    )
    submit.add_argument(
        "--namespace",
        type=str,
        default="default",
        help="Pinecone namespace for upserts when --poll is used.",
    )
    submit.add_argument(
        "--force",
        action="store_true",
        help="Re-parse embeddings even if cached (when --poll is set).",
    )

    finalize = subparsers.add_parser(
        "finalize",
        help="Given a batch ID, ensure it is complete and sync results to Pinecone.",
    )
    finalize.add_argument("batch_id", help="OpenAI batch ID to finalize.")
    finalize.add_argument("--pdf", help="Override PDF path if it moved.")
    finalize.add_argument("--max-tokens", type=int, default=1024, help="Max tokens per chunk.")
    finalize.add_argument(
        "--batch-size",
        type=int,
        default=10,
        help="Vectors per Pinecone upsert request (lower avoids payload limits).",
    )
    finalize.add_argument(
        "--namespace",
        type=str,
        default="default",
        help="Pinecone namespace for upserts.",
    )
    finalize.add_argument(
        "--poll",
        action="store_true",
        help="Poll until the batch completes before syncing.",
    )
    finalize.add_argument(
        "--interval",
        type=int,
        default=60,
        help="Polling interval in seconds when --poll is used.",
    )
    finalize.add_argument(
        "--force",
        action="store_true",
        help="Re-parse embeddings even if cached.",
    )

    return parser


if __name__ == "__main__":
    parser = build_parser()
    parsed_args = parser.parse_args()

    if parsed_args.command == "submit":
        asyncio.run(handle_submit(parsed_args))
    elif parsed_args.command == "finalize":
        asyncio.run(handle_finalize(parsed_args))
