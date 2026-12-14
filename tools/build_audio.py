#!/usr/bin/env python3
"""Render local, velocity-layered samples from Debian's GPL-2 TimGM6mb SoundFont."""
import ctypes as C, ctypes.util, pathlib, wave, shutil
ROOT=pathlib.Path(__file__).resolve().parents[1]; out=ROOT/'web'/'audio';out.mkdir(exist_ok=True)
f=C.CDLL(ctypes.util.find_library('fluidsynth')); P=C.c_void_p; I=C.c_int; S=C.c_char_p
for name,ret,args in [('new_fluid_settings',P,[]),('fluid_settings_setnum',I,[P,S,C.c_double]),('fluid_settings_setint',I,[P,S,I]),('new_fluid_synth',P,[P]),('fluid_synth_sfload',I,[P,S,I]),('fluid_synth_program_select',I,[P,I,I,I,I]),('fluid_synth_noteon',I,[P,I,I,I]),('fluid_synth_noteoff',I,[P,I,I]),('fluid_synth_all_sounds_off',I,[P,I]),('fluid_synth_write_s16',I,[P,I,P,I,I,P,I,I]),('delete_fluid_synth',None,[P]),('delete_fluid_settings',None,[P])]:
 fn=getattr(f,name);fn.restype=ret;fn.argtypes=args
settings=f.new_fluid_settings();f.fluid_settings_setnum(settings,b'synth.sample-rate',22050);f.fluid_settings_setnum(settings,b'synth.gain',0.7);f.fluid_settings_setint(settings,b'synth.reverb.active',0);f.fluid_settings_setint(settings,b'synth.chorus.active',0);synth=f.new_fluid_synth(settings)
font=ROOT/'assets'/'TimGM6mb.sf2';sf=f.fluid_synth_sfload(synth,str(font).encode(),1);assert sf>=0;assert f.fluid_synth_program_select(synth,0,sf,0,0)==0
# Generate two velocity layers; note releases are applied by the live playback envelope.
for pitch in range(21,109):
 for velocity in (55,100):
  f.fluid_synth_all_sounds_off(synth,0);f.fluid_synth_noteon(synth,0,pitch,velocity);length=22050*4;buf=(C.c_short*(length*2))();f.fluid_synth_write_s16(synth,length,buf,0,2,buf,1,2)
  # mono sum, avoid clipping; the bank's piano is naturally decaying
  mono=(C.c_short*length)(*((int(buf[i*2])+int(buf[i*2+1]))//2 for i in range(length)))
  with wave.open(str(out/f'{pitch}-{velocity}.wav'),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(22050);w.writeframes(bytes(mono))
f.delete_fluid_synth(synth);f.delete_fluid_settings(settings)
print('Rendered 176 sampled piano notes')
