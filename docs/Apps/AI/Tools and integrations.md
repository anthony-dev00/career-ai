# Tools and Integrations

Agent tools for runtime capabilities and external service integrations powering the AI app.

---

## Tools

Tools are functions that agents can call during generation to retrieve context, validate output, or search for assets.

| Tool | Used By | Description |
|------|---------|-------------|
| `describe_role_context` | Work simulation agents | Pinecone semantic search for role and cluster context |
| `search_scene_images` | `workSimulationDescriptionSceneAgent` | Brave Search + Unsplash image search for scene backgrounds |
| `validate_markdoc` | `workSimulationDescriptionSceneAgent` | Validates Markdoc syntax before persisting |
| `markdoc_tag_reference` | `workSimulationDescriptionSceneAgent` | Returns documentation for custom Markdoc tags (`role_snapshot`, `callout`, `day_flow`, etc.) |

### describe_role_context

Performs a semantic similarity search against the Pinecone role context index. Given a role title and optional cluster, returns relevant descriptions, responsibilities, skills, and workplace scenarios that agents use to ground their generation in realistic occupational data.

### search_scene_images

Searches Brave Search and Unsplash APIs for workplace-appropriate background images. Returns image URLs, dimensions, and attribution data. Used to visually contextualize description scenes in work simulations.

### validate_markdoc

Parses a Markdoc document string and checks for syntax errors, undefined tags, and structural issues. Returns validation results so the agent can fix errors before the document is persisted.

### markdoc_tag_reference

Returns reference documentation for ThorneAI's custom Markdoc tags. Agents call this to understand tag schemas, required attributes, and nesting rules. Custom tags include:

- `role_snapshot` -- Summary card for the job role
- `callout` -- Highlighted tip or warning box
- `day_flow` -- Timeline of a typical workday
- And additional domain-specific tags

## Integrations

### OpenAI

The primary LLM provider for all agents.

| Capability | Model | Usage |
|------------|-------|-------|
| Text generation | GPT-4o | Scene generation, module content, summaries |
| Extended thinking | o-series | Work simulation planner for complex reasoning |
| Embeddings | text-embedding-3-small | Pinecone vector indexing and search |

Configured via `@ai-sdk/openai`. Model selections can be overridden with environment variables.

---

### Pinecone

Vector database used for RAG (Retrieval-Augmented Generation) across three indices.

| Index | Content | Used By |
|-------|---------|---------|
| Role context | Occupational descriptions, skills, workplace scenarios | `describe_role_context` tool |
| Interactions | Conversation patterns and dialogue examples | Interaction scene agents |
| PDFs | Parsed document content for reference | Search and retrieval workflows |

**RAG pattern**: Query text is embedded via OpenAI, the embedding is searched against the relevant Pinecone index, and top-k results are injected into the agent's context window.

---

### ElevenLabs

Text-to-speech for voice interactions.

- **Client**: Custom `ElevenLabsSimulationClient` wrapping the ElevenLabs API
- **Model**: Configurable per-agent; defaults to the latest multilingual model
- **Usage**: Generates spoken audio for simulation interactions

---

### Resend

Transactional email delivery for workflow completion notifications.

- **Templates**: React Email components rendered server-side
- **Trigger**: Called in the `finalize` step of generation workflows
- **Content**: Simulation completion summary with links to results

---

### Brave Search + Unsplash

Image search for work simulation scene backgrounds.

- **Brave Search**: Web image search with safety filtering
- **Unsplash**: High-quality stock photos with proper attribution
- **Fallback**: Brave Search is tried first; Unsplash is the fallback
- **Used by**: `search_scene_images` tool during description scene generation

---

### Redis

Optional caching layer for expensive API calls.

| Cache Type | TTL | Description |
|------------|-----|-------------|
| Embedding responses | 24 hours | Caches OpenAI embedding results to avoid redundant API calls |
| API responses | 24 hours | Caches external API responses (Brave, Unsplash, ElevenLabs) |

Redis is optional in development. When unavailable, the app operates without caching (every request hits the upstream API).

---

## Environment Variables

Key environment variables for integrations:

| Variable | Service |
|----------|---------|
| `OPENAI_API_KEY` | OpenAI (text, embeddings, realtime) |
| `PINECONE_API_KEY` | Pinecone vector search |
| `ELEVENLABS_API_KEY` | ElevenLabs TTS |
| `RESEND_API_KEY` | Resend email |
| `BRAVE_SEARCH_API_KEY` | Brave Search |
| `UNSPLASH_ACCESS_KEY` | Unsplash images |
| `REDIS_URL` | Redis cache (optional) |
| `AI_DATABASE_URL` | Postgres for agent memory |

See the [Environment documentation](../../Environment/) for the complete variable reference.

---

## Related Documentation

- [Agents](./Agents.md) -- Which agents use which tools
- [Workflows](./Workflows.md) -- Where tools are called within pipelines
- [AI App Overview](./README.md) -- App-level architecture
