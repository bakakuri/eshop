#!/usr/bin/env python3
"""Lossless optimization of every tracked PNG and JPEG, preserving decoded pixels."""
import concurrent.futures, hashlib, json, os, pathlib, subprocess, tempfile
from PIL import Image
ROOT=pathlib.Path('.')
def fingerprint(path):
    with Image.open(path) as image:
        frames = getattr(image, 'n_frames', 1)
        hashes=[]
        for frame in range(frames):
            image.seek(frame)
            image.load()
            hashes.append(hashlib.sha256(image.convert('RGBA').tobytes()).hexdigest())
        image.seek(0)
        return (image.size, frames, tuple(hashes),
                image.info.get('icc_profile'), image.getexif().tobytes(), image.info.get('gamma'), image.info.get('srgb'))
def optimize(path):
    before=path.stat().st_size
    with tempfile.TemporaryDirectory() as temp:
        dest=pathlib.Path(temp)/path.name
        original=fingerprint(path)
        if path.suffix.lower()=='.png':
            subprocess.run(['optipng','-o2','-quiet','-out',str(dest),str(path)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
        else:
            subprocess.run(['jpegtran','-copy','all','-optimize','-progressive','-outfile',str(dest),str(path)],check=True,stderr=subprocess.PIPE)
        candidate=dest.stat().st_size
        if fingerprint(dest)!=original:
            return dict(path=str(path),before=before,after=before,status='preserved-metadata-or-pixel-mismatch')
        if candidate<before:
            path.write_bytes(dest.read_bytes())
            assert fingerprint(path)==original
            return dict(path=str(path),before=before,after=candidate,status='optimized')
        return dict(path=str(path),before=before,after=before,status='already-optimal')
def main():
    tracked=subprocess.check_output(['git','ls-files','-z']).decode().split('\0')
    files=[ROOT/p for p in tracked if pathlib.Path(p).suffix.lower() in {'.png','.jpg','.jpeg'}]
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(4,os.cpu_count() or 2)) as pool:
        rows=list(pool.map(optimize,files))
    before=sum(r['before'] for r in rows);after=sum(r['after'] for r in rows)
    report=dict(count=len(rows),optimized=sum(r['status']=='optimized' for r in rows),preserved=sum(r['status'].startswith('preserved') for r in rows),before_bytes=before,after_bytes=after,saved_bytes=before-after,files=rows)
    pathlib.Path('ASSET_OPTIMIZATION_REPORT.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps({k:v for k,v in report.items() if k!='files'}))
if __name__=='__main__':main()
