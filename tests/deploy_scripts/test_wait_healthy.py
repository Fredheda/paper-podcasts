from conftest import FakeAz


def test_times_out_when_a_revision_never_provisions(fake_az: FakeAz) -> None:
    result = fake_az.run("scripts/wait-healthy.sh", "1", "1")
    assert result.returncode == 1
    assert "timed out" in result.stderr
