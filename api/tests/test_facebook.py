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


@pytest.mark.parametrize("route", ["/info", "/download"])
@pytest.mark.parametrize("kind", ["r", "v", "p"])
def test_facebook_share_resolves_before_extraction(monkeypatch, route, kind):
    from app import main, security

    share = f"https://www.facebook.com/share/{kind}/Example/"
    monkeypatch.setattr(main, "prepare_url", lambda raw: security.resolve_short_link(
        *security.validate_media_url(raw), locate=lambda url: "/watch/?v=123",
    ))

    def fake_extract(self, url, download):
        assert url == URL
        if download:
            Path(self.params["outtmpl"]["default"]).parent.joinpath("123.mp4").write_bytes(b"fixture")
        return {"title": "Facebook fixture", "duration": 1}

    monkeypatch.setattr(yt_dlp.YoutubeDL, "extract_info", fake_extract)
    with TestClient(create_app(Settings())) as client:
        result = client.get(route, params={"url": share})
    assert result.status_code == 200, result.text


@pytest.mark.parametrize(("location", "status"), [
    ("https://www.tiktok.com/video/123", 422),
    ("https://example.com/elsewhere", 400),
    ("/login/?next=%2Fwatch%2F", 403),
    ("/checkpoint/", 403),
    (None, 422),
])
def test_facebook_share_rejects_unusable_redirects(location, status):
    from app.errors import ApiError
    from app.security import resolve_short_link

    with pytest.raises(ApiError) as exc:
        resolve_short_link("https://www.facebook.com/share/r/Example/", "Facebook", locate=lambda _: location)
    assert exc.value.status == status


def test_facebook_share_reads_get_location_when_head_does_not_redirect(monkeypatch):
    from app import security

    methods = []

    def location(url, method):
        methods.append(method)
        return "/reel/123/" if method == "GET" else None

    monkeypatch.setattr(security, "_redirect_location", location)
    url = "https://www.facebook.com/share/r/Example/"
    assert security.prepare_url(url) == ("https://www.facebook.com/reel/123/", "Facebook")
    assert methods == ["HEAD", "GET"]


@pytest.mark.parametrize("shared", [False, True])
def test_reel_reaches_real_reel_extractor(monkeypatch, shared):
    """Garde la sélection yt-dlp réelle : le test échoue si Reel n'est pas autorisé."""
    from yt_dlp.extractor.facebook import FacebookIE

    from app import main, security

    def fake_facebook_extract(self, url):
        assert url == "https://m.facebook.com/watch/?v=123&_rdr"
        return {
            "id": "123", "title": "Reel fixture", "duration": 3,
            "formats": [{"format_id": "sd", "url": "https://example.com/media.mp4", "height": 540}],
        }

    monkeypatch.setattr(FacebookIE, "_real_extract", fake_facebook_extract)
    monkeypatch.setattr(main, "prepare_url", lambda url: security.resolve_short_link(
        *security.validate_media_url(url), locate=lambda _: "/reel/123/",
    ))
    url = "https://www.facebook.com/share/r/Example/" if shared else "https://www.facebook.com/reel/123/"
    with TestClient(create_app(Settings())) as client:
        result = client.get("/info", params={"url": url})
    assert result.status_code == 200, result.text
    assert result.json()["heights"] == [540]


@pytest.mark.parametrize("route", ["/info", "/download"])
def test_facebook_login_requirement_does_not_imply_private_video(monkeypatch, route):
    from app.errors import FACEBOOK_ACCESS_MESSAGE

    def fake_extract(self, url, download):
        raise yt_dlp.utils.DownloadError(
            "ERROR: [facebook] 123: This video is only available for registered users. "
            "Use --cookies-from-browser or --cookies for the authentication."
        )

    monkeypatch.setattr(yt_dlp.YoutubeDL, "extract_info", fake_extract)
    with TestClient(create_app(Settings())) as client:
        result = client.get(route, params={"url": URL})
    assert result.status_code == 403
    assert result.json()["detail"] == FACEBOOK_ACCESS_MESSAGE
    assert "privée" not in result.json()["detail"]
