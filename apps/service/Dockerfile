ARG PYTHON_VERSION=3.12.12
FROM python:${PYTHON_VERSION}-slim-bookworm

# uv: 10-100x faster than pip for resolution + installation.
COPY --from=ghcr.io/astral-sh/uv:0.11.8 /uv /usr/local/bin/uv

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
    bash coreutils pkg-config curl gnupg ca-certificates \
    gcc g++ make cmake \
    ffmpeg sox \
    libsndfile1 libsndfile1-dev \
    libfftw3-dev \
    libopenblas-dev \
    portaudio19-dev \
    praat \
    postgresql-client libpq-dev \
 && curl -1sLf 'https://artifacts-cli.infisical.com/setup.deb.sh' | bash \
 && apt-get install -y infisical \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/render/project/src

COPY .python-version ./.python-version
COPY requirements.txt ./requirements.txt

# praat-parselmouth's bundled pybind11 needs this on CMake ≥ 4.0 when
# building from source (no aarch64 wheel available on PyPI).
ENV CMAKE_POLICY_VERSION_MINIMUM=3.5

# uv cache mount: persists downloaded/compiled wheels across builds.
# Even when requirements.txt changes, cached wheels are reused — only
# new/changed packages are fetched. C++ builds (praat-parselmouth) are
# a one-time cost per version bump.
RUN --mount=type=cache,id=uv-service,target=/root/.cache/uv \
    uv pip install --system -r requirements.txt

COPY . .

RUN mkdir -p /opt/render/project/src/bins \
 && if [ -f "/opt/render/project/src/bins/opensmile-linux/SMILExtract" ]; then chmod +x /opt/render/project/src/bins/opensmile-linux/SMILExtract; fi

# Create an unprivileged runtime user. Fixed UID/GID (1001) to match the
# Node services (apps/auth, apps/web, …) so bind-mounted volumes across
# services share ownership semantics. ``--no-create-home`` + nologin shell
# because uvicorn does not need interactive login; we still chown WORKDIR
# so Python can write its __pycache__ directories at runtime.
RUN groupadd --system --gid 1001 appgroup \
 && useradd --system --uid 1001 --gid appgroup --no-create-home --shell /usr/sbin/nologin appuser \
 && chown -R appuser:appgroup /opt/render/project/src

ENV HOME=/opt/render/project/src
USER appuser

EXPOSE 8000

CMD ["sh", "-c", "\
  INFISICAL_TOKEN=$(infisical login --method=universal-auth \
    --client-id=\"$INFISICAL_CLIENT_ID\" --client-secret=\"$INFISICAL_CLIENT_SECRET\" \
    --domain=\"$INFISICAL_API_URL\" --plain --silent) \
  && export INFISICAL_TOKEN \
  && exec infisical run --token \"$INFISICAL_TOKEN\" \
    --projectId=\"$INFISICAL_PROJECT_ID\" --env=\"$INFISICAL_ENV\" \
    --path=/apps/service -- uvicorn app.main:app --host 0.0.0.0 --port 8000 --timeout-keep-alive 120"]
