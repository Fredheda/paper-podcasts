"""Every GitHub Action is pinned by commit, with its release as a comment.

A moved tag would run attacker code next to the deploy secrets. Dependabot
updates the pin and the comment together.
"""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKFLOWS = sorted((ROOT / ".github" / "workflows").glob("*.yml"))
USES = re.compile(r"^\s*(?:-\s+)?uses:\s+(\S+)(?:\s+#\s*(\S+))?")
COMMIT_PIN = re.compile(r"[\w./-]+@[0-9a-f]{40}")
RELEASE = re.compile(r"v\d\S*")


def test_every_action_is_pinned_by_commit() -> None:
    unpinned = []
    for path in WORKFLOWS:
        for number, line in enumerate(path.read_text().splitlines(), 1):
            if line.lstrip().startswith("#"):
                continue
            match = USES.match(line.strip())
            if not match or match.group(1).startswith("./"):
                continue
            action, release = match.group(1), match.group(2) or ""
            if not COMMIT_PIN.fullmatch(action) or not RELEASE.fullmatch(release):
                unpinned.append(f"{path.name}:{number}: {line.strip()}")
    assert not unpinned, unpinned
