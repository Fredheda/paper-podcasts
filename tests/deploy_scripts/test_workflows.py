"""Structure check for the deploy workflow, which cannot run offline."""

from conftest import REPO_ROOT

WORKFLOWS = REPO_ROOT / ".github" / "workflows"


def test_deploy_is_main_only_in_the_production_environment() -> None:
    text = (WORKFLOWS / "deploy.yml").read_text()
    assert "if: github.ref == 'refs/heads/main'" in text
    assert "environment: production" in text
