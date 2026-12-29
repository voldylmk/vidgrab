"""Facebook regression: construct real yt-dlp instances, with offline media."""
from pathlib import Path

import pytest
import yt_dlp
from fastapi.testclient import TestClient
from yt_dlp.networking.impersonate import ImpersonateTarget

from app.config import Settings
from app.downloader import _options
from app.main import create_app


URL = "https://www.facebook.com/watch/?v=123"


@pytest.mark.parametrize("route", ["/info", "/download"])
def test_facebook_initializes_yt_dlp_through_both_api_routes(monkeypatch, route):
    def fake_extract(self, url, download):
        assert url == URL
        assert self.params["impersonate"] == ImpersonateTarget.from_str("chrome")
        if download:
            Path(self.params["outtmpl"]["default"]).parent.joinpath("123.mp4").write_bytes(b"fixture")
        return {"title": "Facebook fixture", "duration": 1, "formats": [{"height": 720}]}

    monkeypatch.setattr(yt_dlp.YoutubeDL, "extract_info", fake_extract)
    with TestClient(create_app(Settings())) as client:
        result = client.get(route, params={"url": URL})
    assert result.status_code == 200, result.text
    if route == "/info":
        assert result.json()["platform"] == "Facebook"
    else:
        assert result.headers["content-type"] == "video/mp4"
        assert result.content == b"fixture"


def test_other_platforms_keep_existing_network_options():
    assert "impersonate" not in _options(Settings(), "https://www.instagram.com/reel/abc/")
