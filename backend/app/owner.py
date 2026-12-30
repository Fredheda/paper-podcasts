"""Whose library a request is about: the person signed in."""

from typing import Annotated

from fastapi import Depends, Header, HTTPException

from .config import IN_AZURE

# Easy Auth sets it to the person's Entra object ID, and drops one that comes
# from outside.
OWNER_HEADER = "X-MS-CLIENT-PRINCIPAL-ID"


def _owner(
    # The pattern, because the owner is also a folder name.
    user_id: Annotated[
        str | None, Header(alias=OWNER_HEADER, pattern=r"^[\w-]{1,64}$")
    ] = None,
) -> str:
    if user_id:
        return user_id
    if IN_AZURE:
        raise HTTPException(status_code=401, detail="Not signed in")
    return "local"


Owner = Annotated[str, Depends(_owner)]
