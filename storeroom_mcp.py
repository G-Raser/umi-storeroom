"""MCP adapter for Umi Storeroom physical inventory."""
from __future__ import annotations
import argparse
import copy
import hmac
import json
import os
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib import error, request
from uuid import uuid4
from zoneinfo import ZoneInfo

ROOT=Path(__file__).resolve().parent
DEFAULT_APP_URL="http://127.0.0.1:8765"
DEFAULT_MCP_TOKEN_FILE=ROOT/".runtime"/"mcp-auth-token"
DEFAULT_PATH_SECRET_FILE=ROOT/".runtime"/"path-secret"
PATH_PREFIX="/_client"
SERVER_NAME="umi-storeroom"
SERVER_VERSION="0.3.0"
def _local_timezone():
    try:return ZoneInfo(os.getenv("STOREROOM_TIMEZONE","UTC"))
    except Exception:return ZoneInfo("UTC")
LOCAL_TZ=_local_timezone()
BASE_PLACES=[
    {"id":"fridge","name":"冰箱","mode":"fresh","checkDays":0},
    {"id":"pantry","name":"储物柜","mode":"stock","checkDays":60},
    {"id":"meds","name":"药品收纳","mode":"medicine","checkDays":0},
    {"id":"other","name":"其他位置","mode":"general","checkDays":0},
]
BASE_SITES=[{"id":"home","name":"Home"}]


def _empty_state()->dict:
    return {"schema":4,"demo":False,"sites":copy.deepcopy(BASE_SITES),"places":copy.deepcopy(BASE_PLACES),"items":[],"notes":[]}

TOOL_DESCRIPTIONS={
 "storeroom_overview":("List/search physical inventory, sites, places and attention items. site and place are separate location layers. attention_only returns expiring, low-stock or overdue-check items.",{"site":{"type":"string"},"place":{"type":"string"},"type":{"type":"string","enum":["food","medicine","supply","other"]},"query":{"type":"string"},"attention_only":{"type":"boolean","default":False}},[]),
 "storeroom_notes_list":("List Storeroom sticky notes. Optionally filter by text query or linked inventory item.",{"query":{"type":"string"},"item":{"type":"string"}},[]),
 "storeroom_note_add":("Add one Storeroom sticky note. Optionally link it to one inventory item.",{"text":{"type":"string"},"item":{"type":"string"}},["text"]),
 "storeroom_note_update":("Edit one Storeroom sticky note by id, exact text or unique text fragment. text and item are optional, but at least one must be provided; clear_item removes an existing item link.",{"note":{"type":"string"},"text":{"type":"string"},"item":{"type":"string"},"clear_item":{"type":"boolean","default":False}},["note"]),
 "storeroom_note_remove":("Remove one Storeroom sticky note by id, exact text or unique text fragment.",{"note":{"type":"string"}},["note"]),
 "storeroom_site_add":("Add one reusable top-level physical site/location. Use this for a new home, temporary accommodation, city stay or other owner-named place; it is separate from cabinet/fridge storage places.",{"name":{"type":"string"}},["name"]),
 "storeroom_site_update":("Rename one existing top-level site/location.",{"site":{"type":"string"},"name":{"type":"string"}},["site","name"]),
 "storeroom_site_remove":("Remove one non-default top-level site/location only when it contains no items.",{"site":{"type":"string"}},["site"]),
 "storeroom_get":("Read one inventory item by exact id or unambiguous item name.",{"item":{"type":"string"}},["item"]),
 "storeroom_add":("Add one physical inventory item. site is the top-level physical location and defaults to Home; place is the within-site storage position.",{"name":{"type":"string"},"quantity":{"type":"number","minimum":0,"default":1},"unit":{"type":"string","default":"件"},"site":{"type":"string","default":"home"},"place":{"type":"string","default":"fridge"},"type":{"type":"string","enum":["food","medicine","supply","other"],"default":"food"},"storage":{"type":"string","enum":["chilled","frozen","room"]},"use_by":{"type":"string"},"expires_at":{"type":"string"},"min_qty":{"type":"number","minimum":0,"default":0},"spec":{"type":"string"},"notes":{"type":"string"}},["name"]),
 "storeroom_update":("Patch fields on one existing inventory item; omitted fields stay unchanged. site changes the top-level physical location.",{"item":{"type":"string"},"site":{"type":"string"},"name":{"type":"string"},"quantity":{"type":"number","minimum":0},"unit":{"type":"string"},"type":{"type":"string","enum":["food","medicine","supply","other"]},"storage":{"type":"string","enum":["chilled","frozen","room"]},"use_by":{"type":"string"},"expires_at":{"type":"string"},"min_qty":{"type":"number","minimum":0},"spec":{"type":"string"},"notes":{"type":"string"}},["item"]),
 "storeroom_adjust_quantity":("Add a signed delta to one item's quantity. Result is never allowed below zero.",{"item":{"type":"string"},"delta":{"type":"number"}},["item","delta"]),
 "storeroom_move":("Move one item to another within-site place and optionally another site/storage condition.",{"item":{"type":"string"},"site":{"type":"string"},"place":{"type":"string"},"storage":{"type":"string","enum":["chilled","frozen","room"]}},["item","place"]),
 "storeroom_mark_checked":("Mark one stock-managed item as checked today in the configured local timezone.",{"item":{"type":"string"}},["item"]),
 "storeroom_remove":("Remove exactly one inventory item by id or unambiguous name.",{"item":{"type":"string"}},["item"]),
}
TOOLS=[{"name":n,"description":d,"inputSchema":{"type":"object","properties":p,"required":r,"additionalProperties":False}} for n,(d,p,r) in TOOL_DESCRIPTIONS.items()]

class BackendError(Exception): pass
class ConflictError(BackendError): pass

def read_secret()->str:
    value=os.getenv("STOREROOM_MCP_AUTH_TOKEN","").strip()
    if value:return value
    path=Path(os.getenv("STOREROOM_MCP_AUTH_TOKEN_FILE") or DEFAULT_MCP_TOKEN_FILE)
    try:return path.read_text(encoding="utf-8").strip()
    except OSError:return ""

def _valid_path_secret(value:str)->bool:
    return 48<=len(value)<=128 and all(ch in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-" for ch in value)

def read_path_secret()->str:
    value=os.getenv("STOREROOM_PATH_SECRET","").strip()
    if not value:
        path=Path(os.getenv("STOREROOM_PATH_SECRET_FILE") or DEFAULT_PATH_SECRET_FILE)
        try:value=path.read_text(encoding="utf-8").strip()
        except OSError:return ""
    return value if _valid_path_secret(value) else ""

def secret_mcp_path(secret:str)->str:
    return f"{PATH_PREFIX}/{secret}/mcp" if _valid_path_secret(secret) else ""

def is_secret_mcp_path(path:str,secret:str)->bool:
    expected=secret_mcp_path(secret)
    return bool(expected and hmac.compare_digest(path,expected))

def _app_request(method:str,payload:dict|None=None)->dict:
    base=os.getenv("STOREROOM_APP_URL",DEFAULT_APP_URL).rstrip("/")
    if not (base.startswith("http://127.0.0.1:") or base.startswith("http://localhost:") or base.startswith("https://")):
        raise BackendError("Storeroom app URL must use loopback HTTP or HTTPS")
    data=json.dumps(payload,ensure_ascii=False).encode() if payload is not None else None
    req=request.Request(base+"/tools/storeroom/api/state",data=data,method=method,headers={"Content-Type":"application/json","Accept":"application/json"})
    try:
        with request.urlopen(req,timeout=12) as response: result=json.load(response)
    except error.HTTPError as exc:
        raw=exc.read(1_048_576)
        try:detail=json.loads(raw)
        except ValueError:detail={}
        if exc.code==409: raise ConflictError(detail.get("error") or "Storeroom revision conflict") from exc
        raise BackendError(f"Storeroom rejected operation ({exc.code}): {detail.get('error') or 'check arguments'}") from exc
    except (OSError,ValueError) as exc: raise BackendError("Storeroom unavailable or returned invalid JSON") from exc
    if not isinstance(result,dict) or result.get("ok") is not True: raise BackendError("Storeroom did not confirm operation")
    return result

class AppBackend:
    def get(self)->dict:return _app_request("GET")
    def put(self,state:dict,revision:int)->dict:return _app_request("PUT",{"state":state,"expected_revision":revision})

def _ensure_sites(state:dict)->dict:
    sites=state.get("sites")
    if not isinstance(sites,list) or not sites:state["sites"]=copy.deepcopy(BASE_SITES);sites=state["sites"]
    if not any(s.get("id")=="home" for s in sites):sites.insert(0,copy.deepcopy(BASE_SITES[0]))
    valid={s.get("id") for s in sites}
    for item in state.get("items",[]):
        if item.get("siteId") not in valid:item["siteId"]="home"
    state["schema"]=4
    return state

def _resolve_site(state:dict,ref:str|None)->dict:
    sites=state.get("sites") or []
    value=str(ref or "home").strip()
    exact=[s for s in sites if s.get("id")==value or str(s.get("name","")).casefold()==value.casefold()]
    if len(exact)==1:return exact[0]
    fuzzy=[s for s in sites if value.casefold() in str(s.get("name","")).casefold()]
    if len(fuzzy)==1:return fuzzy[0]
    raise BackendError("site did not resolve to exactly one Storeroom location")

def _resolve_place(state:dict,ref:str|None)->dict:
    places=state.get("places") or []
    value=str(ref or "").strip()
    if not value: raise BackendError("place is required")
    exact=[p for p in places if p.get("id")==value or str(p.get("name","")).casefold()==value.casefold()]
    if len(exact)==1:return exact[0]
    fuzzy=[p for p in places if value.casefold() in str(p.get("name","")).casefold()]
    if len(fuzzy)==1:return fuzzy[0]
    raise BackendError("place did not resolve to exactly one Storeroom location")

def _resolve_item(state:dict,ref:str)->dict:
    items=state.get("items") or []
    value=str(ref or "").strip()
    if not value: raise BackendError("item is required")
    by_id=[x for x in items if x.get("id")==value]
    if len(by_id)==1:return by_id[0]
    exact=[x for x in items if str(x.get("name","")).casefold()==value.casefold()]
    if len(exact)==1:return exact[0]
    fuzzy=[x for x in items if value.casefold() in str(x.get("name","")).casefold()]
    if len(fuzzy)==1:return fuzzy[0]
    if len(exact)>1 or len(fuzzy)>1:raise BackendError("item name is ambiguous; use item id")
    raise BackendError("item not found")

def _resolve_note(state:dict,ref:str)->dict:
    notes=state.get("notes") or []
    value=str(ref or "").strip()
    if not value:raise BackendError("note is required")
    by_id=[n for n in notes if n.get("id")==value]
    if len(by_id)==1:return by_id[0]
    exact=[n for n in notes if str(n.get("text","")).casefold()==value.casefold()]
    if len(exact)==1:return exact[0]
    fuzzy=[n for n in notes if value.casefold() in str(n.get("text","")).casefold()]
    if len(fuzzy)==1:return fuzzy[0]
    if len(exact)>1 or len(fuzzy)>1:raise BackendError("note text is ambiguous; use note id")
    raise BackendError("note not found")

def _compact_note(state:dict,note:dict)->dict:
    result={k:note.get(k) for k in ("id","text","createdAt") if note.get(k) not in (None,"")}
    item_id=str(note.get("itemId") or "")
    if item_id:
        item=next((x for x in state.get("items",[]) if x.get("id")==item_id),None)
        result["item"]={"id":item_id,"name":item.get("name",item_id) if item else item_id}
    return result

def _date_days(value:str)->int|None:
    if not value:return None
    try:target=date.fromisoformat(str(value)[:10])
    except ValueError:return None
    return (target-datetime.now(LOCAL_TZ).date()).days

def _attention(state:dict,item:dict)->list[str]:
    out=[]
    values=[v for v in (_date_days(item.get("expiresAt","")),_date_days(item.get("useBy","")) if item.get("type")=="food" else None) if v is not None]
    if values:
        days=min(values); threshold=30 if item.get("type")=="medicine" else 7 if item.get("storage")=="frozen" else 2
        if days<=threshold: out.append("expired" if days<0 else "due_today" if days==0 else f"due_in_{days}d")
    try:
        if float(item.get("minQty") or 0)>0 and float(item.get("quantity") or 0)<=float(item.get("minQty") or 0):out.append("low_stock")
    except (TypeError,ValueError):pass
    place=next((p for p in state.get("places",[]) if p.get("id")==item.get("placeId")),None)
    if place and place.get("mode")=="stock" and int(place.get("checkDays") or 0)>0:
        days=_date_days(item.get("lastCheckedAt",""))
        if days is not None and days<=-int(place["checkDays"]):out.append("check_overdue")
    return out

def _compact_item(state,item):
    site=next((s for s in state.get("sites",[]) if s.get("id")==item.get("siteId")),{})
    place=next((p for p in state.get("places",[]) if p.get("id")==item.get("placeId")),{})
    result={k:item.get(k) for k in ("id","name","type","quantity","unit","storage","useBy","expiresAt","minQty","spec","notes","lastCheckedAt") if item.get(k) not in (None,"")}
    result["site"]={"id":item.get("siteId"),"name":site.get("name",item.get("siteId"))}
    result["place"]={"id":item.get("placeId"),"name":place.get("name",item.get("placeId"))}
    attention=_attention(state,item)
    if attention:result["attention"]=attention
    return result

def _mutate(operation,backend=None):
    backend=backend or AppBackend()
    last=None
    for _ in range(3):
        snap=backend.get()
        if snap.get("exists") and isinstance(snap.get("state"),dict):
            state=copy.deepcopy(snap["state"])
            _ensure_sites(state)
        elif not snap.get("exists"):
            state=_empty_state()
        else:
            raise BackendError("Storeroom returned an invalid persisted state")
        result=operation(state)
        try:
            saved=backend.put(state,int(snap.get("revision") or 0))
            return saved,result
        except ConflictError as exc:last=exc
    raise BackendError("Storeroom changed repeatedly; retry after reading the latest inventory") from last

def execute_tool(name:str,args:dict,backend=None)->dict:
    backend=backend or AppBackend()
    if name=="storeroom_overview":
        snap=backend.get(); state=snap.get("state") if snap.get("exists") else None
        if not isinstance(state,dict):return {"exists":False,"revision":snap.get("revision",0),"sites":[],"places":[],"items":[]}
        state=copy.deepcopy(state);_ensure_sites(state)
        items=list(state.get("items",[])); site_ref=args.get("site");place_ref=args.get("place")
        if site_ref:
            s=_resolve_site(state,site_ref);items=[x for x in items if x.get("siteId")==s.get("id")]
        if place_ref:
            p=_resolve_place(state,place_ref);items=[x for x in items if x.get("placeId")==p.get("id")]
        if args.get("type"):items=[x for x in items if x.get("type")==args["type"]]
        if args.get("query"):
            q=str(args["query"]).casefold();items=[x for x in items if q in " ".join(str(x.get(k,"")) for k in ("name","spec","notes")).casefold()]
        if args.get("attention_only"):items=[x for x in items if _attention(state,x)]
        return {"exists":True,"revision":snap.get("revision",0),"sites":state.get("sites",[]),"places":state.get("places",[]),"items":[_compact_item(state,x) for x in items]}
    if name=="storeroom_notes_list":
        snap=backend.get();state=snap.get("state") if snap.get("exists") else None
        if not isinstance(state,dict):return {"exists":False,"revision":snap.get("revision",0),"notes":[]}
        state=copy.deepcopy(state);_ensure_sites(state);notes=list(state.get("notes",[]))
        if args.get("query"):
            q=str(args["query"]).casefold();notes=[n for n in notes if q in str(n.get("text","")).casefold()]
        if args.get("item"):
            item=_resolve_item(state,args["item"]);notes=[n for n in notes if n.get("itemId")==item.get("id")]
        return {"exists":True,"revision":snap.get("revision",0),"notes":[_compact_note(state,n) for n in notes]}
    if name=="storeroom_note_add":
        note_id=uuid4().hex
        def op(state):
            text=str(args["text"]).strip()
            if not text:raise BackendError("note text cannot be empty")
            note={"id":note_id,"text":text,"createdAt":datetime.now(LOCAL_TZ).date().isoformat(),"itemId":""}
            if args.get("item"):note["itemId"]=_resolve_item(state,args["item"])["id"]
            state.setdefault("notes",[]).append(note);return note_id
        saved,nid=_mutate(op,backend);return {"revision":saved["revision"],"note":_compact_note(saved["state"],_resolve_note(saved["state"],nid))}
    if name=="storeroom_note_update":
        if not any(k in args for k in ("text","item","clear_item")):raise BackendError("provide text, item or clear_item")
        def op(state):
            note=_resolve_note(state,args["note"])
            if "text" in args:
                text=str(args["text"]).strip()
                if not text:raise BackendError("note text cannot be empty")
                note["text"]=text
            if args.get("clear_item"):note["itemId"]=""
            elif "item" in args:note["itemId"]=_resolve_item(state,args["item"])["id"]
            return note["id"]
        saved,nid=_mutate(op,backend);return {"revision":saved["revision"],"note":_compact_note(saved["state"],_resolve_note(saved["state"],nid))}
    if name=="storeroom_note_remove":
        def op(state):
            note=_resolve_note(state,args["note"]);nid=note["id"];state["notes"]=[n for n in state.get("notes",[]) if n.get("id")!=nid];return {"id":nid,"text":note.get("text","")}
        saved,removed=_mutate(op,backend);return {"revision":saved["revision"],"removed":removed}
    if name=="storeroom_site_add":
        site_id=uuid4().hex
        def op(state):
            site_name=str(args["name"]).strip()
            if not site_name:raise BackendError("site name cannot be empty")
            if len(state.get("sites",[]))>=80:raise BackendError("site limit reached")
            if any(str(s.get("name","")).casefold()==site_name.casefold() for s in state.get("sites",[])):raise BackendError("site name already exists")
            state.setdefault("sites",[]).append({"id":site_id,"name":site_name});return site_id
        saved,sid=_mutate(op,backend);s=_resolve_site(saved["state"],sid);return {"revision":saved["revision"],"site":s}
    if name=="storeroom_site_update":
        def op(state):
            s=_resolve_site(state,args["site"]);site_name=str(args["name"]).strip()
            if not site_name:raise BackendError("site name cannot be empty")
            if any(x.get("id")!=s.get("id") and str(x.get("name","")).casefold()==site_name.casefold() for x in state.get("sites",[])):raise BackendError("site name already exists")
            s["name"]=site_name;return s["id"]
        saved,sid=_mutate(op,backend);return {"revision":saved["revision"],"site":_resolve_site(saved["state"],sid)}
    if name=="storeroom_site_remove":
        def op(state):
            s=_resolve_site(state,args["site"]);sid=s["id"]
            if sid=="home":raise BackendError("default Home site cannot be removed")
            if any(x.get("siteId")==sid for x in state.get("items",[])):raise BackendError("site still contains items")
            state["sites"]=[x for x in state.get("sites",[]) if x.get("id")!=sid];return {"id":sid,"name":s.get("name")}
        saved,removed=_mutate(op,backend);return {"revision":saved["revision"],"removed":removed}
    if name=="storeroom_get":
        snap=backend.get();state=snap.get("state") if snap.get("exists") else None
        if not isinstance(state,dict):raise BackendError("Storeroom has no persisted state yet")
        state=copy.deepcopy(state);_ensure_sites(state)
        return {"revision":snap.get("revision",0),"item":_compact_item(state,_resolve_item(state,args["item"]))}
    if name=="storeroom_add":
        item_id=uuid4().hex
        def op(state):
            s=_resolve_site(state,args.get("site") or "home");p=_resolve_place(state,args.get("place") or "fridge")
            storage=args.get("storage") or ("chilled" if p.get("id")=="fridge" else "room")
            item={"id":item_id,"name":str(args["name"]).strip(),"type":args.get("type") or "food","quantity":float(args.get("quantity",1)),"unit":str(args.get("unit") or "件"),"siteId":s["id"],"placeId":p["id"],"storage":storage,"useBy":str(args.get("use_by") or ""),"expiresAt":str(args.get("expires_at") or ""),"minQty":float(args.get("min_qty",0)),"spec":str(args.get("spec") or ""),"notes":str(args.get("notes") or ""),"photo":"","emoji":"","lastCheckedAt":datetime.now(LOCAL_TZ).date().isoformat() if p.get("mode")=="stock" else ""}
            if not item["name"]:raise BackendError("name cannot be empty")
            state["demo"]=False;state.setdefault("items",[]).append(item);return item_id
        saved,item_id2=_mutate(op,backend);return {"revision":saved["revision"],"item":_compact_item(saved["state"],_resolve_item(saved["state"],item_id2))}
    if name=="storeroom_update":
        mapping={"name":"name","quantity":"quantity","unit":"unit","type":"type","storage":"storage","use_by":"useBy","expires_at":"expiresAt","min_qty":"minQty","spec":"spec","notes":"notes"}
        def op(state):
            item=_resolve_item(state,args["item"])
            for src,dst in mapping.items():
                if src in args:item[dst]=args[src]
            if "site" in args:item["siteId"]=_resolve_site(state,args["site"])["id"]
            return item["id"]
        saved,iid=_mutate(op,backend);return {"revision":saved["revision"],"item":_compact_item(saved["state"],_resolve_item(saved["state"],iid))}
    if name=="storeroom_adjust_quantity":
        delta=float(args["delta"])
        def op(state):
            item=_resolve_item(state,args["item"]);new=float(item.get("quantity") or 0)+delta
            if new<0:raise BackendError("quantity adjustment would go below zero")
            item["quantity"]=new;return item["id"]
        saved,iid=_mutate(op,backend);return {"revision":saved["revision"],"item":_compact_item(saved["state"],_resolve_item(saved["state"],iid))}
    if name=="storeroom_move":
        def op(state):
            item=_resolve_item(state,args["item"]);p=_resolve_place(state,args["place"]);item["placeId"]=p["id"]
            if "site" in args:item["siteId"]=_resolve_site(state,args["site"])["id"]
            if "storage" in args:item["storage"]=args["storage"]
            return item["id"]
        saved,iid=_mutate(op,backend);return {"revision":saved["revision"],"item":_compact_item(saved["state"],_resolve_item(saved["state"],iid))}
    if name=="storeroom_mark_checked":
        def op(state):item=_resolve_item(state,args["item"]);item["lastCheckedAt"]=datetime.now(LOCAL_TZ).date().isoformat();return item["id"]
        saved,iid=_mutate(op,backend);return {"revision":saved["revision"],"item":_compact_item(saved["state"],_resolve_item(saved["state"],iid))}
    if name=="storeroom_remove":
        def op(state):
            item=_resolve_item(state,args["item"]);iid=item["id"];state["items"]=[x for x in state.get("items",[]) if x.get("id")!=iid];state["notes"]=[n for n in state.get("notes",[]) if n.get("itemId")!=iid];return {"id":iid,"name":item.get("name")}
        saved,removed=_mutate(op,backend);return {"revision":saved["revision"],"removed":removed}
    raise BackendError("unknown tool")

def handle_message(message:dict)->dict|None:
    if not isinstance(message,dict):return {"jsonrpc":"2.0","id":None,"error":{"code":-32600,"message":"Invalid Request"}}
    rid=message.get("id");method=message.get("method")
    if rid is None:return None
    if method=="initialize":
        params=message.get("params") or {};protocol=params.get("protocolVersion","2025-03-26") if isinstance(params,dict) else "2025-03-26"
        return {"jsonrpc":"2.0","id":rid,"result":{"protocolVersion":protocol,"capabilities":{"tools":{"listChanged":False}},"serverInfo":{"name":SERVER_NAME,"version":SERVER_VERSION}}}
    if method=="ping":return {"jsonrpc":"2.0","id":rid,"result":{}}
    if method=="tools/list":return {"jsonrpc":"2.0","id":rid,"result":{"tools":TOOLS}}
    if method=="tools/call":
        params=message.get("params") or {};name=params.get("name") if isinstance(params,dict) else None;args=params.get("arguments",{}) if isinstance(params,dict) else {}
        if name not in TOOL_DESCRIPTIONS:return {"jsonrpc":"2.0","id":rid,"error":{"code":-32602,"message":"Unknown tool"}}
        if not isinstance(args,dict) or any(k not in TOOL_DESCRIPTIONS[name][1] for k in args):return {"jsonrpc":"2.0","id":rid,"error":{"code":-32602,"message":"Invalid tool arguments"}}
        missing=[k for k in TOOL_DESCRIPTIONS[name][2] if k not in args]
        if missing:return {"jsonrpc":"2.0","id":rid,"error":{"code":-32602,"message":"Missing required arguments: "+", ".join(missing)}}
        try:result=execute_tool(name,args);return {"jsonrpc":"2.0","id":rid,"result":{"content":[{"type":"text","text":json.dumps(result,ensure_ascii=False)}],"isError":False}}
        except BackendError as exc:return {"jsonrpc":"2.0","id":rid,"result":{"content":[{"type":"text","text":str(exc)}],"isError":True}}
    return {"jsonrpc":"2.0","id":rid,"error":{"code":-32601,"message":"Method not found"}}

class Handler(BaseHTTPRequestHandler):
    server_version="UmiStoreroomMCP/0.3"
    def log_message(self,fmt,*args):pass
    def send_json(self,payload,code=200):
        encoded=json.dumps(payload,ensure_ascii=False,separators=(",",":")).encode();self.send_response(code);self.send_header("Content-Type","application/json; charset=utf-8");self.send_header("Cache-Control","no-store");self.send_header("Content-Length",str(len(encoded)));self.end_headers();self.wfile.write(encoded)
    def authorized(self):
        expected=read_secret()
        if not expected:self.send_json({"error":"MCP auth not configured"},503);return False
        if not hmac.compare_digest(self.headers.get("Authorization",""),"Bearer "+expected):self.send_json({"error":"unauthorized"},401);return False
        return True
    def do_GET(self):
        if self.path=="/health":self.send_json({"ok":True,"service":SERVER_NAME});return
        if is_secret_mcp_path(self.path,read_path_secret()):self.send_json({"error":"method not allowed"},405);return
        self.send_json({"error":"not found"},404)
    def do_POST(self):
        secret_path=is_secret_mcp_path(self.path,read_path_secret())
        if self.path!="/mcp" and not secret_path:self.send_json({"error":"not found"},404);return
        if not secret_path and not self.authorized():return
        try:
            size=int(self.headers.get("Content-Length","0"));
            if not 0<size<=50000:self.send_json({"error":"invalid request size"},413);return
            msg=json.loads(self.rfile.read(size))
        except (ValueError,UnicodeDecodeError):self.send_json({"error":"invalid JSON"},400);return
        result=handle_message(msg)
        if result is None:self.send_response(202);self.send_header("Content-Length","0");self.end_headers();return
        self.send_json(result)

def main():
    parser=argparse.ArgumentParser();parser.add_argument("--host",default="127.0.0.1");parser.add_argument("--port",type=int,default=18768);args=parser.parse_args()
    if args.host not in ("127.0.0.1","::1"):parser.error("MCP must bind to loopback")
    ThreadingHTTPServer((args.host,args.port),Handler).serve_forever()
if __name__=="__main__":main()
