(() => {
  'use strict';
  // Pitches are MIDI notes. Each row spans one bar of the 16-bar zither part.
  const qin = [
    [57,,,64,,69,72], [76,,,,74,72,69], [67,,64,,,,62], [64,,,,,,,55],
    [57,,,60,64,,67], [69,,,,72,,74], [76,,,79,,76,74], [72,,,,,,,64],
    [62,,,,,69,72], [74,,,76,72], [60,,,67,,,69], [67,,,,64,,60],
    [57,,64,67,69,,,72], [74,,76,,79,,,76], [74,,,72,69,,67], [69]
  ];
  const roots = [45,48,43,40,45,48,40,45,50,43,48,40,45,43,50,45];
  const xiao = new Map([
    [34,[76,5]], [40,[74,3]], [44,[72,3]], [48,[74,6]], [55,[69,6]],
    [66,[72,3]], [70,[74,6]], [77,[76,3]], [80,[79,5]], [86,[76,2]], [89,[74,5]],
    [112,[72,3]], [116,[67,4]], [120,[69,6]]
  ]);
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);

  window.createSound = function (onChange, onError) {
    let track = 'mist', volume = .55, playing = false, charging = false;
    let context, master, noise, reverb, stringWave, fluteWave;
    let band, local, localNode, fileName = '', session = 0;
    const update = () => onChange({ playing, track, fileName, volume });

    function prepare() {
      if (context) return;
      const ac = context = new (window.AudioContext || window.webkitAudioContext)();
      const rate = ac.sampleRate;
      master = ac.createGain();
      master.gain.value = volume;
      master.connect(ac.destination);
      const wave = partials => ac.createPeriodicWave(new Float32Array(partials.length), Float32Array.from(partials));
      stringWave = wave([0,1,.46,.19,.09,.08,.02,.035,.014]);
      fluteWave = wave([0,1,.19,.13,.032,.01]);
      noise = ac.createBuffer(1, rate, rate);
      const data = noise.getChannelData(0);
      for (let i=0; i<data.length; i++) data[i] = Math.random()*2-1;
      // Diffuse, gently darkened stereo reflections with a short pre-delay.
      reverb = ac.createBuffer(2, Math.ceil(rate*2.7), rate);
      for (let ch=0; ch<2; ch++) {
        const d = reverb.getChannelData(ch);
        let low = 0;
        for (let i=Math.floor(rate*.031); i<d.length; i++) {
          low += .29 * (Math.random()*2-1-low);
          d[i] = low * Math.pow(1-i/d.length,3);
        }
      }
    }

    function startBand() {
      const ac = context, bus = ac.createGain(), output = ac.createGain();
      const room = ac.createConvolver(), send = ac.createGain();
      room.buffer = reverb;
      send.gain.value = track === 'mist' ? .48 : .16;
      bus.connect(output);
      bus.connect(send).connect(room).connect(output);
      output.connect(master);
      const sources = new Set();
      let step = 0, next = ac.currentTime + .018;
      const period = track === 'mist' ? .414 : .165;

      // The same routing handles a pitched voice or filtered wind. All future
      // voices are cancellable, including notes already in the lookahead queue.
      function voice(type, t, from, to, level, attack, duration, pan=0, glide=.09, hold=null) {
        const gain = ac.createGain();
        let source, pitch, tail;
        if (type === 'air') {
          source = ac.createBufferSource();
          source.buffer = noise;
          source.loop = true;
          tail = ac.createBiquadFilter();
          tail.type = 'bandpass';
          tail.Q.value = 1.6;
          source.connect(tail);
          pitch = tail.frequency;
        } else {
          source = tail = ac.createOscillator();
          if (typeof type === 'string') source.type = type;
          else source.setPeriodicWave(type);
          pitch = source.frequency;
        }
        pitch.setValueAtTime(from,t);
        if (to !== from) pitch.exponentialRampToValueAtTime(to,t+glide);
        if (type === fluteWave) {
          for (let i=.28; i<duration; i+=.102)
            pitch.linearRampToValueAtTime(to*(1+.004*Math.cos((i-.28)*Math.PI/.102)),t+i);
        }
        gain.gain.setValueAtTime(0,t);
        gain.gain.linearRampToValueAtTime(level,t+attack);
        if (type === fluteWave)
          gain.gain.linearRampToValueAtTime(level*.78,t+duration*.76);
        if (!hold) gain.gain.exponentialRampToValueAtTime(.00001,t+duration);
        const destination = hold ? hold.bus : bus;
        tail.connect(gain);
        if (pan && ac.createStereoPanner) {
          const panner = ac.createStereoPanner();
          panner.pan.value = pan;
          gain.connect(panner).connect(destination);
        } else gain.connect(destination);
        sources.add(source);
        source.onended = () => sources.delete(source);
        if (type === 'air') source.start(t,Math.random());
        else source.start(t);
        if (hold) hold.sources.push(source);
        else source.stop(t+duration+.01);
      }

      function pluck(t,n,v,pan) {
        const f = hz(n), length = n<55 ? 6.6 : 3.8;
        voice(stringWave,t,f*1.014,f,v,.008,length,pan);
        voice('sine',t,f*3.018,f*3.006,v*.29,.003,.64,pan);
        voice('air',t,3400,1300,v*.55,.002,.12,pan);
      }
      function mist(s,t) {
        const bar = s>>3, pos = s%8;
        if (!pos) pluck(t,roots[bar],.145,-.27);
        if (!(s%16)) voice('air',t,320,970,.064,3.9,9,(bar%4 ? -.54 : .54),8);
        const n = qin[bar][pos];
        if (n) pluck(t+.026,n,pos%2 ? .106 : .145,.2+.13*Math.sin(bar));
        if (xiao.has(s)) {
          const [note, beats] = xiao.get(s), f = hz(note), len = beats*period;
          voice(fluteWave,t,f*.961,f,.077,.22,len,-.22,.16);
          voice('air',t,f*2,f*3,.039,.19,len,-.2,.4);
        }
      }
      function pulse(s,t) {
        const bass = [45,45,48,50,43,43,48,50][(s>>1)%8];
        const melody = [69,72,76,74,69,72,79,76][s%8];
        if (!(s%2)) voice('triangle',t,hz(bass),hz(bass),.194,.018,.52);
        if (!(s%4)) voice('sine',t,132,42,.36,.005,.4,0,.13);
        if (s%4===2) voice('air',t,7700,5600,.09,.002,.15,-.22);
        if (s%16!==15) {
          const f = hz(s%32===7 ? 81 : melody);
          voice('triangle',t,f,f,.105,.012,.42,s%2 ? -.32 : .32);
        }
      }
      // A held chord converges on detuned partials. The resulting slow beats
      // keep it moving even when the hand stays still past the charge point.
      let held;
      function charge(on) {
        if (!!held === on) return;
        const t = ac.currentTime;
        if (!on) {
          held.bus.gain.setTargetAtTime(0,t,.016);
          for (const s of held.sources) s.stop(t+.092);
          held = null;
          return;
        }
        held = {bus:ac.createGain(),sources:[]};
        held.bus.connect(bus);
        voice('air',t,230,2550,.13,1.06,0,0,.98,held);
        voice('triangle',t,82,220,.065,.8,0,0,1,held);
        voice('sine',t,165,439,.055,.95,0,-.55,1,held);
        voice('sine',t,246,442,.055,.95,0,.55,1,held);
        voice('sine',t,330,660,.032,1.1,0,.24,1.05,held);
      }
      function bell(t, fundamental, level, pan) {
        // Inharmonic bronze overtones decay faster than the fundamental.
        for (const [ratio,gain,seconds] of [[1,1,6],[1.006,.39,4.4],[2.01,.49,3.1],
          [2.71,.22,2.1],[4.18,.12,1.25],[5.43,.05,.65]]) {
          const f = fundamental*ratio;
          voice('sine',t,f*1.004,f,level*gain,.008,seconds,pan,.036);
        }
        voice('air',t,3800,1600,level*.63,.003,.19,pan);
      }
      function thunder(t, strength) {
        voice('air',t,6200,550,.24*strength,.005,.66,0,.18);
        voice('sine',t+.035,119,40,.175*strength,.045,1.36,0,.33);
        for (const [delay,pan] of [[.02,-.42],[.13,.54],[.31,-.22],[.52,.33]]) {
          const v = strength*(1-delay);
          voice('air',t+delay,350,79,.86*v,.068,2.55,pan,.65);
          voice('air',t+delay,1600,435,.17*v,.012,.59,pan,.18);
        }
      }
      function schedule() {
        const now = ac.currentTime;
        if (next<now) next = now+.01;
        while (next<now+1.2) {
          (track==='mist' ? mist : pulse)(step,next);
          next += period;
          step = (step+1)%128;
        }
      }
      schedule();
      const timer = setInterval(schedule,220);
      let lastCue = -1, lastBurst = -1, lastBell = -2;
      if (charging) charge(true);
      return {
        charge,
        effect(index) {
          const t = ac.currentTime;
          if (t-lastCue<.095) return;
          lastCue = t;
          const f = hz([81,84,79,88,86][index] || 81);
          voice('air',t,550,2500,.09,.05,.53,0,.3);
          voice('sine',t,f*.93,f,.097,.016,2.1,.25);
          voice('sine',t+.036,f*1.503,f*1.503,.043,.009,1.45,-.25);
        },
        burst(index,full) {
          charge(false);
          const t = ac.currentTime;
          if (t-lastBurst<.17) return;
          lastBurst = t;
          const strength = full ? 1 : .62;
          voice('air',t,360,4400,.16*strength,.072,.76,0,.28);
          if (index === 3) {
            thunder(t,strength);
          } else if (index === 2) {
            bell(t,164.81,.095*strength,-.08);
            bell(t+.092,246.94,.074*strength,.24);
          } else if (index === 4) {
            for (const [i,n] of [81,88,93].entries()) {
              const f = hz(n), start = t+i*.068;
              voice('sine',start,f*.74,f,.072*strength,.037,2.85,i*.64-.64,.066);
              voice('sine',start,f*1.98,f*2.015,.022*strength,.005,.9,.64-i*.64);
            }
          } else {
            const split = index === 1;
            const sequence = split ? [76,79,81,86,88,93] : [69,76,81,88];
            voice('sine',t,144,46,.158*strength,.04,.82,0,.25);
            sequence.forEach((n,i) => pluck(t+i*.047,n,.078*strength,
              split ? (i%2 ? .69 : -.69) : i*.38-.57));
          }
        },
        complete() {
          const t = ac.currentTime+.105;
          if (t-lastBell<1.25) return;
          lastBell = t;
          bell(t,220,.125,-.18);
          bell(t+.33,659.26,.085,.24);
          bell(t+.75,880,.061,-.12);
        },
        stop() {
          clearInterval(timer);
          output.gain.setTargetAtTime(0,ac.currentTime,.009);
          for (const s of sources) s.stop(ac.currentTime+.055);
          setTimeout(() => { output.disconnect(); room.disconnect(); bus.disconnect(); },80);
        }
      };
    }

    function halt() {
      session++;
      playing = false;
      if (band) { band.stop(); band = null; }
      if (local) local.pause();
      if (context) setTimeout(() => {
        if (!playing && context.state==='running') context.suspend().catch(() => {});
      },110);
    }
    function discardFile() {
      if (!local) return;
      local.onerror = null;
      local.pause();
      if (localNode) localNode.disconnect();
      localNode = null;
      URL.revokeObjectURL(local.src);
      local.removeAttribute('src');
      local.load();
      local = null;
      fileName = '';
    }
    function fail(message) {
      halt();
      update();
      onError(message);
    }
    async function play() {
      const token = ++session;
      playing = true;
      update();
      try {
        prepare();
        const resume = context.resume();
        if (track==='local') await Promise.all([resume,local.play()]);
        else {
          await resume;
          if (session===token) band = startBand();
        }
      } catch {
        if (session===token) fail('播放失败，请再次点击播放或换一首曲目');
      }
    }
    window.addEventListener('pagehide', e => {
      halt();
      if (!e.persisted) {
        discardFile();
        if (context) context.close().catch(() => {});
      } else update();
    });
    return {
      toggle() {
        if (!playing) return play();
        halt();
        update();
      },
      select(id) {
        if (id===track || !['mist','pulse','local'].includes(id)) return;
        if (id==='local' && !local) return onError('请先导入本地音乐');
        const resume = playing;
        halt();
        track = id;
        if (resume) return play();
        update();
      },
      load(file) {
        if (!file) return;
        try {
          prepare();
          halt();
          discardFile();
          local = new Audio();
          local.loop = true;
          local.onerror = () => {
            discardFile();
            if (track==='local') {
              track = 'mist';
              fail('无法读取此音频，请换用 MP3 或 WAV 文件');
            } else update();
          };
          local.src = URL.createObjectURL(file);
          localNode = context.createMediaElementSource(local);
          localNode.connect(master);
          fileName = file.name;
          track = 'local';
          return play();
        } catch {
          discardFile();
          track = 'mist';
          fail('导入失败，请检查音频文件和浏览器的播放权限');
        }
      },
      volume(v) {
        if (!Number.isFinite(+v)) return;
        volume = Math.min(1,Math.max(0,+v));
        if (master) master.gain.setTargetAtTime(volume,context.currentTime,.018);
        update();
      },
      cue(index) { if (band) band.effect(index); },
      charge(on) {
        charging = !!on;
        if (band) band.charge(charging);
      },
      burst(index=0,full=true) {
        charging = false;
        if (band) band.burst(index,full);
      },
      complete() { if (band) band.complete(); }
    };
  };
})();
