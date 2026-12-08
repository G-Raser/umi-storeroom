"""Standalone web app for Umi Storeroom."""
from __future__ import annotations
import argparse
import os
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from uuid import uuid4
from flask import Flask, jsonify, render_template, request, send_from_directory
from PIL import Image, ImageOps, UnidentifiedImageError
import storeroom_store

ROOT=Path(__file__).resolve().parent
PHOTO_DIR=ROOT/"instance"/"photos"
MAX_BYTES=8*1024*1024
MAX_PIXELS=20_000_000
PHOTO_TYPES={"JPEG":("jpg","image/jpeg"),"PNG":("png","image/png"),"WEBP":("webp","image/webp")}

app=Flask(__name__)
app.config.from_mapping(STOREROOM_DB=os.getenv("STOREROOM_DB",str(ROOT/"instance"/"storeroom.db")),STOREROOM_PHOTO_DIR=os.getenv("STOREROOM_PHOTO_DIR",str(PHOTO_DIR)))

def _db():
    return storeroom_store.database(app.config["STOREROOM_DB"])

def _photo_dir()->Path:
    return Path(app.config["STOREROOM_PHOTO_DIR"])

def _same_origin_write()->bool:
    origin=request.headers.get("Origin","")
    if origin and urlsplit(origin).netloc.lower()!=request.host.lower():
        return False
    return request.headers.get("Sec-Fetch-Site","").lower()!="cross-site"

@app.after_request
def private_api_headers(response):
    if request.path.startswith("/tools/storeroom/api/"):
        response.headers["Cache-Control"]="private, no-store"
        response.headers["X-Content-Type-Options"]="nosniff"
    return response

@app.get("/")
@app.get("/tools/storeroom")
def index():
    return render_template("index.html")

@app.get("/health")
def health():
    return jsonify(ok=True,service="umi-storeroom")

@app.get("/tools/storeroom/api/state")
def read_state():
    with _db() as conn:
        return jsonify(ok=True,**storeroom_store.read(conn))

@app.put("/tools/storeroom/api/state")
def write_state():
    if not _same_origin_write():
        return jsonify(ok=False,error="Invalid request origin."),403
    if not request.is_json:
        return jsonify(ok=False,error="JSON body required."),415
    if request.content_length and request.content_length>storeroom_store.MAX_STATE_BYTES+64*1024:
        return jsonify(ok=False,error="Storeroom state is too large."),413
    body=request.get_json(silent=True)
    if not isinstance(body,dict):
        return jsonify(ok=False,error="Invalid Storeroom request."),400
    try:
        with _db() as conn:
            result=storeroom_store.save(conn,body.get("state"),expected_revision=body.get("expected_revision",-1),seed=body.get("seed") is True)
        return jsonify(ok=True,**result)
    except storeroom_store.RevisionConflict as exc:
        with _db() as conn:
            current=storeroom_store.read(conn)
        return jsonify(ok=False,error=str(exc),**current),409
    except storeroom_store.StoreroomError as exc:
        return jsonify(ok=False,error=str(exc)),422

def _jpeg(image,quality,*,optimize=False):
    out=BytesIO()
    image.save(out,"JPEG",quality=quality,optimize=optimize)
    return out.getvalue()

def _open_image(raw:bytes):
    try:
        original=Image.open(BytesIO(raw))
        if original.format not in PHOTO_TYPES:
            original.close()
            raise ValueError("Unsupported image type")
        if original.width*original.height>MAX_PIXELS:
            original.close()
            raise OverflowError("Image dimensions are too large")
        return original
    except (UnidentifiedImageError,OSError,ValueError):
        raise ValueError("Image could not be read")

@app.post("/tools/storeroom/api/recognize")
def recognize_photo():
    file=request.files.get("photo")
    if not file or not file.filename:
        return jsonify(ok=False,error="Choose an image."),400
    raw=file.stream.read(MAX_BYTES+1)
    if len(raw)>MAX_BYTES:
        return jsonify(ok=False,error="Image exceeds 8 MB."),413
    try:
        with _open_image(raw):
            pass
    except OverflowError as exc:
        return jsonify(ok=False,error=str(exc)),413
    except ValueError as exc:
        return jsonify(ok=False,error=str(exc)),400
    return jsonify(ok=True,draft={},warning="Automatic recognition is not configured in the open-source build; the photo can still be saved.")

@app.post("/tools/storeroom/api/photo")
def upload_photo():
    file=request.files.get("photo")
    if not file or not file.filename:
        return jsonify(ok=False,error="Choose an image."),400
    raw=file.stream.read(MAX_BYTES+1)
    if len(raw)>MAX_BYTES:
        return jsonify(ok=False,error="Image exceeds 8 MB."),413
    try:
        with _open_image(raw) as original:
            extension,_=PHOTO_TYPES[original.format]
            image=ImageOps.exif_transpose(original)
            image.thumbnail((600,600),Image.Resampling.LANCZOS)
            if image.mode!="RGB":
                if "A" in image.getbands():
                    base=Image.new("RGB",image.size,"#eae6e9")
                    base.paste(image.convert("RGBA"),mask=image.getchannel("A"))
                    image=base
                else:
                    image=image.convert("RGB")
            thumbnail=_jpeg(image,85,optimize=True)
    except OverflowError as exc:
        return jsonify(ok=False,error=str(exc)),413
    except ValueError as exc:
        return jsonify(ok=False,error=str(exc)),400
    upload_key=request.form.get("upload_key","").strip()
    seed=(b"umi-storeroom-photo-v1\0"+upload_key.encode()+raw) if upload_key else (uuid4().bytes+raw)
    name=sha256(seed).hexdigest()[:32]+".jpg"
    root=_photo_dir();root.mkdir(parents=True,exist_ok=True)
    destination=root/name
    if not destination.exists():
        with TemporaryDirectory(dir=root) as temp:
            staged=Path(temp)/"photo";staged.mkdir()
            (staged/f"original.{extension}").write_bytes(raw)
            (staged/"thumbnail.jpg").write_bytes(thumbnail)
            staged.rename(destination)
    url=f"/tools/storeroom/api/photo/{name}"
    return jsonify(ok=True,photo=name,url=url,original_url=f"{url}/original"),201

def _valid_photo_name(name:str)->bool:
    return len(name)==36 and name.endswith(".jpg") and all(c in "0123456789abcdef" for c in name[:-4])

@app.get("/tools/storeroom/api/photo/<name>")
def get_photo(name):
    if not _valid_photo_name(name):
        return jsonify(ok=False,error="Photo not found."),404
    directory=_photo_dir()/name
    if not directory.is_dir():
        return jsonify(ok=False,error="Photo not found."),404
    return send_from_directory(directory,"thumbnail.jpg",mimetype="image/jpeg",max_age=3600)

@app.get("/tools/storeroom/api/photo/<name>/original")
def get_original(name):
    if not _valid_photo_name(name):
        return jsonify(ok=False,error="Photo not found."),404
    directory=_photo_dir()/name
    for extension,mime in PHOTO_TYPES.values():
        filename=f"original.{extension}"
        if (directory/filename).is_file():
            return send_from_directory(directory,filename,mimetype=mime,max_age=3600)
    return jsonify(ok=False,error="Photo not found."),404

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--host",default="127.0.0.1")
    parser.add_argument("--port",type=int,default=8765)
    args=parser.parse_args()
    app.run(host=args.host,port=args.port,debug=False)

if __name__=="__main__":
    main()
