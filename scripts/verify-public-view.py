"""Pixel check of the blue mascot in the public screenshots; no image alteration."""
from pathlib import Path
from PIL import Image
import json,math,sys
p=Path(sys.argv[1] if len(sys.argv)>1 else 'docs/verification/retour-scene-2026-10-16/public')
def measure(name):
    im=Image.open(p/f'{name}.png').convert('RGB');points=[]
    for y in range(200,min(820,im.height)):
        for x in range(400,min(900,im.width)):
            r,g,b=im.getpixel((x,y))
            if b>70 and b>r*1.12 and b>g*1.04:points.append((x,y))
    assert len(points)>1000,'Blue mascot must be visibly present'
    return {'pixels':len(points),'center':[sum(q[0] for q in points)/len(points),sum(q[1] for q in points)/len(points)]}
a,b=measure('avant'),measure('apres');drift=math.dist(a['center'],b['center']);result={'before':a,'after':b,'centerDriftPx':drift,'claim':'Public deployed render, 1 px viewport change, no private camera probe.'}
(p/'pixels.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result))
assert drift<5,'Public view unexpectedly recentres'
