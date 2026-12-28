# Draws the club crest as an SVG <symbol>, letters converted to outlines.
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
import math
F='../node_modules/@fontsource-variable/onest/files/onest-%s-wght-normal.woff2'
fonts=[instantiateVariableFont(TTFont(F%s),{'wght':700}) for s in ('cyrillic','latin')]
def text(t,size,track=0):
    x=0;out=[]
    for ch in t:
        f=next(f for f in fonts if ord(ch) in f.getBestCmap()); n=f.getBestCmap()[ord(ch)]; gs=f.getGlyphSet(); p=SVGPathPen(gs,lambda v:'%g'%round(v)); gs[n].draw(p)
        k=size/f['head'].unitsPerEm; out.append(f'<path transform="translate({x:.2f}) scale({k:.5f} {-k:.5f})" d="{p.getCommands()}"/>'); x+=f['hmtx'][n][0]*k+track
    return ''.join(out),x-track
star=' '.join(f'{32.4+(24 if i%2==0 else 9.4)*math.sin(i*math.pi/5):.2f},{33-(24 if i%2==0 else 9.4)*math.cos(i*math.pi/5):.2f}' for i in range(10))
v,vw=text('ВОЈВОДИНА',20.5,.5); fk,fw=text('ФК',21); y,yw=text('1914',14.5)
ang=math.degrees(math.atan2(-138.5,122.5)); k=(143)/vw
svg=f'''<symbol id="crest" viewBox="0 0 139 200"><defs><linearGradient id="cg" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#dcb466"/><stop offset=".45" stop-color="#c39344"/><stop offset="1" stop-color="#d9ae5c"/></linearGradient><linearGradient id="cr" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ee1f2c"/><stop offset="1" stop-color="#d3111f"/></linearGradient></defs><path fill="url(#cg)" d="M0 0h139v153.500L69.500 200 0 153.500z"/><path fill="#fff" d="M4 4h131v147.300l-65.500 43.900L4 151.300z"/><path fill="url(#cr)" d="M131 8.500v140.600l-61.500 41.200L8.500 149.300z"/><polygon fill="#22409a" points="{star}"/><g fill="#fff" transform="translate(32.3 154.500) rotate({ang:.2f}) scale({k:.3f} 1)">{v}</g><g fill="url(#cg)" transform="translate(46.500 96) rotate({ang:.2f})">{fk}</g><g fill="#e0b765" transform="translate({122-yw:.2f} 150)">{y}</g></symbol>'''
open('src/crest.svg','w').write(svg); print(len(svg),vw)
