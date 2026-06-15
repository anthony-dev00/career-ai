from typing import Optional, Tuple, Dict, Any
import os
import hashlib
import subprocess
import tempfile
import re


try:
    import soundfile as sf

    _SOUNDFILE_AVAILABLE = True
except Exception:
    sf = None  # type: ignore
    _SOUNDFILE_AVAILABLE = False

try:
    import librosa

    _LIBROSA_AVAILABLE = True
except Exception:
    librosa = None  # type: ignore
    _LIBROSA_AVAILABLE = False

try:
    import imageio_ffmpeg

    _IMAGEIO_FFMPEG_AVAILABLE = True
except Exception:
    imageio_ffmpeg = None  # type: ignore
    _IMAGEIO_FFMPEG_AVAILABLE = False


FFMPEG_BIN = os.getenv("FFMPEG_BIN", "ffmpeg")


def compute_audio_sha256(audio_bytes: bytes) -> str:
    """Compute a SHA-256 hex digest of the given audio bytes."""
    sha = hashlib.sha256()
    sha.update(audio_bytes)
    return sha.hexdigest()


def _get_ffmpeg_path() -> str:
    """Return a path to an ffmpeg binary. Prefer imageio-ffmpeg if available."""
    if _IMAGEIO_FFMPEG_AVAILABLE:
        try:
            return imageio_ffmpeg.get_ffmpeg_exe()  # type: ignore
        except Exception:
            pass
    return FFMPEG_BIN


def _ffmpeg_exists() -> bool:
    try:
        subprocess.run(
            [_get_ffmpeg_path(), "-version"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
        )
        return True
    except Exception:
        return False


def normalize_to_wav16k_mono(audio_bytes: bytes, loudness_target: int = -16) -> bytes:
    """
    Normalize audio using ffmpeg and convert to 16 kHz mono WAV (PCM 16-bit).

    - loudness_target: target integrated LUFS for loudnorm (e.g., -16 for spoken content)
    Returns normalized WAV bytes. If ffmpeg is not available, returns the original bytes.
    """
    if not _ffmpeg_exists():
        return audio_bytes

    # Write input to a temporary file for maximal format compatibility
    with tempfile.NamedTemporaryFile(suffix=".in", delete=True) as infile:
        infile.write(audio_bytes)
        infile.flush()

        # Output to stdout (pipe:1) to avoid filesystem writes
        # Use loudnorm single-pass; good enough for coaching use-cases
        # -af loudnorm parameters: I (integrated), TP (true peak), LRA (range)
        cmd = [
            _get_ffmpeg_path(),
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            infile.name,
            "-vn",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-af",
            f"loudnorm=I={loudness_target}:TP=-1.5:LRA=11",
            "-acodec",
            "pcm_s16le",
            "-f",
            "wav",
            "pipe:1",
        ]

        proc = subprocess.run(
            cmd, input=None, stdout=subprocess.PIPE, stderr=subprocess.PIPE
        )
        if proc.returncode != 0 or not proc.stdout:
            # Fallback: simple conversion without loudnorm
            cmd_fallback = [
                _get_ffmpeg_path(),
                "-hide_banner",
                "-loglevel",
                "error",
                "-i",
                infile.name,
                "-vn",
                "-ac",
                "1",
                "-ar",
                "16000",
                "-acodec",
                "pcm_s16le",
                "-f",
                "wav",
                "pipe:1",
            ]
            proc2 = subprocess.run(
                cmd_fallback, input=None, stdout=subprocess.PIPE, stderr=subprocess.PIPE
            )
            if proc2.returncode != 0 or not proc2.stdout:
                # Give up and return original bytes
                return audio_bytes
            return proc2.stdout

        return proc.stdout


def get_audio_duration_seconds(audio_bytes: bytes) -> Optional[float]:
    """Return duration in seconds.

    Preference:
    1) soundfile
    2) librosa
    3) ffmpeg stderr parsing (Duration: hh:mm:ss.xx)
    """
    # soundfile
    if _SOUNDFILE_AVAILABLE:
        try:
            with tempfile.NamedTemporaryFile(suffix=".in", delete=True) as infile:
                infile.write(audio_bytes)
                infile.flush()
                data, sr = sf.read(infile.name, dtype="float32", always_2d=False)
                if data is not None and sr:
                    frames = (
                        len(data) if getattr(data, "ndim", 1) == 1 else data.shape[0]
                    )
                    return float(frames) / float(sr)
        except Exception:
            pass

    # librosa
    if _LIBROSA_AVAILABLE:
        try:
            with tempfile.NamedTemporaryFile(suffix=".in", delete=True) as infile:
                infile.write(audio_bytes)
                infile.flush()
                y, sr = librosa.load(infile.name, sr=None, mono=False)
                if y is not None and sr:
                    frames = y.shape[-1] if hasattr(y, "shape") else len(y)
                    return float(frames) / float(sr)
        except Exception:
            pass

    # ffmpeg stderr parse
    if _ffmpeg_exists():
        with tempfile.NamedTemporaryFile(suffix=".in", delete=True) as infile:
            infile.write(audio_bytes)
            infile.flush()
            cmd = [_get_ffmpeg_path(), "-hide_banner", "-i", infile.name]
            proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            stderr = proc.stderr.decode(errors="ignore") if proc.stderr else ""
            m = re.search(r"Duration:\s*(\d+):(\d+):(\d+\.\d+)", stderr)
            if m:
                h, mnt, sec = int(m.group(1)), int(m.group(2)), float(m.group(3))
                return float(h * 3600 + mnt * 60 + sec)

    return None


def convert_to_wav16k_mono(audio_bytes: bytes) -> bytes:
    """Convert audio to 16 kHz mono WAV using ffmpeg; fallback to original bytes if not available."""
    if not _ffmpeg_exists():
        return audio_bytes

    with tempfile.NamedTemporaryFile(suffix=".in", delete=True) as infile:
        infile.write(audio_bytes)
        infile.flush()
        cmd = [
            _get_ffmpeg_path(),
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            infile.name,
            "-vn",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-acodec",
            "pcm_s16le",
            "-f",
            "wav",
            "pipe:1",
        ]
        proc = subprocess.run(
            cmd, input=None, stdout=subprocess.PIPE, stderr=subprocess.PIPE
        )
        if proc.returncode != 0 or not proc.stdout:
            return audio_bytes
        return proc.stdout


def extract_audio_properties(audio_bytes: bytes) -> Dict[str, Any]:
    """Get basic audio properties: duration, sample_rate, channels (best-effort)."""
    props: Dict[str, Any] = {
        "duration_s": None,
        "sample_rate": None,
        "channels": None,
    }

    # Try ffmpeg stderr parsing for samplerate/channels if available
    if _ffmpeg_exists():
        with tempfile.NamedTemporaryFile(suffix=".in", delete=True) as infile:
            infile.write(audio_bytes)
            infile.flush()
            cmd = [_get_ffmpeg_path(), "-hide_banner", "-i", infile.name]
            proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            stderr = proc.stderr.decode(errors="ignore") if proc.stderr else ""
            # Example: Stream #0:0: Audio: pcm_s16le, 44100 Hz, stereo, s16, 1411 kb/s
            m_sr = re.search(r",\s*(\d{3,6})\s*Hz", stderr)
            m_ch = re.search(
                r",\s*(mono|stereo|\d+\.\d+\s*channels|\d+\s*channels)\b", stderr
            )
            if m_sr:
                try:
                    props["sample_rate"] = int(m_sr.group(1))
                except Exception:
                    pass
            if m_ch:
                ch_txt = m_ch.group(1)
                if ch_txt == "mono":
                    props["channels"] = 1
                elif ch_txt == "stereo":
                    props["channels"] = 2
                else:
                    try:
                        num = re.search(r"(\d+)", ch_txt)
                        if num:
                            props["channels"] = int(num.group(1))
                    except Exception:
                        pass
            # Duration, if present
            m_dur = re.search(r"Duration:\s*(\d+):(\d+):(\d+\.\d+)", stderr)
            if m_dur and props.get("duration_s") is None:
                try:
                    h, mnt, sec = (
                        int(m_dur.group(1)),
                        int(m_dur.group(2)),
                        float(m_dur.group(3)),
                    )
                    props["duration_s"] = float(h * 3600 + mnt * 60 + sec)
                except Exception:
                    pass
            # If we got anything useful, return
            if (
                props.get("sample_rate")
                or props.get("channels")
                or props.get("duration_s")
            ):
                return props

    # Fallback to soundfile
    if _SOUNDFILE_AVAILABLE:
        try:
            with tempfile.NamedTemporaryFile(suffix=".in", delete=True) as infile:
                infile.write(audio_bytes)
                infile.flush()
                data, sr = sf.read(infile.name, dtype="float32", always_2d=True)
                if data is not None and sr:
                    props["duration_s"] = float(data.shape[0]) / float(sr)
                    props["sample_rate"] = int(sr)
                    props["channels"] = int(data.shape[1])
                    return props
        except Exception:
            pass

    return props
