import tempfile
import unittest
from pathlib import Path
from app import app

PLACES=[
    {"id":"fridge","name":"Fridge","mode":"fresh","checkDays":0},
    {"id":"pantry","name":"Pantry","mode":"stock","checkDays":30},
]

class AppTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        root=Path(self.tmp.name)
        app.config.update(TESTING=True,STOREROOM_DB=str(root/"store.db"),STOREROOM_PHOTO_DIR=str(root/"photos"))
        self.client=app.test_client()

    def tearDown(self):
        self.tmp.cleanup()

    def test_index_and_empty_state(self):
        self.assertEqual(self.client.get("/").status_code,200)
        data=self.client.get("/tools/storeroom/api/state").get_json()
        self.assertTrue(data["ok"])
        self.assertFalse(data["exists"])
        self.assertEqual(data["revision"],0)

    def test_state_write_and_conflict(self):
        state={"schema":4,"demo":False,"sites":[{"id":"home","name":"Home"}],"places":PLACES,"items":[],"notes":[]}
        first=self.client.put("/tools/storeroom/api/state",json={"state":state,"expected_revision":0})
        self.assertEqual(first.status_code,200)
        self.assertEqual(first.get_json()["revision"],1)
        stale=self.client.put("/tools/storeroom/api/state",json={"state":state,"expected_revision":0})
        self.assertEqual(stale.status_code,409)
        self.assertEqual(stale.get_json()["revision"],1)

    def test_cross_site_write_is_rejected(self):
        state={"schema":4,"demo":False,"sites":[{"id":"home","name":"Home"}],"places":PLACES,"items":[],"notes":[]}
        response=self.client.put("/tools/storeroom/api/state",json={"state":state,"expected_revision":0},headers={"Origin":"https://example.invalid"})
        self.assertEqual(response.status_code,403)

if __name__=="__main__":
    unittest.main()
