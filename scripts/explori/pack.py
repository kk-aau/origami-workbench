"""Pack offline SEARCH-22.5 results. No pickles, fonts or site requests.

    python -B scripts/explori/pack.py .runtime/explori-0101/db --out public/explori
"""
from collections import Counter
from pathlib import Path
import argparse
import gzip
import hashlib
import json
import math
import struct

ORIGIN = '973360013b949d43438fea848bce9a04d52b67e6'
BATCH = 64

def encode(value):
    return json.dumps(value, separators=(',', ':'), ensure_ascii=True, allow_nan=False).encode()

def indexed(row, tiles):
    points = {}
    def vertex(x, y):
        if not 0 <= x <= 1 or not 0 <= y <= 1:
            raise ValueError('position outside the paper')
        return points.setdefault((x, y), len(points))
    edges = [[kind, vertex(x, y), vertex(u, v)] for kind, x, y, u, v in row['cp']]
    segments = [[vertex(x, y), vertex(u, v)] for x, y, u, v in tiles]
    return [row['tree'], list(points), edges, segments]

def rows(path):
    with path.open('r',encoding='utf-8-sig') as fp:
        for line in fp:
            if line.strip():
                yield json.loads(line)

def write(out, name, raw):
    data = gzip.compress(raw, compresslevel=8, mtime=0)
    # Byte 9 of a gzip header may be assigned a platform-specific OS.
    data = data[:9] + b'\xff' + data[10:]
    assert gzip.decompress(data)==raw
    (out/name).write_bytes(data)
    return {'file':name,'bytes':len(data),'raw':len(raw),'sha256':hashlib.sha256(data).hexdigest()}

def pack(dirs, out, archive=None):
    out.mkdir(parents=True,exist_ok=True)
    data, tiles, sources = {}, {}, {}
    for base in dirs:
        meta=json.loads((base/'build.json').read_text('utf8'))
        if meta['revision'] != ORIGIN:
            raise ValueError('unexpected SEARCH revision')
        for row in rows(base/'tiles.jsonl'):
            tiles.setdefault(row['id'],row['tiles'])
        for row in rows(base/'sources.jsonl'):
            sources.setdefault(row['id'],row)
        for row in rows(base/'candidates.jsonl'):
            data.setdefault(row['id'],row)
    if not data:raise ValueError('empty candidate set')
    ordered=sorted(data.values(),key=lambda c:(c['n'],c['symmetry'],c['id']))
    chunks,table=[],[]
    vectors=bytearray()
    count=Counter()
    for offset in range(0,len(ordered),BATCH):
        bucket=[]
        for row in ordered[offset:offset+BATCH]:
            key=row['id']
            if not (row['n'] in (2,3,4,5) and row['symmetry'] in ('book','diag','none')):
                raise ValueError('unknown group')
            if sources[key]['n']!=row['n'] or sources[key]['symmetry']!=row['symmetry']:
                raise ValueError('source mismatch')
            count[f"{row['n']}-{row['symmetry']}"]+=1
            vector=row['vector']
            if not all(math.isfinite(v) and 0<=v<=1 for v in vector) or vector[-1]!=1 or vector!=sorted(vector):
                raise ValueError('invalid CWKS')
            vectors+=struct.pack('<64f',*vector)
            deg=Counter(i for a,b,_ in row['tree'] for i in (a,b))
            merged=len(row['tree'])-sum(v==2 for v in deg.values())
            if merged<1:raise ValueError('empty tree')
            table.append([key,row['n'],row['symmetry'],merged])
            bucket.append(indexed(row,tiles[key]))
        chunks.append(write(out,'patterns-%04d.bin'%len(chunks),encode(bucket)))
    header=encode(table)
    raw=struct.pack('<I',len(header))+header+vectors
    meta={'version':1,'revision':ORIGIN,'size':len(data),'batch':BATCH,'groups':count,
          'index':write(out,'vectors.bin',raw),'chunks':chunks}
    (out/'catalog.json').write_bytes(encode(meta)+b'\n')
    if archive:
        archive.mkdir(exist_ok=True,parents=True)
        # Store the selected exact 4-D tilings, not the expanded floats.
        write(archive,'tilings.jsonl.gz',b''.join(encode(sources[r['id']])+b'\n' for r in ordered))
    print(len(data),dict(count),sum(i['bytes'] for i in [*chunks,meta['index']]),'bytes')

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('dirs',type=Path,nargs='+')
    ap.add_argument('--out',type=Path,required=True)
    ap.add_argument('--sources',type=Path)
    args=ap.parse_args()
    pack(args.dirs,args.out,args.sources)

