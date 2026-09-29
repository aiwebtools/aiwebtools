# End-to-end backend tests for AIWEBTOOLS.APP GPT CENTRAL
import json
import time
import pytest
import requests


# ---------- Health ----------
class TestHealth:
    def test_health(self, api_client, base_url):
        r = api_client.get(f'{base_url}/api/health', timeout=15)
        assert r.status_code == 200
        j = r.json()
        assert j.get('status') == 'ok'
        assert 'time' in j


# ---------- Categories ----------
class TestCategories:
    def test_categories_shape_and_count(self, api_client, base_url):
        r = api_client.get(f'{base_url}/api/categories', timeout=20)
        assert r.status_code == 200
        cats = r.json()
        assert isinstance(cats, list)
        assert len(cats) >= 42, f'expected >=42 categories, got {len(cats)}'
        for c in cats:
            for k in ('id', 'name', 'slug', 'bot_count', 'order'):
                assert k in c, f'category missing key: {k}'
            assert isinstance(c['bot_count'], int)
            assert isinstance(c['order'], int)
        # ordered by order asc
        orders = [c['order'] for c in cats]
        assert orders == sorted(orders)


# ---------- Bots count & list ----------
class TestBots:
    def test_bots_count(self, api_client, base_url):
        r = api_client.get(f'{base_url}/api/bots/count', timeout=20)
        assert r.status_code == 200
        total = r.json().get('total', 0)
        assert total >= 1748, f'expected ~1749 bots, got {total}'
        pytest.total_bots = total

    def test_bots_list_summary(self, api_client, base_url):
        r = api_client.get(f'{base_url}/api/bots?limit=5', timeout=20)
        assert r.status_code == 200
        bots = r.json()
        assert isinstance(bots, list) and len(bots) == 5
        for b in bots:
            for k in ('id', 'name', 'category_id', 'category_name', 'description'):
                assert k in b, f'bot missing key: {k}'
            assert 'instructions' not in b, 'summary should not include instructions'
        pytest.first_bot_id = bots[0]['id']
        pytest.first_bot_cat = bots[0]['category_id']

    def test_bots_filter_by_category(self, api_client, base_url):
        cat = pytest.first_bot_cat
        r = api_client.get(f'{base_url}/api/bots?category_id={cat}&limit=5', timeout=20)
        assert r.status_code == 200
        bots = r.json()
        assert len(bots) > 0
        for b in bots:
            assert b['category_id'] == cat

    def test_bots_search(self, api_client, base_url):
        r = api_client.get(f'{base_url}/api/bots?search=dream&limit=10', timeout=20)
        assert r.status_code == 200
        bots = r.json()
        assert isinstance(bots, list)
        # not asserting >0 because it depends on data; but usually there is a 'dream' bot
        for b in bots:
            hay = (b['name'] + ' ' + b['description']).lower()
            assert 'dream' in hay

    def test_featured_bots(self, api_client, base_url):
        r = api_client.get(f'{base_url}/api/bots/featured?limit=6', timeout=20)
        assert r.status_code == 200
        bots = r.json()
        assert isinstance(bots, list)
        assert 1 <= len(bots) <= 6

    def test_bot_detail(self, api_client, base_url):
        bid = pytest.first_bot_id
        r = api_client.get(f'{base_url}/api/bots/{bid}', timeout=20)
        assert r.status_code == 200
        b = r.json()
        assert b['id'] == bid
        assert 'instructions' in b
        assert isinstance(b['instructions'], str)
        assert len(b['instructions'].strip()) > 20

    def test_bot_detail_404(self, api_client, base_url):
        r = api_client.get(f'{base_url}/api/bots/does-not-exist', timeout=15)
        assert r.status_code == 404


# ---------- Deep search (iteration 5 feature) ----------
class TestDeepSearch:
    def test_shallow_count_baseline(self, api_client, base_url):
        r = api_client.get(f'{base_url}/api/bots/count?search=quantum', timeout=20)
        assert r.status_code == 200
        total = r.json()['total']
        assert total >= 1, f'expected some baseline hits for "quantum", got {total}'
        pytest.shallow_quantum = total

    def test_deep_count_is_larger(self, api_client, base_url):
        r = api_client.get(f'{base_url}/api/bots/count?search=quantum&deep=true', timeout=20)
        assert r.status_code == 200
        deep = r.json()['total']
        assert deep > pytest.shallow_quantum, (
            f'deep ({deep}) must be strictly larger than shallow ({pytest.shallow_quantum})'
        )
        pytest.deep_quantum = deep

    def test_deep_list_includes_instruction_only_hit(self, api_client, base_url):
        r = api_client.get(f'{base_url}/api/bots?search=quantum&deep=true&limit=100', timeout=25)
        assert r.status_code == 200
        bots = r.json()
        assert isinstance(bots, list) and len(bots) > 0
        # at least one bot should NOT contain 'quantum' in name/description (proving deep hit came from instructions)
        found_deep_only = False
        for b in bots:
            hay = (b.get('name', '') + ' ' + b.get('description', '')).lower()
            if 'quantum' not in hay:
                found_deep_only = True
                break
        assert found_deep_only, 'expected at least one deep-only hit (no quantum in name/desc)'

    def test_shallow_list_all_hits_in_name_or_desc(self, api_client, base_url):
        r = api_client.get(f'{base_url}/api/bots?search=quantum&limit=50', timeout=25)
        assert r.status_code == 200
        for b in r.json():
            hay = (b.get('name', '') + ' ' + b.get('description', '')).lower()
            assert 'quantum' in hay, f'shallow returned non-matching bot: {b.get("name")}'


# ---------- Chat streaming ----------
def _consume_stream(url, payload, timeout=90):
    with requests.post(url, json=payload, stream=True, timeout=timeout,
                       headers={'Accept': 'text/event-stream'}) as r:
        if r.status_code != 200:
            return r.status_code, '', False, None
        content = ''
        done = False
        err = None
        for raw in r.iter_lines(decode_unicode=True):
            if not raw:
                continue
            if not raw.startswith('data:'):
                continue
            try:
                evt = json.loads(raw[5:].strip())
            except Exception:
                continue
            if evt.get('type') == 'delta':
                content += evt.get('content', '')
            elif evt.get('type') == 'done':
                done = True
                break
            elif evt.get('type') == 'error':
                err = evt.get('message')
                break
        return r.status_code, content, done, err


class TestChatStream:
    def _bot_id(self, api_client, base_url):
        r = api_client.get(f'{base_url}/api/bots?limit=1', timeout=20)
        return r.json()[0]['id']

    def test_stream_gpt(self, api_client, base_url):
        bid = self._bot_id(api_client, base_url)
        code, text, done, err = _consume_stream(
            f'{base_url}/api/chat/stream',
            {'bot_id': bid, 'model': 'gpt-5.4',
             'session_id': f'test-gpt-{int(time.time())}',
             'message': 'say hi in 3 words'},
            timeout=90,
        )
        assert code == 200, f'status {code}'
        assert err is None, f'stream error: {err}'
        assert done, 'stream never sent done'
        assert len(text.strip()) > 0, 'empty completion'

    def test_stream_claude(self, api_client, base_url):
        bid = self._bot_id(api_client, base_url)
        code, text, done, err = _consume_stream(
            f'{base_url}/api/chat/stream',
            {'bot_id': bid, 'model': 'claude-sonnet-5',
             'session_id': f'test-claude-{int(time.time())}',
             'message': 'say hi in 3 words'},
            timeout=90,
        )
        assert code == 200
        assert err is None, f'stream error: {err}'
        assert done
        assert len(text.strip()) > 0

    def test_stream_gemini(self, api_client, base_url):
        bid = self._bot_id(api_client, base_url)
        code, text, done, err = _consume_stream(
            f'{base_url}/api/chat/stream',
            {'bot_id': bid, 'model': 'gemini-3-pro',
             'session_id': f'test-gemini-{int(time.time())}',
             'message': 'say hi in 3 words'},
            timeout=90,
        )
        assert code == 200
        assert err is None, f'stream error: {err}'
        assert done
        assert len(text.strip()) > 0

    def test_stream_unknown_model(self, api_client, base_url):
        bid = self._bot_id(api_client, base_url)
        r = api_client.post(f'{base_url}/api/chat/stream', json={
            'bot_id': bid, 'model': 'gpt-99', 'session_id': 'x', 'message': 'hi'
        }, timeout=15)
        assert r.status_code == 400

    def test_stream_unknown_bot(self, api_client, base_url):
        r = api_client.post(f'{base_url}/api/chat/stream', json={
            'bot_id': 'nope', 'model': 'gpt-5.4', 'session_id': 'x', 'message': 'hi'
        }, timeout=15)
        assert r.status_code == 404


# ---------- Image generation ----------
class TestImages:
    def test_generate_image(self, api_client, base_url):
        r = api_client.post(f'{base_url}/api/images/generate', json={
            'prompt': 'a tiny neon green matrix glyph on black, minimal'
        }, timeout=120)
        assert r.status_code == 200, r.text[:200]
        j = r.json()
        assert 'text' in j
        assert 'images' in j and isinstance(j['images'], list)
        assert len(j['images']) >= 1, 'no images returned'
        img = j['images'][0]
        assert 'data_uri' in img
        assert img['data_uri'].startswith('data:image/')
