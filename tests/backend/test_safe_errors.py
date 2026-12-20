"""Tests for the error redaction used by the chat route's log line."""

from backend.app.safe_errors import describe, redact


def test_redact_replaces_credential_headers():
    assert (
        redact("x-functions-key: PLANTEDFUNCKEY")
        == "x-functions-key [redacted-credential]"
    )


def test_describe_flattens_exception_groups():
    group = ExceptionGroup(
        "transport", [RuntimeError("at https://planted.invalid/x"), ValueError("x")]
    )
    text = redact(describe(group))
    assert text.startswith("ExceptionGroup(2): RuntimeError: ")
    assert "[redacted-url]" in text
    assert "ValueError: x" in text
    assert "planted.invalid" not in text
