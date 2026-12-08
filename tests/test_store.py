import tempfile
import unittest
from pathlib import Path
import storeroom_store

PLACES=[
    {"id":"fridge","name":"Fridge","mode":"fresh","checkDays":0},
    {"id":"pantry","name":"Pantry","mode":"stock","checkDays":30},
]

class StoreTests(unittest.TestCase):
    def test_roundtrip_and_revision_conflict(self):
        with tempfile.TemporaryDirectory() as tmp:
            conn=storeroom_store.database(Path(tmp)/"store.db")
            state={"schema":4,"demo":False,"sites":[{"id":"home","name":"Home"}],"places":PLACES,"items":[{"id":"tea","name":"Tea","type":"food","quantity":2,"unit":"box","siteId":"home","placeId":"pantry","storage":"room","minQty":1}],"notes":[]}
            saved=storeroom_store.save(conn,state,expected_revision=0)
            self.assertEqual(saved["revision"],1)
            self.assertEqual(storeroom_store.read(conn)["state"]["items"][0]["name"],"Tea")
            with self.assertRaises(storeroom_store.RevisionConflict):
                storeroom_store.save(conn,state,expected_revision=0)
            conn.close()

    def test_missing_default_site_is_restored(self):
        state={"schema":4,"demo":False,"sites":[{"id":"cabin","name":"Cabin"}],"places":PLACES,"items":[],"notes":[]}
        clean=storeroom_store.validate_state(state)
        self.assertEqual(clean["sites"][0],{"id":"home","name":"Home"})

    def test_read_migrates_legacy_daily_state(self):
        with tempfile.TemporaryDirectory() as tmp:
            conn=storeroom_store.database(Path(tmp)/"store.db")
            legacy={
                "schema":4,"demo":False,"sites":[{"id":"home","name":"Home"}],
                "places":[{"id":"daily","name":"Daily supplies","mode":"stock","checkDays":90}],
                "items":[{"id":"soap","name":"Soap","type":"supply","quantity":1,"unit":"bar","siteId":"home","placeId":"daily","storage":"room","minQty":0}],
                "notes":[],
            }
            import json
            conn.execute("INSERT INTO storeroom_state(id,data_json,revision,updated_at) VALUES(1,?,?,?)",(json.dumps(legacy),7,"2026-12-08T00:00:00+00:00"))
            conn.commit()
            loaded=storeroom_store.read(conn)
            self.assertEqual(loaded["revision"],7)
            self.assertNotIn("daily",{p["id"] for p in loaded["state"]["places"]})
            self.assertEqual(loaded["state"]["items"][0]["placeId"],"pantry")
            conn.close()

    def test_legacy_daily_place_migrates_to_pantry(self):
        state={
            "schema":4,"demo":False,"sites":[{"id":"home","name":"Home"}],
            "places":[{"id":"daily","name":"Daily supplies","mode":"stock","checkDays":90}],
            "items":[{"id":"tissues","name":"Tissues","type":"supply","quantity":1,"unit":"pack","siteId":"home","placeId":"daily","storage":"room","minQty":0}],
            "notes":[],
        }
        clean=storeroom_store.validate_state(state)
        self.assertNotIn("daily",{p["id"] for p in clean["places"]})
        self.assertIn("pantry",{p["id"] for p in clean["places"]})
        self.assertEqual(clean["items"][0]["placeId"],"pantry")

if __name__=="__main__":
    unittest.main()
