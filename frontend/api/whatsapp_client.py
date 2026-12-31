"""Delivery is disabled even when legacy provider credentials are configured."""


def send_message(to: str, body: str) -> bool:
    return False
