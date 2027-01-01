"""wizard-os#2017: every item an agent tool returns carries a link that opens exactly that item in the app.
python3 -m unittest tests/test_item_links.py"""
import importlib
import os
import sys
import tempfile
import unittest
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'app'))


def place(link, app):
    """The place in the app a link names, as the shell hands it to the page."""
    u = urlsplit(link)
    q = parse_qs(u.query)
    assert u.path == '/wizard-os-home/' and q['open'] == [app], link
    assert not set(q['page'][0]) & set(' \\'), 'the shell refuses a place with a space: ' + link
    return q['page'][0]


class ItemLinks(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        os.environ['DATA_DIR'] = self.tmp.name
        import server
        self.s = importlib.reload(server)

    def tearDown(self):
        self.tmp.cleanup()

    def tool(self, name, /, **args):
        return self.s.rpc({'id': 1, 'method': 'tools/call', 'params': {'name': name, 'arguments': args}})['result']['structuredContent']

    def test_every_answer_about_a_person_links_to_them(self):
        made = self.tool('contacts_add', name='Anna Example', emails=['anna@example.com'])['contact']
        self.assertEqual(place(made['link'], 'contacts'), '#contact=' + made['id'])
        self.assertEqual([c['link'] for c in self.tool('contacts_search', query='anna')['contacts']], [made['link']])
        self.assertEqual(self.tool('contacts_get', id=made['id'])['contact']['link'], made['link'])
        self.assertEqual(self.tool('contacts_update', id=made['id'], nickname='An')['contact']['link'], made['link'])
        self.assertEqual(self.tool('contacts_lookup', email='anna@example.com')['contact']['link'], made['link'])
        self.assertEqual(self.tool('contacts_lookup', email='nobody@example.com'), {'contact': None})


if __name__ == '__main__':
    unittest.main()
