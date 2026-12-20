"""Tests for the error redaction used by the chat route's log line."""

from backend.app.safe_errors import describe, redact


def test_redact_removes_keys_tokens_and_urls():
    text = redact(
        "key sk-proj-PLANTEDKEY1234 x-functions-key: PLANTEDFUNCKEY "
        "Authorization: Bearer PLANTEDTOKEN at https://planted.invalid/?code=PLANTED"
    )
    assert "PLANTED" not in text
    assert "planted.invalid" not in text


def test_describe_flattens_exception_groups():
    group = ExceptionGroup(
        "transport", [RuntimeError("at https://planted.invalid/x"), ValueError("x")]
    )
    text = redact(describe(group))
    assert text.startswith("ExceptionGroup(2): RuntimeError: ")
    assert "[redacted-url]" in text
    assert "ValueError: x" in text
    assert "planted.invalid" not in text
