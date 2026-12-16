import unittest,json,collections,pathlib,xml.etree.ElementTree as ET,wave,sys
ROOT=pathlib.Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT));from launcher import MidiParser
COURSE=json.loads((ROOT/'web/course.json').read_text(encoding='utf8'));COUNTS=[12,25,25,30,25,40,30,25,30,30,30,30,20,25,23]
class CourseTests(unittest.TestCase):
 def test_stage_counts(self):self.assertEqual([sum(e['stage']==s for e in COURSE) for s in range(15)],COUNTS)
 def test_unique_content(self):
  self.assertEqual(len({e['id'] for e in COURSE}),400);self.assertEqual(len({tuple(sorted((n['tick'],n['duration'],-1 if n['pitch'] is None else n['pitch'],n['staff']) for n in e['notes'])) for e in COURSE}),400)
 def test_metadata_and_engraving(self):
  for e in COURSE:
   with self.subTest(id=e['id']):
    self.assertTrue(e['title'] and e['objective'] and e['theory'] and e['source']['license'] and e['source']['composer'] and e['source']['source']);self.assertEqual(len(e['events']),len(e['anchors']));self.assertTrue(all(0<=a<=100 for a in e['anchors']));self.assertEqual(e['anchors'],sorted(e['anchors']));self.assertTrue((ROOT/'web'/e['image']).is_file());self.assertEqual(ET.parse(ROOT/'web'/e['image']).getroot().tag,'{http://www.w3.org/2000/svg}svg')
 def test_musicxml_roundtrip_and_measure_durations(self):
  natural={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
  for e in COURSE:
   with self.subTest(id=e['id']):
    root=ET.parse(ROOT/e['score']).getroot();self.assertEqual(root.tag,'score-partwise');actual=[];bar=e['beats']*4
    for i,m in enumerate(root.findall('./part/measure')):
     cursor=0;last=0
     for x in m:
      if x.tag=='backup':self.assertEqual(cursor,bar);cursor-=int(x.findtext('duration'));continue
      if x.tag!='note':continue
      d=int(x.findtext('duration'));p=x.find('pitch');pitch=None if p is None else (int(p.findtext('octave'))+1)*12+natural[p.findtext('step')]+int(p.findtext('alter','0'));staff=int(x.findtext('staff','2' if e['bassOnly'] else '1'));t=last if x.find('chord') is not None else cursor;actual.append((i*bar+t,d,pitch,staff));last=t
      if x.find('chord') is None:cursor+=d
     self.assertEqual(cursor,bar)
    sort=lambda a:sorted(a,key=lambda n:(n[0],n[3],-1 if n[2] is None else n[2],n[1]));self.assertEqual(sort(actual),sort([(n['tick'],n['duration'],n['pitch'],n['staff']) for n in e['notes']]))
    self.assertEqual(len(root.findall('./part/measure')),e['bars']);self.assertEqual(e['ticks'],e['bars']*bar)
 def test_expected_events(self):
  for e in COURSE:
   for ev in e['events']:
    self.assertEqual(ev['pitches'],sorted({n['pitch'] for n in e['notes'] if n['tick']==ev['tick'] and n['pitch'] is not None}));self.assertTrue(all(21<=p<=108 for p in ev['pitches']))
 def test_audio_bank(self):
  for p in range(21,109):
   for v in (55,100):
    with wave.open(str(ROOT/'web/audio'/f'{p}-{v}.wav')) as w:
     self.assertEqual((w.getnchannels(),w.getframerate(),w.getsampwidth()),(1,22050,2));self.assertGreater(w.getnframes(),22050);self.assertNotEqual(w.readframes(22050),bytes(44100))
class MidiTests(unittest.TestCase):
 def test_running_status(self):self.assertEqual(MidiParser().feed([0x90,60,100,0xf8,64,90,60,0]),[[0x90,60,100],[0x90,64,90],[0x90,60,0]])
 def test_fragment_and_pedal(self):
  m=MidiParser();self.assertEqual(m.feed([0xb0,64]),[]);self.assertEqual(m.feed([127,0xb0,64,0]),[[0xb0,64,127],[0xb0,64,0]])
 def test_sysex_ignored(self):self.assertEqual(MidiParser().feed([0xf0,1,2,0xf7,0x90,60,90]),[[0x90,60,90]])

class RawFallbackTests(unittest.TestCase):
 def test_raw_handles_only_during_polling(self):
  from unittest.mock import patch
  from launcher import RawMidi
  raw=RawMidi()
  def once():
   raw.stop=False
   with patch('launcher.time.sleep',side_effect=lambda _:setattr(raw,'stop',True)):
    raw.poll()
  with patch('launcher.os.O_NONBLOCK', 2048, create=True), patch('launcher.glob.glob',return_value=['fake']), patch('launcher.os.open',return_value=42) as opened, patch('launcher.os.read',return_value=b''), patch('launcher.os.close') as closed:
   once()
   opened.assert_not_called()
   raw.drain()
   once()
   opened.assert_called_once()
   raw.until=0
   once()
   closed.assert_called_once_with(42)
if __name__=='__main__':unittest.main()
