#!/usr/bin/env python3
"""Create labels, milestones and one issue per user story with the GitHub CLI.

Reads docs/requirements/user-stories.md and creates:
  - labels (type:*, block:*)
  - milestones (one per stage)
  - one issue per story, with its acceptance criteria

Usage (run from the repository root, after `gh auth login`):
  python3 scripts/github/setup_github.py            # dry run: prints what it would do
  python3 scripts/github/setup_github.py --apply    # actually creates everything
  python3 scripts/github/setup_github.py --apply --project "ITSM Hub"

To add issues to a GitHub Project, refresh the CLI scope first:
  gh auth refresh -s project

The script is idempotent: labels are updated, and milestones and issues that
already exist (matched by title) are skipped.
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

STORIES_FILE = Path(__file__).resolve().parents[2] / "docs/requirements/user-stories.md"

LABELS = [
    ("type:story", "0E8A16", "User story"),
    ("type:bug", "D73A4A", "Something does not behave as specified"),
    ("type:chore", "C5DEF5", "Tooling, configuration or maintenance"),
    ("type:docs", "0075CA", "Documentation"),
    ("block:auth", "5319E7", "Authentication and sessions"),
    ("block:users", "5319E7", "User administration"),
    ("block:teams", "5319E7", "Teams"),
    ("block:categories", "5319E7", "Categories"),
    ("block:tickets", "FBCA04", "Ticket creation and queries"),
    ("block:workflow", "FBCA04", "Ticket workflow and transitions"),
    ("block:comments-history", "FBCA04", "Comments and history"),
    ("block:sla", "B60205", "SLA"),
    ("block:dashboard", "B60205", "Dashboards and reports"),
]

PREFIX_LABEL = {
    "AUTH": "block:auth",
    "USR": "block:users",
    "TEAM": "block:teams",
    "CAT": "block:categories",
    "TKT": "block:tickets",
    "WF": "block:workflow",
    "COM": "block:comments-history",
    "HIS": "block:comments-history",
    "SLA": "block:sla",
    "DASH": "block:dashboard",
}

# Provisional mapping: refine it when planning each stage.
# SLA-1 and SLA-2 belong to Stage 2 because creating a ticket (TKT-1) needs
# the SLA policies and the due date calculation.
STAGE_1 = "Stage 1 - Foundations and auth"
STAGE_2 = "Stage 2 - Ticket workflow"
STAGE_3 = "Stage 3 - Quality and automation"
STAGE_4 = "Stage 4 - Operations and analytics"

MILESTONES = {
    STAGE_1: "Repository tooling, configuration, database, authentication and administration.",
    STAGE_2: "Tickets, workflow, comments, history and SLA policies.",
    STAGE_3: "Tests, Docker, CI/CD and OpenAPI documentation.",
    STAGE_4: "SLA monitoring, dashboards and public deployment.",
}

STAGE_BY_PREFIX = {
    "AUTH": STAGE_1, "USR": STAGE_1, "TEAM": STAGE_1, "CAT": STAGE_1,
    "TKT": STAGE_2, "WF": STAGE_2, "COM": STAGE_2, "HIS": STAGE_2,
    "SLA": STAGE_4, "DASH": STAGE_4,
}
STAGE_OVERRIDES = {"SLA-1": STAGE_2, "SLA-2": STAGE_2}

HEADER_RE = re.compile(
    r"^\*\*((?:AUTH|USR|TEAM|CAT|TKT|COM|HIS|SLA|DASH)-\d+) · (.+?)\.?\*\*\s*(.*)$"
)
TABLE_RE = re.compile(r"^\| \*\*((?:WF)-\d+) · (.+?)\*\* \| (.+?) \| (.+) \|$")


def parse_stories(path):
    stories = []
    current = None
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.rstrip()
        table = TABLE_RE.match(line)
        header = HEADER_RE.match(line)
        if table:
            if current:
                stories.append(current)
            current = None
            sid, title, who, result = table.groups()
            stories.append({
                "id": sid,
                "title": title,
                "body": f"**Who:** {who}\n\n**Result and criteria:** {result}",
            })
            continue
        if header:
            if current:
                stories.append(current)
            sid, title, rest = header.groups()
            current = {"id": sid, "title": title, "body": rest.strip()}
            continue
        if current is not None:
            if line.startswith("#") or line.startswith("---"):
                stories.append(current)
                current = None
            else:
                current["body"] += "\n" + line
    if current:
        stories.append(current)
    for s in stories:
        s["body"] = s["body"].strip()
    return stories


def run(cmd, apply, capture=False):
    if not apply and not capture:
        print("DRY RUN:", " ".join(shell_quote(c) for c in cmd))
        return ""
    result = subprocess.run(cmd, check=True, text=True, capture_output=capture)
    return result.stdout if capture else ""


def shell_quote(text):
    return text if re.fullmatch(r"[\w:./@=-]+", text) else json.dumps(text, ensure_ascii=False)


def existing_titles(cmd, apply):
    if not apply:
        return set()
    return {line.strip() for line in run(cmd, True, capture=True).splitlines() if line.strip()}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--apply", action="store_true", help="create everything (default is a dry run)")
    parser.add_argument("--project", help="title of a GitHub Project to add the issues to")
    args = parser.parse_args()

    stories = parse_stories(STORIES_FILE)
    if not stories:
        sys.exit("No stories found in " + str(STORIES_FILE))
    print(f"{len(stories)} stories found.\n")

    print("== Labels ==")
    for name, color, description in LABELS:
        run(["gh", "label", "create", name, "--color", color,
             "--description", description, "--force"], args.apply)

    print("\n== Milestones ==")
    have = existing_titles(
        ["gh", "api", "repos/{owner}/{repo}/milestones?state=all&per_page=100",
         "--jq", ".[].title"], args.apply)
    for title, description in MILESTONES.items():
        if title in have:
            print("SKIP (exists):", title)
            continue
        run(["gh", "api", "repos/{owner}/{repo}/milestones", "--method", "POST",
             "-f", f"title={title}", "-f", f"description={description}"], args.apply)

    print("\n== Issues ==")
    have = existing_titles(
        ["gh", "issue", "list", "--state", "all", "--limit", "1000",
         "--json", "title", "--jq", ".[].title"], args.apply)
    for story in stories:
        prefix = story["id"].split("-")[0]
        title = f"{story['id']} · {story['title']}"
        if title in have:
            print("SKIP (exists):", title)
            continue
        body = (
            f"{story['body']}\n\n---\n"
            f"Source: `docs/requirements/user-stories.md` ({story['id']}). "
            "Related decisions are in `docs/decisions/`."
        )
        cmd = ["gh", "issue", "create", "--title", title, "--body", body,
               "--label", "type:story", "--label", PREFIX_LABEL[prefix],
               "--milestone", STAGE_OVERRIDES.get(story["id"], STAGE_BY_PREFIX[prefix])]
        if args.project:
            cmd += ["--project", args.project]
        run(cmd, args.apply)

    if not args.apply:
        print("\nDry run only. Re-run with --apply to create everything.")


if __name__ == "__main__":
    main()
