import json
from pathlib import Path

from conftest import FakeAz

SHA = "c" * 40
REGISTRY = "acrchatbotfredheda.azurecr.io"


def _command(fake_az: FakeAz, prefix: str) -> str:
    (call,) = [c for c in fake_az.calls if c.startswith(prefix)]
    return call


def test_build_identity_never_gets_container_apps_contributor(fake_az: FakeAz) -> None:
    result = fake_az.run("scripts/setup-github-deploy.sh")
    assert result.returncode == 0, result.stderr
    roles = [c for c in fake_az.calls if c.startswith("role assignment create")]
    build = [c for c in roles if "principal-id-podcasts-gh-build" in c]
    deploy = [c for c in roles if "principal-id-podcasts-gh-deploy" in c]
    assert {r for c in build for r in ("AcrPush", "Tasks Contributor") if r in c} == {
        "AcrPush",
        "Tasks Contributor",
    }
    assert len(build) == 2  # the two registry roles and nothing else
    assert not any("Container Apps Contributor" in c for c in build)
    assert sum("Container Apps Contributor" in c for c in deploy) == 2  # one per app


def test_both_federated_credentials_trust_only_the_production_environment(
    fake_az: FakeAz,
) -> None:
    result = fake_az.run("scripts/setup-github-deploy.sh")
    assert result.returncode == 0, result.stderr
    creds = [
        c for c in fake_az.calls if c.startswith("identity federated-credential create")
    ]
    assert len(creds) == 2
    for call in creds:
        assert "--subject repo:Fredheda/paper-podcasts:environment:production" in call
        assert "refs/heads" not in call


def test_only_main_deploys_and_only_with_the_owners_approval(fake_az: FakeAz) -> None:
    result = fake_az.run("scripts/setup-github-deploy.sh")
    assert result.returncode == 0, result.stderr
    # The JSON the script sends to `PUT .../environments/production`.
    body = json.loads(Path(f"{fake_az.log}.gh-body").read_text())
    assert body["deployment_branch_policy"] == {
        "protected_branches": False,
        "custom_branch_policies": True,
    }
    assert any("-X POST" in c and "name=main" in c for c in fake_az.gh_calls)
    assert body["reviewers"] == [{"type": "User", "id": 77542239}]
    assert body["can_admins_bypass"] is False


def test_purge_locks_running_tags_before_the_task_exists(fake_az: FakeAz) -> None:
    result = fake_az.run(
        "scripts/setup-acr-purge.sh",
        "--create",
        env={
            "FAKE_IMAGE_CA_PODCASTS_AGENT": f"{REGISTRY}/podcasts-agent:{SHA}",
            "FAKE_IMAGE_CA_PODCASTS_WEB": f"{REGISTRY}/podcasts-web:latest",
        },
    )
    assert result.returncode == 0, result.stderr
    locks = [c for c in fake_az.calls if c.startswith("acr repository update")]
    assert len(locks) == 1  # the app on :latest is not locked
    assert f"podcasts-agent:{SHA}" in locks[0] and "--delete-enabled false" in locks[0]
    lock_at = fake_az.calls.index(locks[0])
    assert lock_at < fake_az.calls.index(_command(fake_az, "acr task create"))


def test_purge_deletes_only_unlocked_sha_tags_of_this_project(fake_az: FakeAz) -> None:
    result = fake_az.run("scripts/setup-acr-purge.sh", "--create")
    assert result.returncode == 0, result.stderr
    purge = _command(fake_az, "acr task create")
    assert purge.count("--filter") == 2
    for repo in ("podcasts-agent", "podcasts-web"):
        assert f"--filter '{repo}:^[0-9a-f]{{40}}$'" in purge
    assert "--include-locked" not in purge
