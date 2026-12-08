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

if __name__=="__main__":
    unittest.main()
