"""Explicit protected controller entry. Never prints credentials or guesses a target."""

import argparse

import uvicorn

from researchdesk_ai.app import create_app
from researchdesk_ai.infrastructure.config import Settings


def read_runtime(target, mode):
    # The application receives only the selected runtime credential, never setup/other mode DSNs.
    return Settings.from_workspace(target, mode)


def main():
    parser = argparse.ArgumentParser(description="Explicit loopback AI fake service")
    parser.add_argument("--target", choices=["dev", "test"], required=True)
    parser.add_argument("--implementation", choices=["learner", "reference"], default="learner")
    parser.add_argument("--port", type=int, required=True)
    args = parser.parse_args()
    if args.port != (18001 if args.target == "dev" else 18002):
        parser.error("target and scoped loopback port mismatch")
    try:
        settings = read_runtime(args.target, args.implementation)
    except Exception:
        parser.error("project private runtime configuration unavailable or unsafe")
    uvicorn.run(
        create_app(settings),
        host="127.0.0.1",
        port=args.port,
        workers=1,
        access_log=False,
        timeout_graceful_shutdown=5,
    )


if __name__ == "__main__":
    main()
