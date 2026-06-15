"""
Async R2 (S3-compatible) storage service using aioboto3
"""

from loguru import logger
import os
import uuid
from datetime import datetime, timezone
from contextlib import asynccontextmanager

import aioboto3
from botocore.exceptions import ClientError
from fastapi import HTTPException

from schemas.cv import FileUploadInfo



class R2Service:
    """Async R2 storage service"""

    def __init__(self):
        raw_endpoint_url = os.getenv("R2_ENDPOINT_URL")
        self.bucket_name = os.getenv("R2_BUCKET_NAME", "thorneai")
        self.endpoint_url = self._normalize_endpoint_url(raw_endpoint_url)

        self.access_key = os.getenv("R2_ACCESS_KEY_ID")
        self.secret_key = os.getenv("R2_SECRET_ACCESS_KEY")

        if not all([self.endpoint_url, self.access_key, self.secret_key]):
            raise ValueError(
                "Missing R2 configuration. Check R2_ENDPOINT_URL, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY"
            )

        if raw_endpoint_url and raw_endpoint_url != self.endpoint_url:
            logger.debug(
                "Normalized R2 endpoint URL",
                original=raw_endpoint_url,
                normalized=self.endpoint_url,
            )

    def _normalize_endpoint_url(self, endpoint_url: str | None) -> str | None:
        """
        Ensure endpoint URLs never include the bucket suffix.
        R2 expects the bucket name to be sent separately, so passing an endpoint
        like https://.../bucket leads to requests that contain the bucket twice.
        """
        if not endpoint_url:
            return None

        sanitized = endpoint_url.strip().rstrip("/")
        if not sanitized:
            return None

        bucket_suffix = f"/{self.bucket_name}".lower()
        if sanitized.lower().endswith(bucket_suffix):
            sanitized = sanitized[: -len(bucket_suffix)].rstrip("/")

        return sanitized or None

    @asynccontextmanager
    async def get_client(self):
        """Get async R2 client context manager"""
        session = aioboto3.Session()
        async with session.client(
            "s3",
            endpoint_url=self.endpoint_url,
            aws_access_key_id=self.access_key,
            aws_secret_access_key=self.secret_key,
            region_name="auto",
        ) as client:
            yield client

    async def upload_file(
        self,
        file_content: bytes,
        file_name: str,
        content_type: str,
        folder: str = "cv-uploads",
    ) -> FileUploadInfo:
        """
        Upload file to R2 bucket

        Args:
            file_content: File content as bytes
            file_name: Original file name
            content_type: MIME content type
            folder: Storage folder prefix

        Returns:
            FileUploadInfo with upload details

        Raises:
            HTTPException: If upload fails
        """
        try:
            # Generate unique file key
            file_extension = os.path.splitext(file_name)[1]
            unique_key = f"{folder}/{uuid.uuid4()}{file_extension}"

            # Upload to R2
            async with self.get_client() as client:
                await client.put_object(
                    Bucket=self.bucket_name,
                    Key=unique_key,
                    Body=file_content,
                    ContentType=content_type,
                    Metadata={
                        "original-filename": file_name,
                        "uploaded-at": datetime.now(timezone.utc).isoformat(),
                        "file-size": str(len(file_content)),
                    },
                )

            return FileUploadInfo(
                file_key=unique_key,
                file_name=file_name,
                file_size=len(file_content),
                content_type=content_type,
                uploaded_at=datetime.now(timezone.utc),
            )

        except ClientError as e:
            error_code = e.response["Error"]["Code"]
            error_message = e.response["Error"]["Message"]
            raise HTTPException(
                status_code=500,
                detail=f"R2 upload failed [{error_code}]: {error_message}",
            )
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"File upload failed: {str(e)}")

    async def download_file(self, file_key: str) -> bytes:
        """
        Download file from R2 bucket

        Args:
            file_key: File key in R2

        Returns:
            File content as bytes

        Raises:
            HTTPException: If download fails
        """
        try:
            async with self.get_client() as client:
                response = await client.get_object(
                    Bucket=self.bucket_name, Key=file_key
                )

                # Read the streaming body
                content = await response["Body"].read()
                return content

        except ClientError as e:
            if e.response["Error"]["Code"] == "NoSuchKey":
                raise HTTPException(status_code=404, detail="File not found in storage")
            else:
                error_code = e.response["Error"]["Code"]
                error_message = e.response["Error"]["Message"]
                raise HTTPException(
                    status_code=500,
                    detail=f"R2 download failed [{error_code}]: {error_message}",
                )
        except Exception as e:
            raise HTTPException(
                status_code=500, detail=f"File download failed: {str(e)}"
            )

    async def delete_file(self, file_key: str) -> bool:
        """
        Delete file from R2 bucket

        Args:
            file_key: File key in R2

        Returns:
            True if successful

        Raises:
            HTTPException: If deletion fails
        """
        try:
            async with self.get_client() as client:
                await client.delete_object(Bucket=self.bucket_name, Key=file_key)
            return True

        except ClientError as e:
            error_code = e.response["Error"]["Code"]
            error_message = e.response["Error"]["Message"]
            raise HTTPException(
                status_code=500,
                detail=f"R2 deletion failed [{error_code}]: {error_message}",
            )
        except Exception as e:
            raise HTTPException(
                status_code=500, detail=f"File deletion failed: {str(e)}"
            )

    async def file_exists(self, file_key: str) -> bool:
        """
        Check if file exists in R2 bucket

        Args:
            file_key: File key to check

        Returns:
            True if file exists
        """
        try:
            async with self.get_client() as client:
                await client.head_object(Bucket=self.bucket_name, Key=file_key)
            return True

        except ClientError as e:
            if e.response["Error"]["Code"] == "NoSuchKey":
                return False
            else:
                # Re-raise other errors
                raise

    async def get_file_metadata(self, file_key: str) -> dict:
        """
        Get file metadata from R2

        Args:
            file_key: File key in R2

        Returns:
            File metadata dictionary

        Raises:
            HTTPException: If file not found or error occurs
        """
        try:
            async with self.get_client() as client:
                response = await client.head_object(
                    Bucket=self.bucket_name, Key=file_key
                )

                return {
                    "file_key": file_key,
                    "content_type": response.get("ContentType"),
                    "content_length": response.get("ContentLength"),
                    "last_modified": response.get("LastModified"),
                    "metadata": response.get("Metadata", {}),
                }

        except ClientError as e:
            if e.response["Error"]["Code"] == "NoSuchKey":
                raise HTTPException(status_code=404, detail="File not found in storage")
            else:
                error_code = e.response["Error"]["Code"]
                error_message = e.response["Error"]["Message"]
                raise HTTPException(
                    status_code=500,
                    detail=f"Failed to get file metadata [{error_code}]: {error_message}",
                )


# Global service instance
r2_service = R2Service()
