"""The Flipper Zero's body for the duck walk (THE DUCK WALK, Duckwalk's island), from the makers' own 3D model.

    python prototypes/flipper-zero/make.py <flipper-zero-body-3d.stl>

The STL is not in this repository: it is flipper-zero/body-3d/flipper-zero-body-3d.stl in
https://github.com/flipperdevices/flipperzero-3d-models (GPL-3.0), 2,169,384 bytes, sha256 below.
It is thinned from 42,000 faces to 900 by collapsing edges (quadric error), with the borders of the screen and the
buttons held, painted by the game's ramps and stood on the island. Takes about a minute. Needs numpy and scipy.
Writes public/models/flipper-zero/flipper-zero.glb. The licence travels with it: see README.md here.
"""
import hashlib
import heapq
import json
import math
import shutil
import struct
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

SHA = "bfec3649820a0c866d3f266e81f6ef67d600f4f4a3d35ac05af803389b9b72d5"
GOAL = 900
OUT = Path(__file__).resolve().parents[2] / "public" / "models" / "flipper-zero" / "flipper-zero.glb"
# as in prototypes/kit/islands-v2.js, duckWalk(): DW.mm, DW.stand, DW.lean, DW.turn
MM, STAND, LEAN, TURN = 0.074, 2.26, -0.1, 0.16
# by the makers' parts: the shell, the screen, the pad and the way back, the pad's middle
PAINT = [("bone", [1, 2]), ("amber", [1, 1]), ("amber", [0, 1]), ("amber", [1, 2])]

raw = Path(sys.argv[1]).read_bytes()
if hashlib.sha256(raw).hexdigest() != SHA:
    sys.exit("not the STL this was made from")
n = struct.unpack("<I", raw[80:84])[0]
v = np.frombuffer(raw[84:84 + n * 50], dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")])["v"].reshape(-1, 3)
u, i = np.unique(np.round(v, 4), axis=0, return_inverse=True)
f = i.reshape(-1, 3)
# the body is the one big piece; sixteen marks float in front of the screen
k, l = connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(len(u), len(u))), directed=False)
f = f[l[f[:, 0]] == np.bincount(l[f[:, 0]]).argmax()]
raw = u.astype(float)
# right along the device, up, out of the screen; its nose to the left; in mm, the middle at 0
P=np.c_[raw[:,1]-26.1,-(raw[:,0]+13.55),raw[:,2]+10.2]
c=P[f].mean(1); X,Y,Z=c.T
n=np.cross(P[f[:,1]]-P[f[:,0]],P[f[:,2]]-P[f[:,0]]); a=np.linalg.norm(n,axis=1); f=f[a>1e-9]; c=c[a>1e-9]; X,Y,Z=c.T; n=n[a>1e-9]; a=a[a>1e-9]
mat=np.zeros(len(f),int)                                        # 0 body
pad=np.array([51.6-26.1,17.3-13.55]); back=np.array([65.5-26.1,10.1-13.55])
r=np.hypot(X-pad[0],Y-pad[1]); rb=np.hypot(X-back[0],Y-back[1])
mat[(np.abs(X-(19.5-26.1))<18.6)&(np.abs(Y-(17.3-13.55))<11.1)&(Z>10.2)]=1      # the screen
mat[(r<10.7)&(Z>11.0)]=2; mat[(r<3.6)&(Z>11.0)]=3; mat[(rb<3.5)&(Z>10.8)]=2      # the pad, its middle, the way back
F=f.copy(); alive=np.ones(len(F),bool); nv=len(P); Q=np.zeros((nv,4,4))
nn=n/a[:,None]; pl=np.c_[nn,-(nn*P[F[:,0]]).sum(1)]; K=pl[:,:,None]*pl[:,None,:]*(a/2)[:,None,None]
for k in range(3): np.add.at(Q,F[:,k],K)
ed=defaultdict(list)
for i,t in enumerate(F):
    for k in range(3): x,y=t[k],t[(k+1)%3]; ed[(min(x,y),max(x,y))].append(i)
for (x,y),fs in ed.items():
    if len(fs)!=2 or mat[fs[0]]!=mat[fs[1]]:
        e=P[y]-P[x]; L=np.linalg.norm(e)
        for i in fs:
            q=np.cross(e,nn[i]); q/=np.linalg.norm(q)+1e-12; p=np.r_[q,-q@P[x]]; W=np.outer(p,p)*L*L*60; Q[x]+=W; Q[y]+=W
vf=[set() for _ in range(nv)]
for i,t in enumerate(F):
    for v in t: vf[v].add(i)
ver=np.zeros(nv,int); H=[]
def best(x,y):
    q=Q[x]+Q[y]; A=q[:3,:3]; b=-q[:3,3]; cand=[P[x],P[y],(P[x]+P[y])/2]
    try:
        if np.linalg.cond(A)<1e5: cand.append(np.linalg.solve(A,b))
    except Exception: pass
    L=np.linalg.norm(P[x]-P[y]); o=(1e18,None)
    for p in cand:
        if np.linalg.norm(p-(P[x]+P[y])/2)>2*L+.05: continue
        h=np.r_[p,1]; e=h@q@h+1e-7*L*L
        if e<o[0]: o=(e,p)
    return o
def push(x,y):
    e,p=best(x,y)
    if p is not None: heapq.heappush(H,(e,int(x),int(y),int(ver[x]),int(ver[y]),tuple(p)))
for x,y in ed: push(x,y)
cnt=len(F); goal=GOAL; print('start', cnt, 'faces')
while cnt>goal and H:
    e,x,y,vx,vy,p=heapq.heappop(H)
    if ver[x]!=vx or ver[y]!=vy: continue
    p=np.array(p); both=vf[x]&vf[y]; bad=False
    for v,o in ((x,y),(y,x)):
        for i in vf[v]-both:
            t=[P[k] if k!=v else p for k in F[i]]; o0=np.cross(P[F[i][1]]-P[F[i][0]],P[F[i][2]]-P[F[i][0]]); o1=np.cross(t[1]-t[0],t[2]-t[0]); l0,l1=np.linalg.norm(o0),np.linalg.norm(o1)
            if l0>1e-9 and (l1<1e-9 or o0@o1<.2*l0*l1): bad=True; break
        if bad: break
    if bad: continue
    P[x]=p; Q[x]+=Q[y]
    for i in both: alive[i]=False; cnt-=1; [vf[k].discard(i) for k in F[i]]
    for i in list(vf[y]): F[i][F[i]==y]=x; vf[x].add(i)
    vf[y]=set(); ver[x]+=1; ver[y]+=1
    for k in {int(k) for i in vf[x] for k in F[i]}-{x}: push(x,k)
F=F[alive]; mat=mat[alive]; ids,F=np.unique(F,return_inverse=True); F=F.reshape(-1,3); V=P[ids]
print('now', len(F), 'faces, by colour', np.bincount(mat))

# ---- the GLB: one mesh for each colour, the materials named as the kit's are (src/scene/ramps.ts)
blob, views, access, meshes, nodes, mats = b"", [], [], [], [], []
for m, (ramp, steps) in enumerate(PAINT):
    t = F[mat == m]
    used, idx = np.unique(t, return_inverse=True)
    pos, ind = V[used].astype("<f4"), idx.reshape(-1).astype("<u2")
    for data, target in ((pos.tobytes(), 34962), (ind.tobytes(), 34963)):
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data), "target": target})
        blob += data + b"\0" * (-len(data) % 4)
    access += [{"bufferView": len(views) - 2, "componentType": 5126, "count": len(pos), "type": "VEC3", "min": pos.min(0).tolist(), "max": pos.max(0).tolist()},
               {"bufferView": len(views) - 1, "componentType": 5123, "count": len(ind), "type": "SCALAR"}]
    mats.append({"name": "ramp:" + ramp, "doubleSided": True, "extras": {"ramp": ramp, "steps": steps}, "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 1}})
    meshes.append({"primitives": [{"attributes": {"POSITION": len(access) - 2}, "indices": len(access) - 1, "material": m}]})
    nodes.append({"name": ["Shell", "Screen", "Buttons", "Ok"][m], "mesh": m})
sx, cx, sy, cy = math.sin(LEAN / 2), math.cos(LEAN / 2), math.sin(TURN / 2), math.cos(TURN / 2)
nodes += [{"name": "Device", "children": [0, 1, 2, 3], "translation": [0, STAND, 0], "rotation": [sx * cy, cx * sy, sx * sy, cx * cy], "scale": [MM] * 3}, {"name": "FlipperZero", "children": [4]}]
doc = {"asset": {"version": "2.0", "generator": "prototypes/flipper-zero/make.py", "copyright": "3D model: Flipper Devices Inc., GPL-3.0. Thinned and painted for VOYAGER // 56K, 2026"},
       "scene": 0, "scenes": [{"nodes": [5]}], "nodes": nodes, "meshes": meshes, "materials": mats, "accessors": access, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}
js = json.dumps(doc, separators=(",", ":")).encode()
js += b" " * (-len(js) % 4)
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_bytes(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(blob), 0x004E4942) + blob)
# the licence asks for both beside it: its text, and what the model is made with
HERE = Path(__file__).resolve()
shutil.copyfile(HERE, OUT.parent / HERE.name)
shutil.copyfile(HERE.parent / "LICENSE", OUT.parent / "LICENSE.txt")
print(OUT.name, OUT.stat().st_size, "bytes")
