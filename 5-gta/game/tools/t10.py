import sys, time, json
sys.path.insert(0, 'tools')
from bot import Bot
b = Bot()
try:
    b.press_key('KeyF', 1.2)
    # map check
    b.press_key('KeyM', 0.7); b.shot('map_b.png'); b.press_key('KeyM', 0.4)
    # put player in a car
    b.ev("""() => { const g=window.__game, p=g.player; const v=g.vehicles.createVehicle({type:'muscle', x:-2.2, z:60, yaw:Math.PI, color:0xd93b4a, kind:'stolen'}); p.resetAt(-2.2,60,Math.PI); p.enterVehicle(v,{silent:true,skipEvents:true}); p.camInit=false; g.ui.hideBanner(); return 1; }""")
    rms_js = """() => new Promise(res => { const a=window.__game.audio; if(!a._an){ a._an=a.ctx.createAnalyser(); a._an.fftSize=2048; a.master.connect(a._an);} const an=a._an, buf=new Float32Array(an.fftSize); let peak=0,sum=0,n=0; const t0=performance.now(); const iv=setInterval(()=>{ an.getFloatTimeDomainData(buf); for(const v of buf){const x=Math.abs(v); if(x>peak)peak=x; sum+=x*x; n++;} if(performance.now()-t0>1500){clearInterval(iv); res({peak:+peak.toFixed(3), rms:+Math.sqrt(sum/n).toFixed(4), station:a.currentStation().name, step:a.stationStep});} },60); })"""
    b.press_key('KeyR', 1.0)
    print('calle:', b.ev(rms_js), b.ev("() => document.getElementById('radio-ticker').textContent"))
    b.shot('radio_calle.png')
    b.press_key('KeyR', 1.0)
    print('kbust:', b.ev(rms_js))
    time.sleep(3.0)
    print('kbust ticker:', b.ev("() => [document.getElementById('radio-station').textContent, document.getElementById('radio-ticker').textContent]"))
    b.shot('radio_kbust.png')
    b.press_key('KeyR', 0.8)
    print('mirage:', b.ev(rms_js))
    # horn
    b.pg.keyboard.down('KeyH'); time.sleep(0.5); b.pg.keyboard.up('KeyH')
    print('logs:'); b.dump_logs(15)
finally:
    b.close()
