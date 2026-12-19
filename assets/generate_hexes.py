import math, random, os, json, subprocess, zipfile
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path.cwd()
OUT=ROOT/'hex-terrain-samples'
OUT.mkdir(exist_ok=True)
R=120
A=R*math.sqrt(3)/2
P=[(R,0),(R/2,A),(-R/2,A),(-R,0),(-R/2,-A),(R/2,-A)]
hexpoints=' '.join(f'{x:.8f},{y:.8f}' for x,y in P)
dirs=['N','NE','SE','S','SW','NW']
norm={d:(math.sin(i*math.pi/3),-math.cos(i*math.pi/3)) for i,d in enumerate(dirs)}
ports={d:(n[0]*A,n[1]*A) for d,n in norm.items()}
def f(v):return f'{v:.6f}'
def pt(p):return f'{f(p[0])},{f(p[1])}'
def path(d,fill='none',stroke=None,w=1,more=''):
    return f'<path d="{d}" fill="{fill}"'+(f' stroke="{stroke}" stroke-width="{w}"' if stroke else '')+f' {more}/>'
def ell(x,y,rx,ry,fill,stroke=None,w=1,more=''):
    return f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="{f(rx)}" ry="{f(ry)}" fill="{fill}"'+(f' stroke="{stroke}" stroke-width="{w}"' if stroke else '')+f' {more}/>'
def blob(cx,cy,rx,ry,seed,n=28,rough=.13):
    rng=random.Random(seed)
    points=[]
    for i in range(n):
        t=2*math.pi*i/n
        s=1+rng.uniform(-rough,rough)
        points.append((cx+rx*math.cos(t)*s,cy+ry*math.sin(t)*s))
    # Catmull-Rom smooth closed curve
    d='M '+pt(points[0])
    for i in range(n):
        p0,p1,p2,p3=points[(i-1)%n],points[i],points[(i+1)%n],points[(i+2)%n]
        c1=(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6)
        c2=(p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6)
        d+=f' C {pt(c1)} {pt(c2)} {pt(p2)}'
    return d+' Z'
def svg(w,h,body,view=None):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="{view or f"0 0 {w} {h}"}">{body}</svg>'
def connect(a,b,bend=0):
    # Straight at both edge ports, tangent normal to the edge for exact matching.
    p,q=ports[a],ports[b]
    u,v=norm[a],norm[b]
    # short straight entry and exit
    p1=(p[0]-u[0]*17,p[1]-u[1]*17)
    q1=(q[0]-v[0]*17,q[1]-v[1]*17)
    c1=(p1[0]-u[0]*40,p1[1]-u[1]*40)
    c2=(q1[0]-v[0]*40,q1[1]-v[1]*40)
    # gentle flowing interior curve, independent of end tangents
    mid=((p1[0]+q1[0])/2+bend,(p1[1]+q1[1])/2-bend/2)
    if bend:
        return f'M {pt(p)} L {pt(p1)} C {pt(c1)} {pt((mid[0]-10,mid[1]-3))} {pt(mid)} C {pt((mid[0]+10,mid[1]+3))} {pt(c2)} {pt(q1)} L {pt(q)}'
    return f'M {pt(p)} L {pt(p1)} C {pt(c1)} {pt(c2)} {pt(q1)} L {pt(q)}'
def branch(a, x,y):
    p=ports[a]; u=norm[a]
    p1=(p[0]-u[0]*17,p[1]-u[1]*17)
    c=(p1[0]-u[0]*32,p1[1]-u[1]*32)
    return f'M {pt(p)} L {pt(p1)} Q {pt(c)} {pt((x,y))}'
base='#f3e7c9'
ink='#776c51'
road='#ae7359'
forest='#a9b17e'
def hydro(d, kind):
    if kind=='river':
        return path(d,'none','#789296',15,'stroke-linecap="butt" stroke-linejoin="round"')+path(d,'none','#a8c1c4',11.5,'stroke-linecap="butt" stroke-linejoin="round"')+path(d,'none','#c5d4cb',1,'stroke-linecap="butt" opacity=".55"')
    return path(d,'none','#749893',2.2,'stroke-linecap="butt" stroke-linejoin="round"')
def transport(d,kind):
    if kind=='road':
        return path(d,'none',road,4.7,'stroke-linecap="butt" stroke-linejoin="round"')+path(d,'none','#efd9b4',2.0,'stroke-linecap="butt" stroke-linejoin="round"')
    if kind=='trail':
        return path(d,'none','#a18b6e',2,'stroke-dasharray="4 2.5" stroke-linecap="butt"')
    if kind=='rail':
        return path(d,'none','#635e4d',1.5,'stroke-linecap="butt"')+path(d,'none','#635e4d',7,'stroke-dasharray="1.2 6" stroke-linecap="butt"')
def field(seed,cx,cy,rx=30,ry=20,angle=-18):
    rng=random.Random(seed)
    d=blob(0,0,rx,ry,seed,12,.09)
    hatch=''
    for y in range(-int(ry),int(ry)+1,4):
        hatch+=path(f'M {-rx-10} {y} L {rx+10} {y}','none','#b8a36d',.65,'opacity=".52"')
    return f'<g transform="translate({cx},{cy}) rotate({angle})"><defs><clipPath id="fld{seed}"><path d="{d}"/></clipPath></defs>'+path(d,'#e3d6a7','#c9b98b',.75,'opacity=".75"')+f'<g clip-path="url(#fld{seed})">{hatch}</g></g>'
def woodland(seed,cx=0,cy=0,rx=57,ry=50):
    rng=random.Random(seed)
    d=blob(cx,cy,rx,ry,seed,36,.115)
    s=path(d,'#aeb982','#74815b',1.45)
    s+=f'<defs><clipPath id="w{seed}"><path d="{d}"/></clipPath></defs><g clip-path="url(#w{seed})">'
    # sparse overlapping canopy loops; no literal trees or illustrative texture
    cols=['#7e8c60','#d0d3a6','#8f9e70','#9ca87a']
    for i in range(int(rx*ry/11)):
        x=rng.uniform(cx-rx-9,cx+rx+9); y=rng.uniform(cy-ry-9,cy+ry+9)
        rr=rng.uniform(1.8,5)
        col=rng.choice(cols)
        if i%3==0:
            s+=path(f'M {f(x-rr)} {f(y)} q {f(rr*.3)} {f(-rr*1.35)} {f(rr)} {f(-rr*.25)} q {f(rr*.55)} {f(-rr*.75)} {f(rr*.9)} {f(rr*.3)}','none',col,.90,'opacity=".76"')
        else:
            s+=ell(x,y,rr,rr*rng.uniform(.6,1),col,None,more='opacity=".20"')
    return s+'</g>'
def hill(seed,cx=0,cy=0,rx=67,ry=47,angle=-30):
    s=f'<g transform="translate({cx},{cy}) rotate({angle})">'
    for i,scale in enumerate([1,.80,.60,.42,.24]):
        d=blob(0,0,rx*scale,ry*scale,seed,23,.11)
        s+=path(d,['#e6d6ae','#dac395','#cbb081','#b99a6a','#d5bc8d'][i],['#c9b58a','#bea579','#af956b','#a88c60','#af946b'][i],.7,'opacity=".75"')
    return s+'</g>'
def village(seed,x=0,y=0):
    rng=random.Random(seed);s=''
    for dx,dy in [(-14,-13),(-6,-19),(7,-9),(13,12),(-5,15),(25,9)]:
        w=rng.uniform(3,6);h=rng.uniform(3.5,6.5)
        s+=f'<rect x="{x+dx}" y="{y+dy}" width="{w}" height="{h}" rx=".3" transform="rotate({rng.choice([4,-8,24])} {x+dx} {y+dy})" fill="#a48a6d" stroke="#74644e" stroke-width=".65"/>'
    return s

def terrain_corridor(seed,kind,edges):
    rng=random.Random(seed)
    def connector(e):
        p=ports[e]; u=norm[e]
        return ((p[0]+u[0]*34,p[1]+u[1]*34),(p[0]-u[0]*23,p[1]-u[1]*23))
    a,ai=connector(edges[0])
    if len(edges)==2:
        b,bi=connector(edges[1])
        c1=(ai[0]-norm[edges[0]][0]*40,ai[1]-norm[edges[0]][1]*40)
        c2=(bi[0]-norm[edges[1]][0]*40,bi[1]-norm[edges[1]][1]*40)
        end=b
    else:
        u=norm[edges[0]]
        bi=(-u[0]*55,-u[1]*55);end=bi
        c1=(ai[0]-u[0]*32,ai[1]-u[1]*32)
        c2=(bi[0]+u[0]*24,bi[1]+u[1]*24)
    def lerp(p,q,t):return (p[0]*(1-t)+q[0]*t,p[1]*(1-t)+q[1]*t)
    centers=[lerp(a,ai,i/10) for i in range(10)]
    for i in range(39):
        t=i/38
        centers.append(lerp(lerp(lerp(ai,c1,t),lerp(c1,c2,t),t),lerp(lerp(c1,c2,t),lerp(c2,bi,t),t),t))
    if len(edges)==2:centers += [lerp(bi,end,i/10) for i in range(1,11)]
    def closed(points):
        d='M '+pt(points[0]);n=len(points)
        for i in range(n):
            p0,p1,p2,p3=points[(i-1)%n],points[i],points[(i+1)%n],points[(i+2)%n]
            c1=(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6)
            c2=(p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6)
            d+=f' C {pt(c1)} {pt(c2)} {pt(p2)}'
        return d+' Z'
    phase=rng.uniform(0,math.tau)
    def shape(width,level=0):
        l=[];r=[]; n=len(centers)
        for i,c in enumerate(centers):
            prev=centers[max(i-1,0)];nxt=centers[min(i+1,n-1)]
            dx=nxt[0]-prev[0];dy=nxt[1]-prev[1]
            m=math.hypot(dx,dy); nx=-dy/m;ny=dx/m
            # Maintain exact width and perfectly straight edges for the first/last 23 interior units.
            ramp=min(1,max(0,(i-10)/9))
            if len(edges)==2:ramp=min(ramp,max(0,(n-11-i)/9))
            taper=1
            if len(edges)==1 and i>n*.63:taper=math.sqrt(max(.00004,1-((i-n*.63)/(n-1-n*.63))**2))
            jag=.095 if kind=='forest' else .03
            low=.21*math.sin(i*.16+phase)+.10*math.sin(i*.41+phase)
            other=.18*math.sin(i*.19+phase+2)+.10*math.sin(i*.36+phase+3)
            w1=width/2*taper*(1+ramp*(low+jag*math.sin(i*1.6+phase+level*.2)))
            w2=width/2*taper*(1+ramp*(other+jag*math.sin(i*1.9+phase+2+level*.2)))
            l.append((c[0]+nx*w1,c[1]+ny*w1));r.append((c[0]-nx*w2,c[1]-ny*w2))
        return closed(l+r[::-1])
    if kind=='ridge':
        s=''
        for i,(w,col,line) in enumerate([(112,'#e3d4ab','#c6b186'),(86,'#d7c094','#bba077'),(62,'#c9ae7e','#ad9066'),(37,'#b99b6c','#aa8c60'),(17,'#ccb187','#b59d70')]):
            s+=path(shape(w,i),col,line,.65)
        return s
    d=shape(82)
    uid=f'wc{seed}'
    s=path(d,'#aeb982','#74815b',1.2)
    s+=f'<defs><clipPath id="{uid}"><path d="{d}"/></clipPath></defs><g clip-path="url(#{uid})">'
    for j in range(980):
        x,y=rng.uniform(-125,125),rng.uniform(-107,107)
        rr=rng.uniform(2.5,5.1)
        col=rng.choice(['#78895b','#c7cda0','#8b9b69'])
        if j%3==0:
            s+=path(f'M {f(x-rr)} {f(y)} q {f(rr*.4)} {f(-rr*1.3)} {f(rr)} {f(-rr*.16)} q {f(rr*.6)} {f(-rr*.6)} {f(rr*.85)} {f(rr*.45)}','none',col,.85,'opacity=".75"')
        else:s+=ell(x,y,rr,rr*.65,col,None,more='opacity=".23"')
    return s+'</g>'

# Catalog: tile metadata defines exact edge interface independently from illustration.
T=[
 dict(name='clear',terrain='clear',features=[],draw=lambda s: ''),
 dict(name='fields',terrain='fields',features=[],draw=lambda s:field(s*20+1,-18,-22,40,30,-26)+field(s*20+2,28,30,30,23,22)),
 dict(name='woodland',terrain='woodland',features=[],draw=lambda s:woodland(s*20+1,4,-3,75,72)),
 dict(name='mixed',terrain='mixed',features=[],draw=lambda s:woodland(s*20+1,-38,-17,39,51)+field(s*20+2,31,30,33,28,30)),
 dict(name='hill',terrain='hill',features=[],draw=lambda s:hill(s*20+1,0,1,86,54,-29)),
 dict(name='road-straight',terrain='clear',features=[('road','NW','SE')],draw=lambda s:field(s*20+1,-30,48,31,23,6)),
 dict(name='road-bend',terrain='clear',features=[('road','NW','NE')],draw=lambda s:woodland(s*20+1,18,39,54,32)),
 dict(name='road-junction',terrain='clear',features=[('road','N','SW','SE')],draw=lambda s:field(s*20+1,-35,-25,31,26,-15)),
 dict(name='river-straight',terrain='clear',features=[('river','N','S')],draw=lambda s:woodland(s*20+1,-59,-4,35,54)),
 dict(name='river-bend',terrain='clear',features=[('river','NW','S')],draw=lambda s:woodland(s*20+1,45,14,38,53)),
 dict(name='stream',terrain='clear',features=[('stream','NE','SW')],draw=lambda s:field(s*20+1,-27,-38,34,19,4)),
 dict(name='bridge',terrain='clear',features=[('river','N','S'),('road','NW','SE')],draw=lambda s:field(s*20+1,-47,45,26,16,-10)),
 dict(name='railroad',terrain='clear',features=[('rail','NW','SE')],draw=lambda s:woodland(s*20+1,30,-36,49,29)),
 dict(name='settlement',terrain='clear',features=[('road','NW','SE')],draw=lambda s:field(s*20+1,-36,44,25,18,-13)),
 dict(name='trail',terrain='clear',features=[('trail','NW','SE')],draw=lambda s:hill(s*20+1,7,22,67,48,-49)),
]
for kind,prefix in [('forest','woodland'),('ridge','ridge')]:
    for ending,edges in [('end',['N']),('straight',['N','S']),('bend',['N','SE'])]:
        T.append(dict(name=prefix+'-'+ending,terrain=prefix,terrain_ports=edges,features=[],draw=lambda seed,k=kind,e=edges:terrain_corridor(seed,k,e)))
byname={t['name']:t for t in T}

def tilebody(t,seed,grid=False,basefill=True):
    # Solid base gives a perfect seam; subtle isolated terrain washes increase visual interest.
    rng=random.Random(seed)
    clip=f'hex{seed}'
    b=f'<defs><clipPath id="{clip}"><polygon points="{hexpoints}"/></clipPath></defs><g clip-path="url(#{clip})">'
    if basefill:
        # small overdraw when placed in mosaic prevents hairline seams; standalone stays clipped
        b+=f'<polygon points="{hexpoints}" fill="{base}"/>'
    # Pale washes restricted to interior to prevent mismatch on edges.
    for i in range(3):
        x=rng.uniform(-48,48); y=rng.uniform(-45,45)
        d=blob(x,y,rng.uniform(18,45),rng.uniform(14,31),seed*200+i,17,.18)
        b+=path(d,'#e5d6a8',None,more='opacity=".22"')
    b+=t['draw'](seed)
    # all water drawn before transportation; roads crossing water are rendered as bridges
    for feat in sorted(t['features'],key=lambda f:0 if f[0] in ('river','stream') else 1):
        kind,*ends=feat
        ds=[connect(*ends,bend=0)] if len(ends)==2 else [branch(a,0,0) for a in ends]
        for d in ds:b+=(hydro(d,kind) if kind in ('river','stream') else transport(d,kind))
    if t['name']=='bridge':
        # road segment along NW-SE direction, muted abutment casing
        b+=f'<g transform="rotate(30)"><rect x="-12" y="-3.1" width="24" height="6.2" fill="#d4bc94" stroke="#806a54" stroke-width="1.2"/><path d="M -11,-1.4 H 11 M -11,1.4 H 11" stroke="#aa8c6b" stroke-width=".5"/></g>'
    if t['name']=='settlement':b+=village(seed,5,-2)
    b+='</g>'
    if grid:b+=f'<polygon points="{hexpoints}" fill="none" stroke="#8d8268" stroke-width=".82" stroke-linejoin="round" opacity=".84"/>'
    return b

# Standalone SVG artwork, no grid; dimensions have exact flat-top proportions.
metadata={'coordinate_system':'flat-top, centered; x right and y down; edge index clockwise from north','radius':R,'apothem':A,'viewBox':[-R,-A,2*R,2*A],'hex_outline':P,'edge_ports':{d:{'position':ports[d],'outward_normal':norm[d]} for d in dirs},'features_widths_svg_units':{'road':4.7,'river':15,'stream':2.2,'trail':2,'rail':7},'notes':'Feature paths meet edge midpoint at normal direction. Rotate tile in 60-degree increments. Match like feature ports across each shared edge. Tile outlines are a separate layer. Closed terrain is interior-only in this sample. No geographic data or artwork from commercial maps included.','tiles':[]}
for i,t in enumerate(T):
    seed=100+i
    name=t['name']
    metadata['tiles'].append({'id':name,'terrain':t['terrain'],'terrain_ports':t.get('terrain_ports',[]),'features':[{'type':v[0],'edges':list(v[1:])} for v in t['features']]})
    (OUT/f'{name}.svg').write_text(svg(360,360*math.sqrt(3)/2,tilebody(t,seed,False),f'{-R} {-A} {R*2} {A*2}'))
overlay=OUT/'overlays'
overlay.mkdir(exist_ok=True)
for kind in ['road','river','stream','trail','rail']:
    for ending,ends in [('straight',('N','S')),('bend60',('N','SE')),('bend120',('N','NE'))]:
        d=connect(*ends)
        b=hydro(d,kind) if kind in ('river','stream') else transport(d,kind)
        clip='<defs><clipPath id="ovClip"><polygon points="'+hexpoints+'"/></clipPath></defs><g clip-path="url(#ovClip)">'+b+'</g>'
        (overlay/f'{kind}-{ending}.svg').write_text(svg(360,360*math.sqrt(3)/2,clip,f'{-R} {-A} {R*2} {A*2}'))
for kind in ['forest','ridge']:
    for ending,edges in [('end',['N']),('straight',['N','S']),('bend60',['N','SE']),('bend120',['N','NE'])]:
        b=terrain_corridor(852,kind,edges)
        clip='<defs><clipPath id="ovClip"><polygon points="'+hexpoints+'"/></clipPath></defs><g clip-path="url(#ovClip)">'+b+'</g>'
        (overlay/f'{kind}-{ending}.svg').write_text(svg(360,360*math.sqrt(3)/2,clip,f'{-R} {-A} {R*2} {A*2}'))
metadata['overlays']={'transport_and_water':['road','river','stream','trail','rail'],'terrain':['forest','ridge'],'straight_ports':['N','S'],'bend60_ports':['N','SE'],'bend120_ports':['N','NE'],'end_ports':['N'],'forest_width':83.2,'ridge_width':112.65}
(OUT/'metadata.json').write_text(json.dumps(metadata,indent=2))
(OUT/'hex-grid.svg').write_text(svg(360,360*math.sqrt(3)/2,f'<polygon points="{hexpoints}" fill="none" stroke="#8d8268" stroke-width=".82"/>',f'{-R} {-A} {R*2} {A*2}'))

# Mosaic uses axial coordinates and explicit matching connections. Generate distinct
# variants using the same interface and terrain art functions.
# q,r centers: x=1.5R*q y=(2r+q)*A; N=(0,-1), NE=(1,-1), SE=(1,0), etc.
D={'N':(0,-1),'NE':(1,-1),'SE':(1,0),'S':(0,1),'SW':(-1,1),'NW':(-1,0)}
opposite={d:dirs[(i+3)%6] for i,d in enumerate(dirs)}
coords=[(q,r) for q in range(7) for r in range(-q//2, -q//2+4)]
C=set(coords)
# fixed routes. Each listed step is a neighbor; endpoints may terminate at outer edge.
river_route=[(2,-1),(2,0),(3,0),(4,-1),(4,0),(5,0),(6,-1)]
road_route=[(0,1),(1,0),(2,0),(3,-1),(4,-1),(5,-2),(6,-3)]
rail_route=[(0,3),(1,2),(2,1),(3,1),(4,1),(5,0),(6,0)]
stream_route=[(1,-1),(1,0),(2,0)]
routes=[('river',river_route,'N','NE'),('road',road_route,'NW','NE'),('rail',rail_route,'SW','SE'),('stream',stream_route,'N',None)]
params={c:[] for c in coords}
def direction(a,b):
    diff=(b[0]-a[0],b[1]-a[1])
    return next(d for d,delta in D.items() if diff==delta)
for typ,route,first,last in routes:
    for i,c in enumerate(route):
        if c not in C: print('not on map',c);continue
        edges=[]
        if i>0:edges.append(direction(c,route[i-1]))
        elif first:edges.append(first)
        if i<len(route)-1:edges.append(direction(c,route[i+1]))
        elif last:edges.append(last)
        if len(edges)==1:
            # terminated inner stream draws to center of river
            params[c].append((typ,*edges,'TERMINATE'))
        else:params[c].append((typ,*edges))
terrain_params={}
for kind,route in [
    ('forest',[(0,0),(1,-1),(2,-1),(3,-2)]),
    ('forest',[(4,0),(5,-1),(5,-2)]),
    ('forest',[(1,2),(2,2),(3,1)]),
    ('ridge',[(0,2),(1,1),(2,1),(3,0)]),
    ('ridge',[(4,-2),(5,-3),(6,-3)]),
]:
    for i,c in enumerate(route):
        es=[]
        if i>0:es.append(direction(c,route[i-1]))
        if i<len(route)-1:es.append(direction(c,route[i+1]))
        terrain_params[c]=(kind,es)
# patch tiles with miterless paths for features, and render streams terminating at river
def mosaic_tile(c,i):
    fs=params[c]
    seed=500+i
    rng=random.Random(seed)
    q,r=c
    variant=rng.choice(['clear','fields','mixed','woodland','hill','mixed','fields'])
    if not fs:t={'name':'mosaic','features':[],'draw':byname[{'(0, 1)':'fields','(6, -2)':'mixed','(3, -1)':'fields','(6, -1)':'hill'}.get(str(c),variant)]['draw']}
    else:
        draw=byname[rng.choice(['clear','fields','clear','mixed'])]['draw']
        t={'name':'mosaic','features':[f for f in fs if 'TERMINATE' not in f],'draw':draw}
    if c in [(2,0),(4,-1),(5,0)]:
        t['draw']=lambda s:field(s*20+1,30,46,25,15,0)
    if c in terrain_params:
        kind,es=terrain_params[c]
        t['draw']=lambda s,k=kind,e=es:terrain_corridor(s*20+9,k,e)
    b=tilebody(t,seed,True)
    for feat in fs:
        if 'TERMINATE' in feat:b+=hydro(branch(feat[1],25,-14),feat[0])
    if c in [(1,0),(4,-1),(5,0)]:b+=village(seed,15,4)
    return b
# Build large art preview: tile pattern top, individual sample tiles bottom.
W=1720; H=1635
parts=[f'<rect width="{W}" height="{H}" fill="#fbf7ee"/>',
       '<text x="64" y="57" font-family="Georgia,serif" font-size="27" fill="#514b3e">Campaign terrain · modular hex study</text>',
       '<text x="65" y="85" font-family="sans-serif" font-size="15" letter-spacing=".5" fill="#8a7f68">FLAT-TOP • EDGE-MATCHED VECTOR TERRAIN</text>']
# exact map dimensions; fit to width and height; make centered
minx=min(q*1.5*R-R for q,r in coords); maxx=max(q*1.5*R+R for q,r in coords)
miny=min((2*r+q)*A-A for q,r in coords);maxy=max((2*r+q)*A+A for q,r in coords)
scale=.82
mapwidth=(maxx-minx)*scale
mapheight=(maxy-miny)*scale
xoff=(W-mapwidth)/2-minx*scale; yoff=115-miny*scale
parts.append(f'<g transform="translate({xoff},{yoff}) scale({scale})">')
# Underlay filled terrain avoids anti-alias gaps between shared polygon edges.
parts.append(f'<rect x="{minx}" y="{miny}" width="{maxx-minx}" height="{maxy-miny}" fill="none"/>')
for i,c in enumerate(coords):
    q,r=c; x=q*1.5*R; y=(2*r+q)*A
    parts.append(f'<g transform="translate({x},{y})">{mosaic_tile(c,i)}</g>')
parts.append('</g>')
top=yoff+maxy*scale+29
parts+= [f'<line x1="64" y1="{top}" x2="{W-64}" y2="{top}" stroke="#d1c5ae"/>',
        f'<text x="64" y="{top+31}" font-family="Georgia,serif" font-size="21" fill="#514b3e">Terrain and connection samples</text>']
sx=200; sy=top+125; step=260; sc=.70
# 6 display samples per row, 2 rows.
display=['clear','fields','woodland','mixed','hill','settlement','road-straight','road-bend','river-straight','river-bend','bridge','railroad','woodland-end','woodland-straight','woodland-bend','ridge-end','ridge-straight','ridge-bend']
for i,name in enumerate(display):
    row,col=divmod(i,6); x=sx+col*step; y=sy+row*195
    parts.append(f'<g transform="translate({x},{y}) scale({sc})">{tilebody(byname[name],900+i,True)}</g>')
    label=name.replace('-',' ').title()
    parts.append(f'<text x="{x}" y="{y+A*sc+20}" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#655e4e">{escape(label)}</text>')
parts.append(f'<text x="64" y="{H-27}" font-family="sans-serif" font-size="14" fill="#8a7f68">Shared edge-midpoint ports · independent grid · original hand-drawn cartographic vocabulary</text>')
preview=ROOT/'campaign-hex-preview.svg'
preview.write_text(svg(W,H,''.join(parts)))
# Document port geometry and rotation details.
(OUT/'README.md').write_text('''# Campaign hex terrain samples

Original vector terrain prototypes for a flat-top hex map.

Each SVG is centered in the same 240 × 207.846 unit viewBox and has a transparent exterior. Draw separately using the supplied optional hex-grid.svg. Rotate about tile center in sixty-degree increments and match like-type edge connections from metadata.json. Edge directions are N, NE, SE, S, SW, NW clockwise. A matching port is the midpoint of its side, with the line entering perpendicular to that side.

Clear, fields, woodland, mixed and hill have no edge features; their interior areas stay clear of the boundary for interchangeable terrain. Woodland and ridge end, straight and bend tiles include their own matching edge signatures, and the overlays directory contains standalone transparent transport, water and terrain connection layers. The road, rivers and rail assets use fixed edge positions but dashed strokes can have small phase changes. This is a prototype, not a full rule catalog: complex junctions and terrain boundaries still need more variants.

All art is original. No existing game maps or game assets are reproduced.
''')
print('preview top',top,'bottom',sy+195+A*sc+20,'canvas',H)
