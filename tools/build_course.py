#!/usr/bin/env python3
"""Deterministic original phrase studies; MusicXML and engraved SVG share one note model."""
import json, pathlib, subprocess, tempfile, concurrent.futures, os, re, xml.etree.ElementTree as ET, hashlib
import fitz
ROOT=pathlib.Path(__file__).resolve().parents[1]; WEB=ROOT/'web'; SCORES=ROOT/'scores'; (WEB/'engraved').mkdir(exist_ok=True)
STAGES=[('Keyboard & middle C',12,'Middle C is the C just left of a pair of black keys, near the center of the piano. The small line below the treble staff is its ledger line.'),('Treble clef',25,'Treble clef circles the G above middle C. Move one staff step at a time: line to space, space to line.'),('Bass clef',25,'The two bass-clef dots surround F below middle C. Read upward through the alphabet; do not translate treble clef shapes.'),('Rhythm and rests',30,'A quarter note lasts one beat in 4/4. Half notes last two; eighth notes divide a beat in two. Rests occupy time without sound.'),('Intervals',25,'Read the distance between notes. A third moves line to line or space to space; a fifth spans five letter names.'),('Grand staff',40,'Both staves share the same beat. Align notes vertically and look for changes in one hand while the other sustains.'),('Keys and accidentals',30,'A key signature changes every occurrence of its marked pitch class. A written accidental lasts through the measure for that pitch.'),('Triads',25,'A triad stacks root, third and fifth. Major and minor differ in the third. Read all three pitches together.'),('Inversions and accompaniment',30,'An inversion changes the lowest chord member. Broken chords spread a harmony over time while the melody continues.'),('Intermediate reading',30,'Scan the metre and key first. Group notes into motifs; keep a steady pulse even after an error.'),('Hymns and harmony',30,'Read a hymn as melody plus supporting voices. The bass directs harmony; inner notes should move economically.'),('Gospel rhythm and sevenths',30,'A seventh adds another chord tone. Gospel accompaniment often anticipates beats and resolves dominant sevenths to the tonic.'),('Introductory jazz',20,'A ii–V–I joins minor seventh, dominant seventh and major seventh chords. Thirds and sevenths define their functions.'),('Gospel passing harmony',25,'Passing diminished and secondary dominant harmonies connect stable chords. Listen for semitone motion in the bass and inner voices.'),('Integrated reading',23,'Prepare silently: scan key, metre, patterns and dynamics. Read a few beats ahead; keep the phrase and pulse intact.')]
# degrees of a diatonic scale, negative indices supported; paired antecedent/consequent fragments
MOTIFS=[(0,1,2,1),(2,1,0,2),(0,2,1,3),(4,3,2,1),(0,0,1,2),(2,3,4,2),(0,2,4,2),(3,2,1,3),(4,2,3,1),(1,2,1,0),(0,1,3,2),(2,4,3,2),(4,4,3,2),(1,3,2,4),(0,3,2,1),(3,1,2,0),(2,0,1,2),(4,1,2,3),(0,2,3,4),(3,4,2,1)]
RHYTHMS=[(4,4,4,4),(8,4,4),(4,4,8),(4,2,2,4,4),(2,2,4,8),(6,2,4,4),(4,6,2,4),(2,2,2,2,4,4),(4,4,2,2,4),(8,8),(12,4)]
KEYS=[(60,0,'C'),(67,1,'G'),(65,-1,'F'),(62,2,'D'),(69,3,'A'),(63,-3,'Eb'),(58,-2,'Bb')]
SCALE=[0,2,4,5,7,9,11]; MINOR=[0,2,3,5,7,8,10]
HYMNS=[('Joyful, Joyful — opening phrase','Ludwig van Beethoven, 1824','https://hymnary.org/tune/hymn_to_joy_beethoven', [[(64,4),(64,4),(65,4),(67,4)],[(67,4),(65,4),(64,4),(62,4)],[(60,4),(60,4),(62,4),(64,4)],[(64,6),(62,2),(62,8)]]),('Amazing Grace — first phrase excerpt','Traditional NEW BRITAIN, 19th century','https://hymnary.org/tune/new_britain', [[(60,8),(64,2),(60,2)],[(64,8),(62,4)],[(60,8),(57,4)],[(55,8),(55,4)]])]
def pitch(root,d,minor=False): return root+(MINOR if minor else SCALE)[d%7]+12*(d//7)
def note(t,d,p,staff=1):return {'tick':t,'duration':d,'pitch':p,'staff':staff}
def create(s,i,count):
 name,_,theory=STAGES[s]; root,fifths,key=KEYS[(i//4)%len(KEYS)] if s>=6 else KEYS[0]; minor=s>=7 and i%5==4
 # minor keys expressed with relative-major signature
 if minor: root-=3; key+=' relative minor'
 if s<=2: root=60 if s!=2 else 48
 bars=2 if s<=2 else 4; beats=4; style='Original study'; provenance={'composer':'Original educational material','source':'generated from authored phrase patterns','license':'CC0-1.0','arrangement':'Original'}
 title=f'{name} — {i+1:02d}'; notes=[]; first=s>=3 and i%5==4; grand=s>=5; bass_only=s==2; a=MOTIFS[i%20]; b=MOTIFS[(i*3+s+7)%20]
 if s in (10,11,13,14) and i<4:
  h=HYMNS[i%2]; title=h[0]+' / '+{10:['melody & bass','melody & bass','block harmony','block harmony'],11:['rhythmic bass and chords','rhythmic bass and chords','seventh harmony','seventh harmony'],13:['broken voicing','broken voicing','passing bass','passing bass'],14:['alternating gospel texture','alternating gospel texture','integrated voicings','integrated voicings']}[s][i]; style='Public-domain hymn excerpt'; provenance={'composer':h[1],'source':h[2],'license':'Public domain melody; new arrangement CC0-1.0','arrangement':'New educational arrangement, excerpt only'}; root=60; fifths=0; key='C'; minor=False; beats=3 if i%2 else 4; bars=4
 else: h=None
 if not h and s>=10:
  styles=['Hymn-style','Gospel-style','Contemporary worship-style','Tamil Christian-inspired','Jazz-style']
  style=styles[i%5] if s!=12 else 'Jazz-style'; title=f'{style} original — {i+1:02d}';
 if s==0:
  # very gradual middle-C neighborhood: two measures, distinctive note/rest and duration combinations
  a=[(0,0,0,0),(0,0,1,0),(0,1,0,0),(0,1,2,1),(1,0,1,0),(0,2,1,0),(2,1,0,1),(0,1,0,2),(2,0,1,0),(0,2,2,0),(1,2,0,1),(2,1,2,0)][i]; b=(a[-1],a[1],a[0],0)
 chords=[0,3,4,0] if i%3==0 else ([0,5,3,4] if i%3==1 else [0,1,4,0]); chords[-1]=0
 if s==12: chords=[1,4,0,0]
 for m in range(bars):
  start=m*beats*4; motif=a if m%2==0 else b
  if h: melody=h[3][m]
  else:
   ri=(i+m*2+s)%len(RHYTHMS) if s>=3 else (0 if s==0 else i%3); rh=RHYTHMS[ri]
   if s==0: rh=RHYTHMS[0 if i<4 else (1+i+m)%3]
   if s==1 and i<8: motif=tuple(x%3 for x in motif)
   if s==2 and i<8: motif=tuple(x%3 for x in motif)
   if s==4: motif=tuple((x*2)%7 for x in motif)
   if s>=6 and style=='Tamil Christian-inspired': motif=tuple((0,1,2,4,5)[x%5] for x in motif)
   melody=[]
   for j,d in enumerate(rh):
    deg=motif[j%len(motif)]
    if m==bars-1 and j==len(rh)-1:deg=0
    p=pitch(root,deg,minor)
    if s>=6 and i%7==6 and j==1 and m==2:p+=1
    if s>=3 and i%6==3 and m==1 and j==1:p=None
    melody.append((p,d))
  t=start
  for j,(p,d) in enumerate(melody):
   staff=2 if bass_only else 1
   notes.append(note(t,d,p,staff))
   if p is not None and s==7 and j%2==0: # triad study; chord root is the actual melody pitch
    notes.extend([note(t,d,p+(3 if minor else 4),1),note(t,d,p+7,1)])
   if p is not None and s>=10 and i%3==2 and j%2==0 and not h:notes.append(note(t,d,p-3,1))
   t+=d
  if grand:
   deg=chords[m]; bass=pitch(root-12,deg,minor)
   if s==5: pattern=[(0,beats*4,[bass])] if i<20 else [(0,8,[bass]),(8,8,[pitch(root-12,deg+4,minor)])]
   elif s==6:pattern=[(0,16,[bass])]
   elif s==7:pattern=[(0,16,[bass])]
   elif s==8:
    tri=[pitch(root-12,deg+x,minor) for x in (0,2,4)]; inv=i%3; tri=tri[inv:]+[x+12 for x in tri[:inv]];pattern=[(0,4,[tri[0]]),(4,4,[tri[1]]),(8,4,[tri[2]]),(12,4,[tri[1]])] if i%2 else [(0,8,tri),(8,8,[tri[0]])]
   else:
    tri=[pitch(root-12,deg+x,minor) for x in (0,2,4)]; seventh=pitch(root-12,deg+6,minor)
    if s>=11: tri=[tri[0],tri[1],seventh] if s==12 else [tri[0],tri[1],tri[2],seventh]
    if s>=13 and m==2 and i%2: tri=[bass,bass+3,bass+6,bass+9]
    end=beats*4
    if h:
     # The same tune grows through genuinely different accompaniment textures.
     if s==10:
      pattern=[(0,end,[bass])] if i<2 else [(0,end,tri[:3])]
     elif s==11:
      pattern=[(0,4,[bass]),(4,4,tri[1:]),(8,end-8,[bass])] if i<2 else [(0,end,tri)]
     elif s==13:
      pattern=[(0,4,[bass]),(4,4,[tri[1]]),(8,end-8,tri[2:])] if i<2 else [(0,8,tri),(8,end-8,[bass+2] if m==2 else [bass])]
     else:
      pattern=[(0,4,[bass]),(4,4,tri[1:]),(8,4,[bass])]+([(12,4,tri[1:])] if end==16 else []) if i<2 else [(0,4,tri),(4,4,[bass]),(8,end-8,tri[1:])]
    elif s>=11 and i%3==1:pattern=[(0,6,[tri[0]]),(6,2,tri[1:]),(8,4,[tri[0]]),(12,end-12,tri[1:])] if end==16 else [(0,4,[tri[0]]),(4,4,tri[1:]),(8,4,[tri[0]])]
    elif s>=11 and i%3==2:pattern=[(0,4,[tri[0]]),(4,4,[tri[1]]),(8,4,tri[2:])]+([(12,4,[tri[1]])] if end==16 else [])
    else:pattern=[(0,end,tri)]
   for offset,d,ps in pattern:
    if d>0: notes.extend(note(start+offset,d,p,2) for p in ps)
 # dedupe pitches at identical onset (no unison duplicates)
 seen=set(); notes=[n for n in notes if not ((k:=(n['tick'],n['pitch'],n['staff'])) in seen or seen.add(k))]
 events=[]
 for t in sorted({n['tick'] for n in notes}):
  ns=[n for n in notes if n['tick']==t]; pitches=sorted({n['pitch'] for n in ns if n['pitch'] is not None}); events.append({'tick':t,'pitches':pitches,'duration':min(n['duration'] for n in ns)})
 id=f'{s:02d}-{i+1:02d}'; return dict(id=id,title=title,stage=s,level=s+1,objective=name,theory=theory,prerequisites=[STAGES[s-1][0]] if s else [],tempo=52+min(s*3,35)+(i%4)*4,key=key,fifths=fifths,beats=beats,bars=bars,grand=grand,bassOnly=bass_only,notes=notes,events=events,ticks=bars*beats*4,firstRead=first,hints='keys' if s<2 else 'names' if s<5 else 'off',modes=['wait','real'],style=style,source=provenance,score=f'scores/{id}.musicxml',image=f'engraved/{id}.svg')
NAMES=['C','C','D','E','E','F','F','G','A','A','B','B']; ALTER=[0,1,0,-1,0,0,1,0,-1,0,-1,0]
def spell(p,fifths):
 pc=p%12; step=NAMES[pc]; alt=ALTER[pc]
 if fifths>=0 and alt==-1: step={'E':'D','A':'G','B':'A'}[step];alt=1
 if fifths<0 and alt==1:step={'C':'D','F':'G'}[step];alt=-1
 return step,alt,p//12-1
DUR={2:('eighth',False),4:('quarter',False),6:('quarter',True),8:('half',False),12:('half',True),16:('whole',False)}
def group(e,m,staff):
 out={}; start=m*e['beats']*4; end=start+e['beats']*4
 for n in e['notes']:
  if start<=n['tick']<end and n['staff']==staff:out.setdefault(n['tick'],[]).append(n)
 return out
def xml(e):
 root=ET.Element('score-partwise',version='4.0'); work=ET.SubElement(root,'work'); ET.SubElement(work,'work-title').text=e['title']; pl=ET.SubElement(root,'part-list'); sp=ET.SubElement(pl,'score-part',id='P1');ET.SubElement(sp,'part-name').text='Piano';part=ET.SubElement(root,'part',id='P1')
 for m in range(e['bars']):
  me=ET.SubElement(part,'measure',number=str(m+1)); staves=[1,2] if e['grand'] else [2 if e['bassOnly'] else 1]
  if m==0:
   at=ET.SubElement(me,'attributes');ET.SubElement(at,'divisions').text='4';k=ET.SubElement(at,'key');ET.SubElement(k,'fifths').text=str(e['fifths']);ti=ET.SubElement(at,'time');ET.SubElement(ti,'beats').text=str(e['beats']);ET.SubElement(ti,'beat-type').text='4';
   if e['grand']:ET.SubElement(at,'staves').text='2'
   for staff in staves:
    cl=ET.SubElement(at,'clef',**({'number':str(staff)} if e['grand'] else {}));ET.SubElement(cl,'sign').text='G' if staff==1 else 'F';ET.SubElement(cl,'line').text='2' if staff==1 else '4'
   di=ET.SubElement(me,'direction',placement='above');dt=ET.SubElement(di,'direction-type');met=ET.SubElement(dt,'metronome');ET.SubElement(met,'beat-unit').text='quarter';ET.SubElement(met,'per-minute').text=str(e['tempo']);ET.SubElement(di,'sound',tempo=str(e['tempo']))
  for ix,staff in enumerate(staves):
   if ix:ET.SubElement(ET.SubElement(me,'backup'),'duration').text=str(e['beats']*4)
   for t,ns in sorted(group(e,m,staff).items()):
    for j,n in enumerate(ns):
     el=ET.SubElement(me,'note');
     if j:ET.SubElement(el,'chord')
     if n['pitch'] is None:ET.SubElement(el,'rest')
     else:
      step,alt,oct=spell(n['pitch'],e['fifths']);p=ET.SubElement(el,'pitch');ET.SubElement(p,'step').text=step
      if alt:ET.SubElement(p,'alter').text=str(alt)
      ET.SubElement(p,'octave').text=str(oct)
     ET.SubElement(el,'duration').text=str(n['duration']);ET.SubElement(el,'voice').text=str(ix+1);typ,dot=DUR[n['duration']];ET.SubElement(el,'type').text=typ
     if dot:ET.SubElement(el,'dot')
     if e['grand']:ET.SubElement(el,'staff').text=str(staff)
  if m==e['bars']-1:ET.SubElement(ET.SubElement(me,'barline',location='right'),'bar-style').text='light-heavy'
 ET.indent(root);return ET.tostring(root,encoding='unicode',xml_declaration=True)
def tex_pitch(p,fifths):
 step,alt,oct=spell(p,fifths); di=oct*7+'CDEFGAB'.index(step); idx=di-(3*7+5); char=chr(ord('a')+idx) if idx>=0 else chr(ord('A')+idx+14)
 return char,step,alt
SIGSH='FCGDAEB'; SIGFL='BEADGCF'
def glyph(ns,e,acc):
 if not ns:return ''
 d=ns[0]['duration']; typ={2:'cu',4:'qu',6:'qup',8:'hu',12:'hup',16:'wh'}[d]
 if ns[0]['pitch'] is None:return '\\'+{2:'ds',4:'qp',6:'qpp',8:'hp',12:'hpp',16:'pause'}[d]
 result=''; chars=[]
 for n in sorted(ns,key=lambda n:n['pitch']):
  c,step,alt=tex_pitch(n['pitch'],e['fifths']); default=1 if e['fifths']>0 and step in SIGSH[:e['fifths']] else -1 if e['fifths']<0 and step in SIGFL[:-e['fifths']] else 0; old=acc.get(c,default)
  if old!=alt:result+='\\'+{1:'sh',-1:'fl',0:'na'}[alt]+'{'+c+'}';acc[c]=alt
  chars.append(c)
 # MusiXTeX zq/zh create unstemmed chord heads; whole chord uses combined pitch string
 if typ=='wh':return result+('\\zw{'+''.join(chars[:-1])+'}' if len(chars)>1 else '')+'\\wh{'+chars[-1]+'}'
 if len(chars)>1:result+='\\'+('zh' if typ.startswith('h') else 'zq')+'{'+''.join(chars[:-1])+'}'
 return result+'\\'+typ+'{'+chars[-1]+'}'
def engraving(e):
 # Use music-font engraver, not custom note graphics. White anchor labels are extracted then redacted from the output.
 header=r'''\documentclass{article}
\usepackage{musixtex,xcolor}
\usepackage[paperwidth=315mm,paperheight=100mm,margin=8mm]{geometry}
\pagestyle{empty}
\begin{document}\begin{music}\instrumentnumber{1}'''
 if e['grand']:header+=r'\setstaffs{1}{2}\setclef{1}{60}'
 elif e['bassOnly']:header+=r'\setclef{1}{6}'
 header+=r'\generalsignature{'+str(e['fifths'])+r'}\generalmeter{\meterfrac{'+str(e['beats'])+r'}{4}}\nobarnumbers\startpiece'+'\n'; lines=[]; idx=0
 for m in range(e['bars']):
  g1=group(e,m,1);g2=group(e,m,2);acc1={};acc2={}
  for t in sorted(set(g1)|set(g2)):
   marker=r'\zcharnote{16}{\color{white}\tiny E'+f'{idx:03d}'+'}';idx+=1
   top=glyph(g1.get(t),e,acc1);bottom=glyph(g2.get(t),e,acc2)
   if e['grand']: body=bottom+'|'+marker+top
   else:body=marker+(bottom if e['bassOnly'] else top)
   lines.append(r'\Notes'+body+r'\en')
  if m<e['bars']-1:lines.append(r'\bar')
 return header+'\n'.join(lines)+r'\Endpiece\end{music}\end{document}'
def render(e):
 (SCORES/(e['id']+'.musicxml')).write_text(xml(e)); tex=engraving(e)
 with tempfile.TemporaryDirectory() as td:
  p=pathlib.Path(td);(p/'score.tex').write_text(tex); r=subprocess.run(['pdflatex','-interaction=nonstopmode','-halt-on-error','score.tex'],cwd=p,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
  if r.returncode:raise RuntimeError(e['id']+' '+r.stdout.decode()[-2500:])
  doc=fitz.open(p/'score.pdf'); page=doc[0]; words=page.get_text('words'); anchors={int(w[4][1:]):(w[0],w[1]) for w in words if re.fullmatch('E[0-9]{3}',w[4])};
  if len(anchors)!=len(e['events']):raise ValueError((e['id'],len(anchors),len(e['events'])))
  # crop to content, maintain fixed staff margins; leave room for ledger lines and tall chord stems
  last=max(x for x,y in anchors.values()); rect=fitz.Rect(15,10,min(page.rect.width,last+60),min(page.rect.height,165 if e['grand'] else 125));page.set_cropbox(rect)
  # anchor labels are white; leave as invisible vectors so exact positioning remains stable
  (WEB/'engraved'/(e['id']+'.svg')).write_text(page.get_svg_image(text_as_path=True))
  e['anchors']=[round((anchors[j][0]-rect.x0+3)/rect.width*100,3) for j in range(len(anchors))];e['aspect']=round(rect.width/rect.height,4)
 return e
if __name__=='__main__':
 import sys
 lessons=[create(s,i,n) for s,(_,n,_) in enumerate(STAGES) for i in range(n)]
 assert len(lessons)==400
 if '--sample' in sys.argv:lessons=[lessons[0],lessons[70],lessons[150],lessons[-1]]
 with concurrent.futures.ThreadPoolExecutor(max_workers=min(8,os.cpu_count() or 2)) as pool:
  results=list(pool.map(render,lessons))
 (WEB/'course.json').write_text(json.dumps(results,separators=(',',':')));print('Engraved',len(results),'exercises')
