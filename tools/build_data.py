"""Rebuild airports.json and tiles/ for the ACEEZ Zone Simulator.

Usage:  python tools/build_data.py <output_folder>
Needs:  shapely  (pip install shapely)  and the source files below in /tmp/data
  airports.csv, runways.csv          OurAirports (public domain)
      https://github.com/davidmegginson/ourairports-data
  land_s.json, urban_s.json, roads_s.json, ne_10m_populated_places_simple.geojson,
  countries10.geojson                Natural Earth 1:10m (public domain), simplified with mapshaper
      https://github.com/nvkelso/natural-earth-vector
  mys.geojson                        geoBoundaries gbOpen Malaysia ADM0
      https://github.com/wmgeolab/geoBoundaries
See ACKNOWLEDGEMENTS.md for credits and licences.
"""
import json, csv, math, os, sys
from shapely.geometry import shape, box, mapping
from shapely.validation import make_valid
D='/tmp/data'; OUT=sys.argv[1]
CELL=20
def r(v): return round(v,4)
def cellkey(x,y): return f"{x}_{y}"
cells={}
def add(k,layer,item):
    cells.setdefault(k,{'land':[],'urban':[],'roads':[],'places':[]})[layer].append(item)
def polys(g):
    if g.is_empty: return []
    if g.geom_type=='Polygon': return [g]
    if hasattr(g,'geoms'):
        out=[]
        for p in g.geoms: out+=polys(p)
        return out
    return []
def lines(g):
    if g.is_empty: return []
    if g.geom_type=='LineString': return [g]
    if hasattr(g,'geoms'):
        out=[]
        for p in g.geoms: out+=lines(p)
        return out
    return []
import shapely
def enc_poly(p):
    rings=[p.exterior]+list(p.interiors)
    return [[[r(x),r(y)] for x,y in ring.coords] for ring in rings]
def do_poly_layer(fn,layer,minarea=0):
    d=json.load(open(fn))
    for f in d['features']:
        if not f['geometry']: continue
        g=make_valid(shape(f['geometry']))
        minx,miny,maxx,maxy=g.bounds
        for cx in range(int((minx+180)//CELL), int((maxx+180)//CELL)+1):
            for cy in range(int((miny+90)//CELL), int((maxy+90)//CELL)+1):
                b=box(cx*CELL-180,cy*CELL-90,(cx+1)*CELL-180,(cy+1)*CELL-90)
                c=make_valid(g.intersection(b))
                for p0 in polys(c):
                    for p in polys(shapely.set_precision(p0.buffer(0), 0.0001)):
                        if p.area<minarea or p.is_empty: continue
                        add(cellkey(cx,cy),layer,enc_poly(p))
# Land: Natural Earth 10m everywhere, with Malaysia replaced by the high-resolution
# geoBoundaries outline (and neighbours filled in along the seam).
from shapely.ops import unary_union
cty=json.load(open(D+'/countries10.geojson'))
byA3={f['properties']['ADM0_A3']:make_valid(shape(f['geometry'])) for f in cty['features']}
region=byA3['MYS'].buffer(0.04)
mys_hi=make_valid(shape(json.load(open(D+'/mys.geojson'))['features'][0]['geometry'])).simplify(0.00025)
nb=unary_union([byA3[k] for k in ('THA','IDN','BRN','SGP')]).intersection(region).difference(mys_hi.buffer(0.0005))
extra=[mys_hi,nb]
d=json.load(open(D+'/land_s.json'))
feats=[]
for f in d['features']:
    g=make_valid(shape(f['geometry']))
    if g.intersects(region): g=g.difference(region)
    feats.append({'geometry':mapping(g)})
for g in extra: feats.append({'geometry':mapping(g)})
json.dump({'type':'FeatureCollection','features':feats},open(D+'/land_mix.json','w'))
do_poly_layer(D+'/land_mix.json','land')
u=json.load(open(D+'/urban_s.json'))
uf=[]
for f in u['features']:
    if not f['geometry']: continue
    g=make_valid(shape(f['geometry']))
    if g.intersects(region): g=g.intersection(mys_hi.union(nb))
    if not g.is_empty: uf.append({'geometry':mapping(g)})
json.dump({'type':'FeatureCollection','features':uf},open(D+'/urban_mix.json','w'))
do_poly_layer(D+'/urban_mix.json','urban',1e-6)
TYPES={'Major Highway':0,'Beltway':0,'Secondary Highway':1,'Road':2,'Bypass':1,'Unknown':2,'Track':3,'Ferry Route':4,'Ferry, seasonal':4}
d=json.load(open(D+'/roads_s.json'))
for f in d['features']:
    if not f['geometry']: continue
    g=shape(f['geometry'])
    t=TYPES.get(f['properties'].get('type'),2)
    minx,miny,maxx,maxy=g.bounds
    for cx in range(int((minx+180)//CELL), int((maxx+180)//CELL)+1):
        for cy in range(int((miny+90)//CELL), int((maxy+90)//CELL)+1):
            b=box(cx*CELL-180,cy*CELL-90,(cx+1)*CELL-180,(cy+1)*CELL-90)
            for l in lines(g.intersection(b)):
                add(cellkey(cx,cy),'roads',[t,[[r(x),r(y)] for x,y in l.coords]])
d=json.load(open(D+'/ne_10m_populated_places_simple.geojson'))
for f in d['features']:
    pr=f['properties']; x,y=f['geometry']['coordinates'][:2]
    add(cellkey(int((x+180)//CELL),int((y+90)//CELL)),'places',[pr['name'],r(x),r(y),pr.get('scalerank',10),pr.get('pop_max',0)])
os.makedirs(OUT+'/tiles',exist_ok=True)
idx=[]
for k,v in cells.items():
    json.dump(v,open(f"{OUT}/tiles/{k}.json",'w'),separators=(',',':'))
    idx.append(k)
json.dump(sorted(idx),open(OUT+'/tiles/index.json','w'))
print('cells',len(idx))
# airports
rw={}
for row in csv.DictReader(open(D+'/runways.csv',encoding='utf-8')):
    try:
        a=[float(row['le_latitude_deg']),float(row['le_longitude_deg']),float(row['he_latitude_deg']),float(row['he_longitude_deg'])]
    except: continue
    if row['closed']=='1': continue
    try: L=int(float(row['length_ft'] or 0)); W=int(float(row['width_ft'] or 150))
    except: L=0;W=150
    rw.setdefault(row['airport_ident'],[]).append([round(a[0],5),round(a[1],5),round(a[2],5),round(a[3],5),L,W,row['le_ident'],row['he_ident']])
aps=[]
for row in csv.DictReader(open(D+'/airports.csv',encoding='utf-8')):
    t=row['type']
    my = row['iso_country']=='MY' and row['iata_code'] and t in('large_airport','medium_airport','small_airport') and row['scheduled_service']=='yes'
    if not my and not (t in ('large_airport','medium_airport') and row['scheduled_service']=='yes' and row['iata_code']): continue
    aps.append([row['ident'],row['iata_code'],row['name'],round(float(row['latitude_deg']),5),round(float(row['longitude_deg']),5),{'large_airport':'L','medium_airport':'M','small_airport':'S'}[t],row['iso_country'],row['municipality'],rw.get(row['ident'],[])])
json.dump(aps,open(OUT+'/airports.json','w'),separators=(',',':'),ensure_ascii=False)
print('airports',len(aps))
