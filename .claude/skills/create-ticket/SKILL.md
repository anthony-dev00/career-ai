---
name: create-ticket
description: Create a Linear ticket for a bug, feature, or improvement.
argument-hint: '[--title "..."] [--type bug|feature|improvement] [--status <value>] [--priority urgent|high|normal|low] [--assignee <name>] [--points 1|2|4|8|16] [--cycle <current|number>] [--labels "<l1>,<l2>"] [--project <name>]'
---

# Create Ticket

Follow the instructions in [create-ticket.md](../../../.github/prompts/create-ticket.md) to create a Linear ticket.

The user may pass arguments. `$ARGUMENTS` contains the full string. Supported: `--title "..."`, `--type bug|feature|improvement`, `--status <value>`, `--priority urgent|high|normal|low`, `--assignee <name>`, `--points 1|2|4|8|16`, `--cycle <current|number>`, `--labels "<l1>,<l2>"`, `--project <name>`, or combinations.
