# Tests for /api/uploads/extract (file upload text extraction)
import io
import pytest
import requests


class TestUploadsExtract:
    def test_upload_txt_returns_text_kind(self, base_url):
        content = b"Hello matrix world.\nThis is a test document with some content."
        files = {"file": ("sample.txt", io.BytesIO(content), "text/plain")}
        r = requests.post(f"{base_url}/api/uploads/extract", files=files, timeout=30)
        assert r.status_code == 200, r.text[:300]
        j = r.json()
        assert j.get("kind") == "text"
        assert j.get("filename") == "sample.txt"
        assert j.get("chars", 0) > 0
        assert isinstance(j.get("text"), str) and len(j["text"]) > 0
        assert "matrix" in j["text"].lower()

    def test_upload_unknown_extension_utf8_fallback(self, base_url):
        content = "Fallback content 12345 unicode: café".encode("utf-8")
        files = {"file": ("weird.xyz", io.BytesIO(content), "application/octet-stream")}
        r = requests.post(f"{base_url}/api/uploads/extract", files=files, timeout=30)
        assert r.status_code == 200, r.text[:300]
        j = r.json()
        assert j.get("kind") == "text"
        assert j.get("chars", 0) > 0
        assert "Fallback" in j["text"]

    def test_upload_md_returns_text(self, base_url):
        content = b"# Heading\n\nParagraph body."
        files = {"file": ("notes.md", io.BytesIO(content), "text/markdown")}
        r = requests.post(f"{base_url}/api/uploads/extract", files=files, timeout=30)
        assert r.status_code == 200
        j = r.json()
        assert j["kind"] == "text"
        assert "Heading" in j["text"]

    def test_upload_empty_returns_400(self, base_url):
        files = {"file": ("empty.txt", io.BytesIO(b"   \n  \t"), "text/plain")}
        r = requests.post(f"{base_url}/api/uploads/extract", files=files, timeout=30)
        # Empty stripped text should produce a 400
        assert r.status_code == 400

    def test_upload_png_returns_image_kind(self, base_url):
        # Minimal 1x1 transparent PNG
        import base64
        png_b64 = (
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
        )
        data = base64.b64decode(png_b64)
        files = {"file": ("pixel.png", io.BytesIO(data), "image/png")}
        r = requests.post(f"{base_url}/api/uploads/extract", files=files, timeout=30)
        assert r.status_code == 200, r.text[:300]
        j = r.json()
        assert j["kind"] == "image"
        assert j["mime_type"] == "image/png"
        assert j["data_uri"].startswith("data:image/png;base64,")
