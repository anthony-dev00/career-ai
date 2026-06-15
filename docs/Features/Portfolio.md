# Portfolio

Students can curate portfolio-ready artifacts from curriculum work and AI tool sessions. The portfolio API stores a point-in-time JSON snapshot of each selected artifact so later edits to the original source do not silently change the showcased version.

---

## Current Scope

The current implementation is API-first groundwork for the portfolio builder UI. It supports:

- Listing the current student's portfolio items
- Creating items from lesson workspace artifacts and tool sessions
- Updating portfolio titles, descriptions, and featured state
- Deleting portfolio items
- Suggesting strong candidate items based on curriculum activity

---

## API Surface

| Route | Purpose |
|-------|---------|
| `/api/portfolio` `GET` | List the current student's portfolio items, ordered by featured items first and then newest first |
| `/api/portfolio` `POST` | Create a portfolio item from curriculum work or tool output and persist a content snapshot |
| `/api/portfolio/[id]` `PUT` | Update a portfolio item's title, description, or featured state |
| `/api/portfolio/[id]` `DELETE` | Remove a portfolio item owned by the current student |
| `/api/portfolio/suggestions` `GET` | Suggest strong portfolio candidates from scored tool sessions, journals, and completed plans |

All successful responses use the standard `{ data: ... }` envelope. Error responses use `{ error: ... }`.

---

## Source Types

Portfolio items can currently be created from these source categories:

- Lesson workspace journal entries
- Lesson workspace goal plans
- Lesson workspace self-assessments
- CV analysis sessions
- Speech coaching sessions
- AI interview sessions
- Work simulation sessions
- Custom content

Each item stores:

- The current student owner
- A source reference back to the originating lesson or tool session
- A JSON snapshot representing the source at add time
- A featured flag used for display ordering

---

## Suggestion Logic

`GET /api/portfolio/suggestions` currently prioritizes:

1. Completed lesson tool sessions with the highest recorded scores
2. Lesson journals with the largest text footprint
3. Goal plans whose milestones are fully completed

Suggestions are filtered against the current student's existing portfolio items so the same source is not suggested twice for the same portfolio item type.
