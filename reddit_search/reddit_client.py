"""Thin Reddit API client.

By default it talks to Reddit's public ``.json`` endpoints, which require no
signup. If the ``REDDIT_CLIENT_ID`` / ``REDDIT_CLIENT_SECRET`` environment
variables are present, it upgrades to the official OAuth API (application-only
"client credentials" flow) for higher, more reliable rate limits.
"""

from __future__ import annotations

import os
import time
import logging
from typing import Any

import requests

log = logging.getLogger("reddit_search.client")

PUBLIC_BASE = "https://www.reddit.com"
OAUTH_BASE = "https://oauth.reddit.com"
TOKEN_URL = "https://www.reddit.com/api/v1/access_token"

DEFAULT_USER_AGENT = os.environ.get(
    "REDDIT_USER_AGENT",
    "reddit-opinion-search/0.1 (opinion search engine; +https://github.com/sjosh1/111)",
)


class RedditError(RuntimeError):
    """Raised when Reddit cannot be reached or returns an unrecoverable error."""


class RedditClient:
    """Minimal GET-only client with retries, backoff and optional OAuth."""

    def __init__(
        self,
        user_agent: str = DEFAULT_USER_AGENT,
        client_id: str | None = None,
        client_secret: str | None = None,
        max_retries: int = 4,
        timeout: float = 20.0,
    ) -> None:
        self.user_agent = user_agent
        self.timeout = timeout
        self.max_retries = max_retries
        self.session = requests.Session()
        self.session.headers["User-Agent"] = user_agent

        self._client_id = client_id or os.environ.get("REDDIT_CLIENT_ID")
        self._client_secret = client_secret or os.environ.get("REDDIT_CLIENT_SECRET")
        self._token: str | None = None
        self._token_expiry: float = 0.0

    # ------------------------------------------------------------------ auth
    @property
    def use_oauth(self) -> bool:
        return bool(self._client_id and self._client_secret)

    def _ensure_token(self) -> None:
        if not self.use_oauth:
            return
        if self._token and time.time() < self._token_expiry - 60:
            return
        log.debug("Requesting Reddit OAuth token (client_credentials)")
        resp = requests.post(
            TOKEN_URL,
            auth=(self._client_id, self._client_secret),
            data={"grant_type": "client_credentials"},
            headers={"User-Agent": self.user_agent},
            timeout=self.timeout,
        )
        if resp.status_code != 200:
            log.warning(
                "OAuth token request failed (%s); falling back to public API",
                resp.status_code,
            )
            # Disable OAuth for the rest of the run and use public endpoints.
            self._client_id = None
            self._client_secret = None
            return
        payload = resp.json()
        self._token = payload["access_token"]
        self._token_expiry = time.time() + float(payload.get("expires_in", 3600))
        self.session.headers["Authorization"] = f"bearer {self._token}"

    # ------------------------------------------------------------------- get
    def get(self, endpoint: str, params: dict[str, Any] | None = None) -> Any:
        """GET a Reddit endpoint (path without ``.json``) and return parsed JSON.

        Retries on rate limits (429) and transient server errors with
        exponential backoff.
        """
        self._ensure_token()
        params = dict(params or {})
        params.setdefault("raw_json", 1)  # don't HTML-escape entities like &amp;

        if self.use_oauth and self._token:
            url = OAUTH_BASE + endpoint
        else:
            url = PUBLIC_BASE + endpoint + ".json"

        last_err: Exception | None = None
        for attempt in range(self.max_retries):
            try:
                resp = self.session.get(url, params=params, timeout=self.timeout)
            except requests.RequestException as exc:  # network error
                last_err = exc
                self._sleep(attempt)
                continue

            if resp.status_code == 200:
                try:
                    return resp.json()
                except ValueError as exc:
                    raise RedditError(f"Invalid JSON from {url}") from exc

            if resp.status_code in (429, 500, 502, 503, 504):
                last_err = RedditError(f"HTTP {resp.status_code} from {url}")
                # Respect Retry-After when present.
                retry_after = resp.headers.get("Retry-After")
                if retry_after and retry_after.isdigit():
                    time.sleep(min(int(retry_after), 30))
                else:
                    self._sleep(attempt)
                continue

            if resp.status_code in (401, 403) and self.use_oauth:
                # Token may have gone stale — force a refresh once.
                log.debug("Auth error %s; refreshing token", resp.status_code)
                self._token = None
                self._ensure_token()
                last_err = RedditError(f"HTTP {resp.status_code} from {url}")
                self._sleep(attempt)
                continue

            raise RedditError(f"HTTP {resp.status_code} from {url}")

        raise RedditError(f"Failed to GET {url} after {self.max_retries} attempts: {last_err}")

    @staticmethod
    def _sleep(attempt: int) -> None:
        time.sleep(min(2 ** attempt, 16))
