"""Locale mutations must not leave formula-separator decisions cached."""

import unittest
from unittest.mock import patch

from tcworkflow.sheets.client import SheetsClient


class SheetsLocaleCacheTests(unittest.TestCase):
    def test_locale_updates_refetch_after_success_or_uncertain_failure(self):
        for failure in (False, True):
            for fields, properties in (("locale", {"locale": "de_DE"}), ("*", {"locale": "de_DE"}),
                                       ("locale,title", {"locale": "de_DE", "title": "New"}),
                                       ("locale", {})):
                with self.subTest(failure=failure, fields=fields):
                    client = SheetsClient(access_token="test")
                    mutation = RuntimeError("response lost") if failure else {"replies": [{}]}
                    with patch.object(client, "request", side_effect=[
                        {"properties": {"locale": "en_US"}}, mutation,
                        {"properties": {"locale": "de_DE"}},
                    ]):
                        self.assertEqual(client.spreadsheet_locale("sid"), "en_US")
                        batch = [{"updateSpreadsheetProperties": {"properties": properties, "fields": fields}}]
                        if failure:
                            with self.assertRaisesRegex(RuntimeError, "response lost"):
                                client.batch_requests("sid", batch)
                        else:
                            client.batch_requests("sid", batch)
                        self.assertEqual(client.spreadsheet_locale("sid"), "de_DE")

    def test_other_properties_and_spreadsheets_keep_their_locale_cache(self):
        client = SheetsClient(access_token="test")
        with patch.object(client, "request", side_effect=[
            {"properties": {"locale": "en_US"}}, {"properties": {"locale": "vi_VN"}},
            {"replies": [{}]}, {"replies": [{}]}, {"properties": {"locale": "de_DE"}},
        ]) as request:
            self.assertEqual(client.spreadsheet_locale("sid"), "en_US")
            self.assertEqual(client.spreadsheet_locale("other"), "vi_VN")
            client.batch_requests("sid", [{"updateSpreadsheetProperties": {
                "properties": {"title": "New title"}, "fields": "title",
            }}])
            self.assertEqual(client.spreadsheet_locale("sid"), "en_US")
            client.batch_requests("sid", [{"updateSpreadsheetProperties": {
                "properties": {"locale": "de_DE"}, "fields": "locale",
            }}])
            self.assertEqual(client.spreadsheet_locale("other"), "vi_VN")
            self.assertEqual(client.spreadsheet_locale("sid"), "de_DE")
        self.assertEqual(sum(call.args[0] == "GET" for call in request.call_args_list), 3)
