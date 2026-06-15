from typing import Optional, Tuple
from loguru import logger

import fitz  # PyMuPDF
from langchain_core.callbacks import (
    CallbackManagerForToolRun,
    AsyncCallbackManagerForToolRun,
)
from langchain_core.tools import BaseTool, ToolException
from langchain_core.tools.base import ArgsSchema
from pydantic import BaseModel, Field


class PDFInput(BaseModel):
    file: bytes = Field(description="The PDF file to extract text from")


class PDFMetadata(BaseModel):
    title: str = Field(description="The title of the PDF file")
    author: str = Field(description="The author of the PDF file")
    subject: str = Field(description="The subject of the PDF file")
    creator: str = Field(description="The creator of the PDF file")
    producer: str = Field(description="The producer of the PDF file")
    creation_date: str = Field(description="The creation date of the PDF file")
    modification_date: str = Field(description="The modification date of the PDF file")
    page_count: int = Field(description="The number of pages in the PDF file")
    file_size: int = Field(description="The size of the PDF file")


class PDFOutput(BaseModel):
    text: str = Field(
        description="The extracted text from the PDF file (links preserved as inline markdown)"
    )
    metadata: PDFMetadata = Field(description="The metadata of the PDF file")


def _rect_area(rect: fitz.Rect) -> float:
    return max(0.0, rect.x1 - rect.x0) * max(0.0, rect.y1 - rect.y0)


def _collect_page_links(page: fitz.Page) -> list[tuple[fitz.Rect, str]]:
    links: list[tuple[fitz.Rect, str]] = []
    for link in page.get_links():
        uri = link.get("uri") or link.get("file")
        rect = link.get("from")
        if not uri or rect is None:
            continue
        links.append((fitz.Rect(rect), uri))
    return links


def _find_span_link(span_bbox: tuple[float, float, float, float],
                    link_rects: list[tuple[fitz.Rect, str]]) -> Optional[str]:
    if not link_rects:
        return None
    span_rect = fitz.Rect(span_bbox)
    best_uri: Optional[str] = None
    best_area = 0.0
    for link_rect, uri in link_rects:
        intersection = span_rect & link_rect
        area = _rect_area(intersection)
        if area > best_area:
            best_area = area
            best_uri = uri
    return best_uri


def _escape_markdown_link_text(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace("[", "\\[")
        .replace("]", "\\]")
    )


def _format_run(text: str, uri: Optional[str]) -> str:
    if not uri:
        return text
    if text.strip() == "":
        return text
    safe_text = _escape_markdown_link_text(text)
    return f"[{safe_text}]({uri})"


def _extract_page_text_with_links(page: fitz.Page) -> str:
    text_dict = page.get_text("dict")
    link_rects = _collect_page_links(page)
    blocks_out: list[str] = []

    for block in text_dict.get("blocks", []):
        if block.get("type") != 0:
            continue
        lines_out: list[str] = []
        for line in block.get("lines", []):
            runs: list[tuple[Optional[str], str]] = []
            current_uri: Optional[str] = None
            current_text: list[str] = []
            for span in line.get("spans", []):
                span_text = span.get("text", "")
                if span_text == "":
                    continue
                span_uri = _find_span_link(tuple(span.get("bbox", (0, 0, 0, 0))), link_rects)
                if span_uri == current_uri:
                    current_text.append(span_text)
                else:
                    if current_text:
                        runs.append((current_uri, "".join(current_text)))
                    current_uri = span_uri
                    current_text = [span_text]
            if current_text:
                runs.append((current_uri, "".join(current_text)))
            line_text = "".join(_format_run(text, uri) for uri, text in runs)
            lines_out.append(line_text)
        if lines_out:
            blocks_out.append("\n".join(lines_out))

    return "\n\n".join(blocks_out)


class PDFExtractorTool(BaseTool):
    name: str = "PDFExtractor"
    description: str = "useful for when you need to extract text from a PDF file"
    args_schema: Optional[ArgsSchema] = PDFInput
    response_format: str = "content_and_artifact"

    def _run(
        self, file: bytes, run_manager: Optional[CallbackManagerForToolRun] = None
    ) -> Tuple[str, PDFOutput]:
        """Extract text and metadata from PDF file using PyMuPDF."""
        try:
            pdf_document = fitz.open(stream=file, filetype="pdf")

            pages_out: list[str] = []
            for page_num in range(pdf_document.page_count):
                page = pdf_document[page_num]
                page_text = _extract_page_text_with_links(page)
                pages_out.append(page_text)
            text_content = "\n\n".join(pages_out).strip()

            # Extract metadata
            data = pdf_document.metadata

            metadata = PDFMetadata(
                title=data.get("title", ""),
                author=data.get("author", ""),
                subject=data.get("subject", ""),
                creator=data.get("creator", ""),
                producer=data.get("producer", ""),
                creation_date=data.get("creationDate", ""),
                modification_date=data.get("modDate", ""),
                page_count=pdf_document.page_count,
                file_size=len(file),
            )

            # Close the document
            pdf_document.close()
            content = text_content
            artifact = PDFOutput(text=text_content, metadata=metadata)

            logger.debug(f"PDF extraction response: {artifact}")

            return content, artifact

        except Exception as e:
            raise ToolException(f"Failed to extract PDF content: {str(e)}")

    async def _arun(
        self, file: bytes, run_manager: Optional[AsyncCallbackManagerForToolRun] = None
    ) -> Tuple[str, PDFOutput]:
        """Extract text and metadata from PDF file using PyMuPDF."""
        return await super()._arun(file=file, run_manager=run_manager)
