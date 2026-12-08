import copy
import unittest
from storeroom_mcp import ConflictError, execute_tool, is_secret_mcp_path, secret_mcp_path

FIXTURE={"schema":3,"demo":False,"places":[{"id":"fridge","name":"冰箱","mode":"fresh","checkDays":0},{"id":"pantry","name":"储物柜","mode":"stock","checkDays":60}],"items":[{"id":"milk","name":"牛奶","type":"food","quantity":1,"unit":"瓶","placeId":"fridge","storage":"chilled","useBy":"","expiresAt":"","minQty":1,"spec":"","notes":"","lastCheckedAt":""}],"notes":[]}

class FakeBackend:
    def __init__(self):self.state=copy.deepcopy(FIXTURE);self.revision=1;self.conflict_once=False
    def get(self):return {"ok":True,"exists":True,"state":copy.deepcopy(self.state),"revision":self.revision}
    def put(self,state,revision):
        if self.conflict_once:
            self.conflict_once=False;self.state["items"][0]["quantity"]=2;self.revision+=1;raise ConflictError("conflict")
        if revision!=self.revision:raise ConflictError("conflict")
        self.state=copy.deepcopy(state);self.revision+=1;return {"ok":True,"exists":True,"state":copy.deepcopy(self.state),"revision":self.revision}

class EmptyBackend:
    def __init__(self):self.state=None;self.revision=0
    def get(self):return {"ok":True,"exists":self.state is not None,"state":copy.deepcopy(self.state),"revision":self.revision}
    def put(self,state,revision):
        if revision!=self.revision:raise ConflictError("conflict")
        self.state=copy.deepcopy(state);self.revision+=1
        return {"ok":True,"exists":True,"state":copy.deepcopy(self.state),"revision":self.revision}

class Tests(unittest.TestCase):
    def test_secret_path_is_exact_and_fail_closed(self):
        secret="a"*64
        expected=f"/_client/{secret}/mcp"
        self.assertEqual(secret_mcp_path(secret),expected)
        self.assertTrue(is_secret_mcp_path(expected,secret))
        self.assertFalse(is_secret_mcp_path(expected+"/extra",secret))
        self.assertFalse(is_secret_mcp_path("/mcp",secret))
        self.assertEqual(secret_mcp_path("too-short"),"")
        self.assertFalse(is_secret_mcp_path(expected,"too-short"))

    def test_first_add_creates_canonical_state_from_empty_server(self):
        b=EmptyBackend();out=execute_tool("storeroom_add",{"name":"牛肉","quantity":1,"unit":"盒","place":"冰箱"},b)
        self.assertEqual(out["revision"],1)
        self.assertEqual(out["item"]["name"],"牛肉")
        self.assertEqual(out["item"]["place"]["id"],"fridge")
        self.assertFalse(b.state["demo"])
        self.assertEqual([p["id"] for p in b.state["places"]],["fridge","pantry","meds","other"])
        self.assertEqual(b.state["sites"],[{"id":"home","name":"Home"}])
        self.assertEqual(out["item"]["site"]["id"],"home")

    def test_overview_and_get(self):
        b=FakeBackend();out=execute_tool("storeroom_overview",{"place":"冰箱"},b);self.assertEqual(out["items"][0]["name"],"牛奶");self.assertIn("low_stock",out["items"][0]["attention"])
        one=execute_tool("storeroom_get",{"item":"牛奶"},b);self.assertEqual(one["item"]["id"],"milk")
    def test_notes_crud_and_item_link(self):
        b=FakeBackend()
        added=execute_tool("storeroom_note_add",{"text":"Restock milk","item":"牛奶"},b)
        nid=added["note"]["id"]
        self.assertEqual(added["note"]["item"]["id"],"milk")
        self.assertEqual(execute_tool("storeroom_notes_list",{"query":"stock"},b)["notes"][0]["id"],nid)
        changed=execute_tool("storeroom_note_update",{"note":"Restock","text":"Restock after the weekend","clear_item":True},b)
        self.assertEqual(changed["note"]["text"],"Restock after the weekend")
        self.assertNotIn("item",changed["note"])
        removed=execute_tool("storeroom_note_remove",{"note":nid},b)
        self.assertEqual(removed["removed"]["id"],nid)
        self.assertEqual(execute_tool("storeroom_notes_list",{},b)["notes"],[])

    def test_note_update_requires_change_and_refuses_ambiguous_fragment(self):
        b=FakeBackend()
        a=execute_tool("storeroom_note_add",{"text":"Restock milk"},b)["note"]
        execute_tool("storeroom_note_add",{"text":"Restock tissues"},b)
        with self.assertRaises(Exception):execute_tool("storeroom_note_update",{"note":a["id"]},b)
        with self.assertRaises(Exception):execute_tool("storeroom_note_remove",{"note":"Restock"},b)

    def test_note_mutation_replays_after_conflict(self):
        b=FakeBackend();b.conflict_once=True
        out=execute_tool("storeroom_note_add",{"text":"Save after conflict"},b)
        self.assertEqual(out["note"]["text"],"Save after conflict")
        self.assertEqual(len(b.state["notes"]),1)

    def test_site_is_separate_from_place_and_extensible(self):
        b=FakeBackend();b.state["sites"]=[{"id":"home","name":"Home"},{"id":"cabin","name":"Cabin"}]
        added=execute_tool("storeroom_add",{"name":"备用药","site":"Cabin","place":"储物柜"},b)
        self.assertEqual(added["item"]["site"]["id"],"cabin")
        self.assertEqual(added["item"]["place"]["id"],"pantry")
        only=execute_tool("storeroom_overview",{"site":"Cabin"},b)
        self.assertEqual([x["name"] for x in only["items"]],["备用药"])
    def test_site_management_roundtrip(self):
        b=FakeBackend()
        added=execute_tool("storeroom_site_add",{"name":"Cabin"},b)
        sid=added["site"]["id"];self.assertEqual(added["site"]["name"],"Cabin")
        renamed=execute_tool("storeroom_site_update",{"site":sid,"name":"Studio"},b);self.assertEqual(renamed["site"]["name"],"Studio")
        removed=execute_tool("storeroom_site_remove",{"site":sid},b);self.assertEqual(removed["removed"]["name"],"Studio")
        with self.assertRaises(Exception):execute_tool("storeroom_site_remove",{"site":"home"},b)
    def test_quantity_replays_after_conflict(self):
        b=FakeBackend();b.conflict_once=True;out=execute_tool("storeroom_adjust_quantity",{"item":"牛奶","delta":1},b);self.assertEqual(out["item"]["quantity"],3)
    def test_add_move_update_remove(self):
        b=FakeBackend();added=execute_tool("storeroom_add",{"name":"酸奶","quantity":2,"unit":"盒","place":"冰箱"},b);iid=added["item"]["id"]
        moved=execute_tool("storeroom_move",{"item":iid,"place":"储物柜","storage":"room"},b);self.assertEqual(moved["item"]["place"]["id"],"pantry")
        changed=execute_tool("storeroom_update",{"item":iid,"notes":"先吃这盒","min_qty":1},b);self.assertEqual(changed["item"]["notes"],"先吃这盒")
        removed=execute_tool("storeroom_remove",{"item":iid},b);self.assertEqual(removed["removed"]["name"],"酸奶")
    def test_ambiguous_name_refuses(self):
        b=FakeBackend();b.state["items"].append(dict(b.state["items"][0],id="milk2"))
        with self.assertRaises(Exception):execute_tool("storeroom_get",{"item":"牛奶"},b)

if __name__=="__main__":unittest.main()
