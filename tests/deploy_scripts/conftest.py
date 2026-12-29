"""Fake `az` and `gh` on PATH for the deploy-script tests.

The fake `az` records every call (one line of arguments) and answers from
environment variables, so the tests can check what a script would do to Azure
without touching it:

- FAKE_MISSING: comma list of `repo:tag`; `az acr repository show` exits 1 for them.
- FAKE_IMAGE_<APP>: image printed for `containerapp show ... image` (app name
  upper-cased, `-` replaced by `_`).
"""

import os
import subprocess
from dataclasses import dataclass
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]

FAKE_AZ = r"""#!/usr/bin/env bash
echo "$*" >> "$FAKE_LOG"
case "$*" in
  "acr build"*)
    # Record where the build ran from and what the context holds.
    { echo "PWD=$PWD"; ls -A "${@: -1}"; } >> "$FAKE_LOG.ctx"
    # A successful build makes the image exist from now on.
    echo "$*" | grep -oE -- '--image [^ ]+' | cut -d' ' -f2 >> "$FAKE_LOG.built"
    exit 0 ;;
  "acr repository show"*)
    image=$(echo "$*" | sed -E 's/.*--image ([^ ]+).*/\1/')
    grep -qxF "$image" "$FAKE_LOG.built" 2>/dev/null && exit 0
    case ",${FAKE_MISSING:-}," in *",$image,"*) exit 1 ;; esac
    exit 0 ;;
  "containerapp show"*latestRevisionName*)
    app=$(echo "$*" | sed -E 's/.*-n ([^ ]+).*/\1/')
    echo "$app--rev1"; exit 0 ;;
  "containerapp show"*ingress.fqdn*)
    echo "web.example.test"; exit 0 ;;
  "containerapp show"*image*)
    app=$(echo "$*" | sed -E 's/.*-n ([^ ]+).*/\1/')
    var="FAKE_IMAGE_$(echo "$app" | tr 'a-z-' 'A-Z_')"
    echo "${!var:-}"; exit 0 ;;
  "identity federated-credential show"*)
    exit 1 ;;
  "identity show"*principalId*)
    echo "principal-$(echo "$*" | sed -E 's/.*-n ([^ ]+).*/\1/')"; exit 0 ;;
  "identity show"*clientId*)
    echo "client-$(echo "$*" | sed -E 's/.*-n ([^ ]+).*/\1/')"; exit 0 ;;
  "containerapp revision show"*)
    echo "Provisioning"; exit 0 ;;
esac
exit 0
"""

# Stands in for the GitHub CLI. A user lookup prints the id 77542239. A request
# body given on stdin (`--input -`) is kept in `$FAKE_LOG.gh-body`.
FAKE_GH = r"""#!/usr/bin/env bash
echo "$*" >> "$FAKE_LOG.gh"
case "$*" in
  *" users/"*) echo 77542239; exit 0 ;;
  *"--input -"*) cat >> "$FAKE_LOG.gh-body"; exit 0 ;;
esac
exit 0
"""


@dataclass
class FakeAz:
    log: Path
    bin_dir: Path

    def run(
        self,
        script: str,
        *args: str,
        env: dict[str, str] | None = None,
        cwd: Path = REPO_ROOT,
    ) -> subprocess.CompletedProcess[str]:
        full_env = {
            **os.environ,
            "PATH": f"{self.bin_dir}{os.pathsep}{os.environ['PATH']}",
            "FAKE_LOG": str(self.log),
            **(env or {}),
        }
        return subprocess.run(
            ["bash", script, *args],
            cwd=cwd,
            env=full_env,
            capture_output=True,
            text=True,
            timeout=60,
        )

    def _read(self, suffix: str) -> list[str]:
        path = Path(f"{self.log}{suffix}")
        return path.read_text().splitlines() if path.exists() else []

    @property
    def calls(self) -> list[str]:
        return self._read("")

    @property
    def gh_calls(self) -> list[str]:
        return self._read(".gh")

    @property
    def build_contexts(self) -> list[str]:
        return self._read(".ctx")


@pytest.fixture
def fake_az(tmp_path: Path) -> FakeAz:
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    for name, body in (("az", FAKE_AZ), ("gh", FAKE_GH)):
        tool = bin_dir / name
        tool.write_text(body)
        tool.chmod(0o755)
    return FakeAz(log=tmp_path / "az.log", bin_dir=bin_dir)
