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
        if (track==='local') {
          if (!localNode) {
            localNode = context.createMediaElementSource(local);
            localNode.connect(master);
          }
          await Promise.all([resume,local.play()]);
        }
        else {
          await resume;
          if (session===token) band = startBand();
        }
        return session === token;
      } catch {
        if (session===token) fail('播放失败，请再次点击播放或换一首曲目');
        return false;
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
      async load(file,{autoplay=true}={}) {
        if (!file) return false;
        try {
          halt();
          discardFile();
          local = new Audio();
          local.loop = true;
          local.preload = 'metadata';
          local.onerror = () => {
            discardFile();
            if (track==='local') {
              track = 'mist';
              fail('无法读取此音频，请选择浏览器支持的 MP3、M4A 或 WAV 文件');
            } else update();
          };
          local.src = URL.createObjectURL(file);
          fileName = file.name || '本地曲目';
          track = 'local';
          if (!autoplay) {
            update();
            return true;
          }
          return play();
        } catch {
          discardFile();
          track = 'mist';
          fail('导入失败，请检查音频文件和浏览器的播放权限');
          return false;
        }
      },
      startLocal() {
        if (track==='local'&&local&&!playing) return play();
      },
      forgetLocal() {
        if (track==='local') {
          halt();
          track='mist';
        }
        discardFile();
        update();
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

  // Files selected by the player remain in this browser's database.
  window.createLocalMusicStore = function () {
    let connection;
    function database() {
      if (connection) return connection;
      connection = new Promise((resolve,reject) => {
        const request = indexedDB.open('qingyuan-sword-array-music',1);
        request.onupgradeneeded = () => request.result.createObjectStore('settings');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('Music database is blocked'));
      });
      return connection;
    }
    async function transact(mode,operation) {
      const db = await database();
      return new Promise((resolve,reject) => {
        const transaction = db.transaction('settings',mode);
        const request = operation(transaction.objectStore('settings'));
        transaction.oncomplete = () => resolve(request.result ?? null);
        transaction.onabort = () => reject(transaction.error || request.error);
      });
    }
    return {
      read:() => transact('readonly',store => store.get('local')),
      save:file => transact('readwrite',store => store.put(file,'local')),
      clear:() => transact('readwrite',store => store.delete('local'))
    };
  };
})();

;
(() => {
  'use strict';
  const labels = ['五指张开', '双指剑诀', '紧握拳头', '三指擎空', '单指擎天'];
  const edges = [[0,1,2,3,4], [0,5,6,7,8], [9,10,11,12], [13,14,15,16],
                 [17,18,19,20], [5,9,13,17,0]];

  function timed(promise, ms, message) {
    let timer;
    const limit = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    });
    return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
  }

  /*
@mediapipe/hands 0.4.1675469240 · Google / The MediaPipe Authors
https://www.npmjs.com/package/@mediapipe/hands/v/0.4.1675469240
Copyright The Closure Library Authors.
SPDX-License-Identifier: Apache-2.0
Bundled for offline use with the full model and SIMD runtime.
Change to hands_solution_packed_assets.data: zero-filled the unused
lite model region, preserving the original loader offsets.

                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
*/

  const modelError = '无法启动本地手势模型，请使用新版浏览器并开启图形加速';
  let locate;
  async function loadLibrary() {
    if (locate) return locate;
    if (!window.DecompressionStream || !window.WebAssembly) throw new Error(modelError);
    const urls = Object.create(null);
    const lookup = name => {
      if (!urls[name]) throw new Error(modelError + ' (' + name + ')');
      return urls[name];
    };
    try {
      // 只在摄像头可用后加载并解压，逐个处理以限制内存峰值。
      const files = {"hands.js": ["722980d865c0bd97-0.bin"], "hands.binarypb": ["dbe46c98335228ae-0.bin"], "hand_landmark_full.tflite": ["c4e464cb49260adf-0.bin", "c4e464cb49260adf-1.bin", "c4e464cb49260adf-2.bin", "c4e464cb49260adf-3.bin", "c4e464cb49260adf-4.bin"], "hands_solution_packed_assets_loader.js": ["7eacea2efbd964d7-0.bin"], "hands_solution_packed_assets.data": ["504d27d770c2c00d-0.bin", "504d27d770c2c00d-1.bin", "504d27d770c2c00d-2.bin"], "hands_solution_simd_wasm_bin.js": ["347ca9e42ca900f6-0.bin"], "hands_solution_simd_wasm_bin.wasm": ["39098a7fd37d4c07-0.bin", "39098a7fd37d4c07-1.bin", "39098a7fd37d4c07-2.bin"]};
      for (const [name, asset] of Object.entries(files)) {
        const compressed = await readCompressed(asset);
        const stream = compressed.stream().pipeThrough(new DecompressionStream('gzip'));
        const type = name.endsWith('.js') ? 'text/javascript' :
          name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
        const blob = await new Response(stream, {headers: {'Content-Type': type}}).blob();
        urls[name] = URL.createObjectURL(blob);
      }
      const tag = document.createElement('script');
      tag.src = lookup('hands.js');
      try {
        await timed(new Promise((resolve, reject) => {
          tag.onload = resolve;
          tag.onerror = reject;
          document.head.append(tag);
        }), 8000, modelError);
      } finally { tag.remove(); }
      if (!window.Hands) throw new Error(modelError);
      return locate = lookup;
    } catch (e) {
      Object.values(urls).forEach(url => URL.revokeObjectURL(url));
      throw e;
    }
  }
  
  async function readCompressed(parts) {
    const blobs = await Promise.all(parts.map(async part => {
      const response = await fetch(new URL('assets/hands/' + part, document.baseURI), {
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) throw new Error(modelError);
      return response.blob();
    }));
    return new Blob(blobs);
  }



  // 以指节伸直程度、指尖离腕距离联合判定，允许手掌旋转。临界姿态留空。
  function classify(p, aspect, hand = {}) {
    const d = (i, j) => Math.hypot(p[i].x - p[j].x,
      (p[i].y - p[j].y) * aspect, ((p[i].z || 0) - (p[j].z || 0)) * .65);
    let mask = 0, uncertain = false;
    for (let i = 5, bit = 1; i <= 17; i += 4, bit *= 2) {
      const length = d(i,i+1) + d(i+1,i+2) + d(i+2,i+3);
      const straight = d(i,i+3) / length;
      const reach = (d(0,i+3) - d(0,i+1)) / length;
      if (straight > .86 && reach > .17) mask |= bit;
      else if (!(straight < .79 || reach < .07)) uncertain = true;
    }
    // 捏合允许食指弯曲。用掌宽作标尺，侧掌时用掌长避免分母过小。
    hand.gap = d(4,8) / Math.max(d(5,17), .7 * d(0,9), .001);
    hand.threeOpen = (mask & 14) === 14;
    if (uncertain) return -1;
    if (mask === 15) return 0;
    if (mask === 3) return 1;
    if (mask === 0) return 2;
    if (mask === 7 || (mask === 9 && d(4,17) > d(3,17) * 1.1 && d(4,5) > d(2,5) * .85)) return 3;
    if (mask === 1) return 4;
    return -1;
  }

  window.createGesture = function ({video, canvas, status, point, choose, pinch, error}) {
    const ctx = canvas.getContext('2d');
    let current = null, pendingCamera = null, engine = null;
    const release = stream => stream?.getTracks().forEach(track => track.stop());
    const clamp = n => Math.max(0, Math.min(1, n));

    function draw(p) {
      const w = video.videoWidth || 640, h = video.videoHeight || 480;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.clearRect(0, 0, w, h);
      if (!p) return;
      const size = Math.min(w, h) / 240;
      ctx.strokeStyle = 'rgba(145,255,226,.85)';
      ctx.lineWidth = size * 1.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (const indices of edges) {
        const first = p[indices[0]];
        ctx.moveTo(first.x * w, first.y * h);
        for (let j = 1; j < indices.length; j++) {
          const pt = p[indices[j]];
          ctx.lineTo(pt.x * w, pt.y * h);
        }
      }
      ctx.stroke();
      p.forEach((pt, i) => {
        const tip = i > 0 && i % 4 === 0;
        ctx.fillStyle = tip ? '#ffe6a8' : '#c6fff1';
        ctx.beginPath();
        ctx.arc(pt.x * w, pt.y * h, size * (tip ? 4 : 2.4), 0, 2 * Math.PI);
        ctx.fill();
      });
    }

    function finishPinch(s, action, now) {
      s.closedAt = s.openAt = s.foldedAt = null;
      if (!s.charging) return;
      s.charging = false;
      s.candidate = null;
      s.committed = -1;
      s.resumeAt = now + 460;
      pinch(action);
    }

    function handlePinch(s, now) {
      if (!pinch) return false;
      if (s.charging) {
        if (s.threeOpen) s.foldedAt = null;
        else s.foldedAt ??= now;
        if (s.gap > .53 && s.threeOpen) s.openAt ??= now;
        else s.openAt = null;
        // 迟滞区与短暂的确认窗口容纳抖动。握拳或收手不触发释放。
        if (s.openAt != null && now - s.openAt >= 60) {
          finishPinch(s, 'release', now);
          setLabel(s, '松指迸发');
        } else if (s.foldedAt != null && now - s.foldedAt >= 200) {
          finishPinch(s, 'cancel', now);
          setLabel(s, '掌心引导');
        }
        return true;
      }
      if (s.threeOpen && s.gap < (s.closedAt == null ? .33 : .41)) {
        s.candidate = null;
        s.closedAt ??= now;
        if (now - s.closedAt >= 155) {
          s.charging = true;
          setLabel(s, '捏合蓄力');
          pinch('start');
        }
        return true;
      }
      s.closedAt = null;
      return now < s.resumeAt;
    }

    function results(s, data) {
      if (s !== current || !s || document.hidden) return;
      const p = data.multiHandLandmarks?.[0], now = performance.now();
      draw(p);
      if (s.charging && (!p || s.missing) && now - s.seen >= 180) {
        finishPinch(s, 'cancel', now);
        setLabel(s, '等待手势');
      }
      s.missing = !p;
      if (!p) {
        s.closedAt = s.openAt = null;
        s.candidate = null;
        if (now - s.seen > 420) {
          s.committed = -1;
          setLabel(s, '等待手势');
        }
        return;
      }
      // 掌心控制方向，给取景框四周留出活动空间。大幅移动时缩短平滑时间。
      const center = axis => (p[0][axis] + p[5][axis] + p[9][axis] * 2 + p[17][axis]) / 5;
      const x = clamp(.5 + (.5 - center('x')) * 1.45);
      const y = clamp(.5 + (center('y') - .5) * 1.5);
      const delta = Math.hypot(x - s.x, y - s.y);
      const alpha = 1 - Math.exp(-(now - s.seen) / (delta > .08 ? 35 : 100));
      s.seen = now;
      s.x += (x - s.x) * alpha;
      s.y += (y - s.y) * alpha;
      point(s.x, s.y);

      const pose = classify(p, canvas.height / canvas.width, s);
      if (handlePinch(s, now)) return;
      if (s.candidate !== pose) {
        s.candidate = pose;
        s.since = now;
        s.count = 0;
      }
      if (pose < 0) {
        if (now - s.since > 320) {
          s.committed = -1;
          setLabel(s, '掌心引导');
        }
        return;
      }
      if (++s.count >= 3 && now - s.since >= 155 && pose !== s.committed) {
        s.committed = pose;
        setLabel(s, labels[pose]);
        choose(pose);
      }
    }

    function setLabel(s, label) {
      if (s.label !== label) status('active', s.label = label);
    }

    function stop() {
      const s = current;
      if (!s) return;
      current = null;
      cancelAnimationFrame(s.frame);
      finishPinch(s, 'cancel', performance.now());
      release(s.stream);
      video.pause();
      video.srcObject = null;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      status('off', '');
    }

    function fail(s, message) {
      if (current !== s) return;
      stop();
      error(message);
    }

    // 缓存成功初始化的模型，串行处理帧。旧会话的回调不能覆盖新会话。
    async function prepare(model) {
      const locateFile = await loadLibrary();
      const hands = model.api = new window.Hands({ locateFile });
      const options = { maxNumHands: 1, modelComplexity: 1,
        minDetectionConfidence: .68, minTrackingConfidence: .62 };
      // 若只有软件渲染，改由 TFLite CPU 推理，避免软件模拟 GPU 的高延迟。
      const gl = document.createElement('canvas').getContext('webgl2', {
        failIfMajorPerformanceCaveat: true
      });
      if (!gl) options.useCpuInference = true;
      else {
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        const renderer = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
        if (/SwiftShader|llvmpipe|Software Rasterizer|Microsoft Basic Render/i.test(renderer))
          options.useCpuInference = true;
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
      hands.setOptions(options);
      hands.onResults(data => results(model.owner, data));
      await timed(hands.initialize(), 30000, '手势模型加载超时，请重试');
    }

    function discard(model) {
      if (engine !== model) return;
      engine = model.owner = null;
      Promise.resolve().then(() => model.api?.close()).catch(() => {});
    }

    async function tick(s, time) {
      if (s !== current) return;
      if (!document.hidden && video.readyState >= 2 && time - s.lastFrame >= 40 &&
          video.currentTime !== s.lastTime) {
        s.lastTime = video.currentTime;
        s.lastFrame = time;
        const model = engine;
        model.owner = s;
        try {
          model.job = timed(model.api.send({ image: video }), 9000, '手势识别超时');
          await model.job;
        } catch (_) {
          discard(model);
          fail(s, '手势识别中断，请重新开启');
          return;
        } finally {
          model.owner = null;
        }
      }
      if (s === current && !document.hidden) s.frame = requestAnimationFrame(s.run);
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        error('浏览器无法访问摄像头，请使用支持摄像头的安全页面');
        return;
      }
      const s = current = { seen: -Infinity, lastTime: -1, lastFrame: -Infinity, x: 0, y: 0 };
      status('loading', '请求相机权限');
      try {
        if (!pendingCamera) {
          pendingCamera = navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false
          }).then(stream => {
            if (!current) release(stream);
            return stream;
          }).finally(() => { pendingCamera = null; });
        }
        const stream = await timed(pendingCamera, 35000, '等待相机授权超时，请重试');
        if (current !== s) return;
        s.stream = stream;
        stream.getVideoTracks()[0].onended = () => fail(s, '摄像头连接已断开');
        video.muted = video.playsInline = true;
        video.srcObject = stream;
        await timed(video.play(), 10000, '相机启动超时，请重试');
      } catch (e) {
        const hints = { NotAllowedError: '请允许浏览器使用摄像头后重试',
          NotFoundError: '未找到可用摄像头', NotReadableError: '摄像头正忙，请关闭占用它的应用' };
        fail(s, hints[e.name] || (e.name === 'Error' ? e.message : '摄像头启动失败，请重试'));
        return;
      }
      if (current !== s) return;
      status('loading', '加载手势模型');
      if (!engine) {
        engine = {};
        engine.job = prepare(engine);
      }
      const model = engine;
      try {
        await model.job;
      } catch (_) {
        discard(model);
        fail(s, modelError);
        return;
      }
      if (s !== current) return;
      s.run = time => tick(s, time);
      setLabel(s, '等待手势');
      if (!document.hidden) s.frame = requestAnimationFrame(s.run);
    }

    document.addEventListener('visibilitychange', () => {
      const s = current;
      if (!s?.run) return;
      cancelAnimationFrame(s.frame);
      if (document.hidden) {
        finishPinch(s, 'cancel', performance.now());
        s.candidate = null;
        s.committed = -1;
        setLabel(s, '等待手势');
      } else if (engine?.owner !== s) s.frame = requestAnimationFrame(s.run);
    });
    window.addEventListener('pagehide', stop);
    return { toggle: () => current ? stop() : start(), stop };
  };
})();

;
// All luminous surfaces are pre-rendered once, in the local coordinates of the object.
const Art = (() => {
  const tau = Math.PI * 2;
  const mint = ['#0edb96','#57ffbe','#b6ffe3','#eafff6','#026951','#062e36'];
  const sun = ['#f9962e','#ffcd59','#feeca6','#fff8dd','#a25b1d','#3c2122'];
  const ice = ['#1694fb','#67ceff','#b3eaff','#f0ffff','#124e89','#132b52'];
  function bitmap(width,height,paint){
    const image = document.createElement('canvas');
    image.width=width; image.height=height;
    const c=image.getContext('2d'); c.translate(width/2,height/2);
    paint(c);
    return image;
  }
  function path(c,d,fill,stroke,w=1){
    const shape=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(shape)}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(shape)}
  }
  function gradient(c,x1,y1,x2,y2,colors){
    const g=c.createLinearGradient(x1,y1,x2,y2);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function glow(color){
    return bitmap(160,160,c=>{
      const g=c.createRadialGradient(0,0,0,0,0,80);
      for(const [k,v] of [[0,'ff'],[.12,'cf'],[.3,'75'],[.6,'27'],[1,'00']])g.addColorStop(k,color+v);
      c.fillStyle=g;c.fillRect(-80,-80,160,160);
    });
  }
  function blade(p,hero){
    const [a,b,m,lit,deep,night]=p;
    const scale=hero?3:1;
    return bitmap(180*scale,480*scale,c=>{
      c.scale(scale,scale);
      const gold=gradient(c,-45,-126,48,-96,['#964614','#ffdc84','#fff9c4','#c47c2a','#ffea8c','#fff6bb','#ae6121']);
      const metal=gradient(c,-10,0,10,0,['#ffefaf','#a16222','#4f2a15','#dda449','#fff2b0','#b66e1b']);
      const body=hero?'M0 212 L-11 167 L-15 -54 L-19 -69 L-12 -97 L12 -97 L19 -69 L15 -54 L11 167Z':'M0 212 L-16 149 L-20 -87 L-14 -103 L14 -103 L20 -87 L16 149Z';
      const shine=gradient(c,0,-92,0,212,[deep,a,m,b,lit]);
      const sheen=gradient(c,0,-92,0,212,[night,deep,a,deep,b]);
      // Faceted translucent blade with a narrow ridge and luminous cutting edges.
      c.shadowColor=a; c.shadowBlur=scale*(hero?14:23);
      path(c,body,shine,lit,hero?1.7:4);
      c.shadowBlur=0;
      c.save();c.clip(new Path2D(body));
      path(c,'M0 212V-110H-26V-61Z',sheen);
      path(c,'M0 212L-14 167L-19 -65L-9 -58Z',m);
      path(c,'M0 212L11 142L18 -73L10 -60Z',lit);
      path(c,'M0 212L-3 -87H2Z',lit);
      path(c,'M0 197L-1 -110H3Z',hero?'#ffeb9e':lit);
      if(hero){
        for(let side of [-1,1]){
          c.save();c.scale(side,1);
          path(c,'M0 -21L11 -53L9 50L3 86L4 -9L1 2Z',deep+'bf');
          path(c,'M1 -56L11 -69L7 -42L7 7L4 28L4 -39L0 -28M1 70L7 48L5 74L1 86',null,'#fced9a',.9);
          path(c,'M13 -32L11 93L5 160L6 71Z',m+'c0');
          c.restore();
        }
        for(let i=0;i<6;i++){
          c.save();c.translate(0,-22+i*17);c.scale(.9-i*.055,.95);
          path(c,'M0 -6L4 0L0 6L-4 0Z',night,'#feeb9d',1);
          path(c,'M0 -3L1 0L0 3L-1 0Z',lit);
          c.restore();
        }
      }
      c.restore();
      path(c,body,null,lit,hero?1.15:3.6);
      // Wrapped grip, stepped bronze ferrules and split jade finial.
      path(c,'M-9 -174L-8 -121L8 -121L9 -174Z',night,gold,2);
      path(c,'M0 -179V-118',null,a,3);
      for(let y=-169;y<-121;y+=7){
        path(c,'M-8 '+y+'l8 5 8 -5',null,gold,hero?1.6:3);
      }
      for(let y of [-180,-175,-126,-121])path(c,'M-12 '+y+'h24v4h-24Z',metal,'#ffebbc',.8);
      path(c,'M0 -212Q6 -190 14 -187L9 -179L0 -175L-9 -179L-14 -187Q-6 -190 0 -212Z',gold,'#ffe0a1',1);
      path(c,'M0 -203L7 -187L0 -181L-7 -187Z',deep,night,1);
      path(c,'M0 -199L3 -187L0 -184L-3 -187Z',m);
      // Mirrored cloud-scroll quillons around an illuminated stone.
      for(let side of [-1,1]){
        c.save();c.scale(side*(hero?1:1.16),1);
        path(c,'M0 -125Q14 -120 32 -105Q42 -97 61 -105Q55 -90 38 -89Q28 -88 22 -93L14 -78L0 -54Z',gold,'#fff3b8',1.3);
        path(c,'M0 -118Q22 -103 37 -99L48 -99Q34 -90 20 -98L13 -85L0 -68Z',night);
        path(c,'M3 -113L18 -102L10 -92L6 -102Z',a);
        if(hero){
          path(c,'M8 -116Q24 -117 37 -107Q50 -96 65 -115Q60 -98 47 -99Q37 -100 28 -106L20 -99Z',gold,'#fff1bc',1);
          path(c,'M15 -97Q35 -84 48 -91Q41 -80 30 -81Q25 -76 23 -65Q11 -84 15 -97Z',gold,'#fff5bd',1);
          path(c,'M18 -92Q24 -86 36 -86Q25 -85 22 -76Z',deep);
          path(c,'M5 -112Q44 -91 53 -101M13 -115L34 -105',null,'#fff3ac',1.4);
          path(c,'M0 -91L19 -104L11 -65L0 -42',metal,'#ffdc78',1);
          path(c,'M0 -92L12 -95L6 -66L0 -55',night);
        }
        c.restore();
      }
      path(c,'M0 -124L17 -102L0 -68L-17 -102Z',gold,'#ffeb9e',1);
      path(c,'M0 -117L12 -102L0 -78L-12 -102Z',night,'#7d4723',1);
      c.shadowColor=b;c.shadowBlur=8*scale;
      path(c,'M0 -112L8 -101L0 -85L-8 -101Z',b,m,2);
      path(c,'M0 -111L-7 -101L0 -86Z',deep);
      path(c,'M0 -109L3 -101L0 -93L-3 -101Z',lit);
    });
  }
  function circle(c,r,color,w=1,lo=0,hi=tau){
    c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.arc(0,0,r,lo,hi);c.stroke();
  }
  function seal(p){
    const [,b,m]=p;
    return bitmap(1120,1120,c=>{
      c.scale(2.5,2.5);
      const gold='#ffd585',ivory='#fff1ba';
      // Concentric rings, radial engraving and eight rotating trigrams.
      for(const [r,a,w] of [[94,'68',.8],[97,'af',1],[135,'a6',1],[140,'90',.55],[144,'df',1.35],[168,'96',.8],[171,'e8',1.15],[177,'64',.8],[187,'5a',.7]]){
        circle(c,r,(r<140?b:gold)+a,w);
      }
      c.save();c.setLineDash([1,3]);circle(c,173.7,gold+'ad',2);c.restore();
      for(let i=0;i<8;i++){
        c.save();c.rotate(i*tau/8);
        circle(c,183,gold+'99',.8,.03,.23);
        circle(c,183,gold+'99',.8,.555,.755);
        for(let j=0;j<3;j++){
          const y=-162+j*5;
          c.fillStyle=ivory;
          if([7,3,5,1,0,4,2,6][i] & (1<<j))c.fillRect(-12,y,24,2.3);
          else{c.fillRect(-12,y,10,2.3); c.fillRect(2,y,10,2.3)}
        }
        path(c,'M0 -189L5 -182L0 -176L-5 -182Z',gold+'bc',ivory,.6);
        path(c,'M0 -144L7 -135L0 -128L-7 -135Z',null,gold,1);
        path(c,'M0 -142V-94M-5 -139L0 -121L5 -139',null,m+'93',.8);
        c.rotate(tau/16);
        path(c,'M-7 -156L0 -165L7 -156L0 -147Z',null,gold,.9);
        path(c,'M-3 -156L0 -159L3 -156L0 -153Z',gold);
        for(let j of [-1,1]){
          c.save();c.scale(j,1);
          path(c,'M11 -156Q26 -157 40 -152M14 -153Q24 -154 30 -152M13 -159Q26 -159 33 -157',null,gold+'bf',.8);c.restore();
        }
        c.restore();
      }
      for(let i=0;i<2;i++){
        c.beginPath();
        for(let j=0;j<=8;j++){
          const a=(i*.5+j)*tau/8;
          c.lineTo(Math.cos(a)*134,Math.sin(a)*134);
        }
        c.strokeStyle=m+'7a';c.lineWidth=.85;c.stroke();
      }
      for(let i=0;i<96;i++){
        c.rotate(tau/96);
        c.fillStyle=m+'9c'; c.fillRect(-.55,-117,1.1,i%3?4:8);
      }
    });
  }
  const palettes=[mint,sun,ice];
  const lights=palettes.map(p=>glow(p[0]));
  // Pre-filter thin gold lines for small projections. A single bilinear resize
  // from full resolution would make the engraving flicker while turning.
  function levels(img){
    const result=[img];
    while(img.height>90){
      const source=img;
      img=bitmap(Math.round(source.width/2),Math.round(source.height/2),ctx=>{
        const {width:w,height:h}=ctx.canvas;
        ctx.drawImage(source,-w/2,-h/2,w,h);
      });
      result.push(img);
    }
    return result;
  }
  const small=palettes.map(p=>levels(blade(p,false)));
  const large=palettes.map(p=>levels(blade(p,true)));
  const seals=palettes.map(p=>levels(seal(p)));
  return {palettes,lights,small,large,seals,white:glow('#edfff1'),gold:glow('#ffba4b')};
})();

;
// Original cultivation vignette. The jade vessel, leaves and engraved pool
// are static paintings. Only the joints, liquid and charged air are animated.
const paintBamboo = (() => {
  const { PI, cos, sin, min, max, floor } = Math, tau = PI * 2;
  const sat = x => max(0, min(x, 1));
  function ease(x) { x = sat(x); return x * x * (3 - 2 * x); }
  function tile(w, h, paint) {
    const img = document.createElement('canvas');
    img.width = w * 2; img.height = h * 2;
    const c = img.getContext('2d');
    c.scale(2,2); c.translate(w / 2,h / 2);
    paint(c);
    return img;
  }
  function shape(c, d, fill, stroke, width = 1) {
    const p = new Path2D(d);
    if (fill) { c.fillStyle = fill; c.fill(p); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(p); }
  }
  function stops(g, colors) {
    colors.forEach((color,i)=>g.addColorStop(i / (colors.length-1),color));
    return g;
  }
  function line(c,x,y,X,Y,...colors) {
    return stops(c.createLinearGradient(x,y,X,Y),colors);
  }
  function dot(c,x,y,w,h,color) {
    const p = new Path2D(); p.ellipse(x,y,w,h,0,0,tau); c.fillStyle=color; c.fill(p);
  }
  function halo(color) {
    return tile(90,90,c=>dot(c,0,0,45,45,
      stops(c.createRadialGradient(0,0,0,0,0,45),['#ffffeb',color+'c9',color+'5a',color+'1a',color+'00'])));
  }
  function vessel(c) {
    c.translate(0,25);
    const inlay = line(c,-44,-16,40,16,'#ad752c','#fff9bb','#bf7f2f','#ffed97','#ae6c21','#fff9d1');
    const rim = line(c,-21,0,21,0,'#87521a','#eed577','#fff8bf','#9e5c17','#e9b454','#fff3ac','#704420');
    const glass = 'M-16 -108C-10 -63 -14 -51 -33 -39C-64 -18 -54 26 -28 39Q0 53 28 39C54 26 64 -18 33 -39C14 -51 10 -63 16 -108Z';
    const body = stops(c.createRadialGradient(9,-9,3,0,-4,55),
      ['#ccffab','#68e999','#12ba87','#017662','#013f39','#0fb483','#a8ffcd']);
    c.shadowColor = '#0cf5aa'; c.shadowBlur = 22;
    shape(c,glass,'#017c5c','#cdfcdf',1.2); c.shadowBlur=0;
    c.save(); c.clip(new Path2D(glass));
    c.fillStyle=body; c.fillRect(-54,-109,108,158);
    shape(c,'M-25 -111H26V-39Q7 -25 -25 -39Z',
      line(c,-17,0,17,0,'#b8fff0','#0e6f66','#013a37','#22a572','#6bfabd','#156956','#efffd9'));
    shape(c,'M-51 4C-39 -38 14 -11 32 -42C24 -13 -30 -24 -51 4M-23 42Q26 14 50 -29Q41 21 -23 42','#9cfff32c');
    for (let i=0;i<90;i++) {
      dot(c,45*sin(i*82),40*cos(i*9.8),.35+i%4*.13,.5,'#d1ffb960');
    }
    c.restore();
    for (const sign of [-1,1]) {
      c.save(); c.scale(sign,1);
      // Petals carved into the shoulder and around the base.
      shape(c,'M0 -35Q22 -36 25 -46Q26 -36 38 -32C26 -34 21 -12 5 -17Q16 -22 10 -29L0 -27Z',
            '#075445',inlay,1.25);
      shape(c,'M10 -21Q17 -21 23 -36Q25 -28 10 -21M26 -22Q42 -32 43 -18Q38 -25 26 -22',inlay);
      shape(c,'M0 45Q19 23 49 11Q44 36 20 42Z','#08583f',inlay);
      shape(c,'M0 40Q15 31 19 16Q22 23 17 30Q28 18 38 16Q34 22 21 29Q34 25 34 28Q15 30 0 40',inlay);
      shape(c,'M6 -9C16 -20 30 -7 30 8C29 19 39 13 43 0M28 -8Q35 -6 37 -13M2 26Q9 18 21 15',
            null,inlay,.95);
      shape(c,'M17 -12Q33 -19 37 -10Q28 -7 17 -12M30 6Q30 -6 44 -10Q41 0 30 6M19 2Q22 7 29 10Q18 13 19 2',inlay);
      c.restore();
    }
    shape(c,'M0 30Q-4 17 -13 7Q-16 -2 0 -17Q16 -2 13 7Q4 17 0 30Z','#075747',inlay,1.4);
    shape(c,'M0 17Q-18 1 0 -10Q18 1 0 17',body,'#ffed9b',1.2);
    shape(c,'M0 -10V16M-2 6L-7 1M1 9L8 -1',null,'#fff3a9',.8);
    shape(c,'M-21 40Q0 36 21 40L23 46Q0 50 -23 46Z',rim,'#ffe5ab',.9);
    for (const y of [-96,-66,-60]) {
      shape(c,'M-16 '+y+'q16 -3 32 0l1 3q-17 -3 -34 0Z',rim,'#ebd281',.75);
    }
    shape(c,'M-19 -110H19V-101Q0 -105 -19 -101Z',rim,'#f9f0af',1);
    dot(c,0,-110,19,5.3,rim); dot(c,0,-110,14.5,3.5,'#032227'); dot(c,-1,-111,11,1.7,'#31cd91');
    shape(c,'M8 -97Q6 -82 8 -69Q12 -74 10 -97M17 -38Q46 -30 47 -5Q37 -27 17 -38M-48 -16Q-47 17 -23 37Q-53 23 -48 -16',
          '#d2ffddad');
    dot(c,35,-23,3.8,2.1,'#ffffffc2'); dot(c,32,-18,1.1,1.1,'white');
  }
  function leaf(c,gold) {
    c.translate(-43,0);
    const edge=gold?'#ffe28b':'#94ffce';
    const light=gold?'#fff1a0':'#aeffaa';
    const base=gold?'#9a5626':'#005a47';
    const mid=gold?'#f0a932':'#1fc482';
    shape(c,'M0 0Q32 -22 82 9Q32 -4 0 0',line(c,0,0,82,9,base,mid,light),edge,.7);
    shape(c,'M0 0Q24 -6 82 9Q50 16 0 0',line(c,0,0,76,0,base,base,mid),edge,.45);
    shape(c,'M3 0Q30 -4 66 6',null,edge,.75);
  }
  function shaft(c,gold) {
    const band=gold?['#ffd35f','#97571a','#e19924','#ffea77','#ffffd0','#b46819','#ffe292']
                   :['#80ffb9','#035249','#0b9b64','#5be393','#cdfdb4','#179277','#74ffaf'];
    const surface=line(c,-10,0,10,0,...band);
    shape(c,'M-10 -34Q-7 -8 -10 34H10Q7 0 10 -34Z',surface,band[0],.85);
    shape(c,'M-10 -34Q0 -37 10 -34L12 -30Q0 -27 -12 -30Z',surface,'#efffb5',.9);
    shape(c,'M-10 -27Q-1 -24 10 -27M-6 -22L-7 28',null,band[1],.8);
    shape(c,'M-9 -32Q-1 -31 12 -32',null,'#fffeca',1.5);
  }
  function pool(c) {
    c.scale(1,.215);
    for(const r of [76,85,143,149,211,218,248]){
      c.beginPath(); c.arc(0,0,r,0,tau);
      c.strokeStyle = r%2 ? '#ffdf92b8' : '#9bffcee5';
      c.lineWidth=r===143?3.2:1.6; c.stroke();
    }
    for (let i=0;i<24;i++){
      c.rotate(tau/24);
      shape(c,'M0 -148Q-28 -167 0 -211Q28 -167 0 -148','#0ad3a020','#8decc7aa',1.8);
      shape(c,'M0 -160L-4 -174L0 -194L4 -174Z','#acffcebe');
      shape(c,'M0 -218L-8 -233L0 -247L8 -233Z',i%3?'#ffe8a33a':'#fff1a3','#ffe395',1.1);
    }
  }
  let ink;
  function palettes() {
    return { jar: tile(130,194,vessel), base: tile(508,116,pool),
      foliage: [false,true].map(g=>tile(92,34,c=>leaf(c,g))),
      poles: [false,true].map(g=>tile(26,76,c=>shaft(c,g))),
      mist: halo('#30f9ab'), light: halo('#ffb638') };
  }
  return function paintBamboo(c,t,progress,finished=0) {
    ink ||= palettes();
    c.save();
    const g=sat(progress), gild=ease((g-.44)*1.95), baseAlpha=c.globalAlpha;
    c.lineCap='round';
    const alpha = a=>c.globalAlpha=baseAlpha*sat(a);
    const glow = (x,y,w,h,a,hot=false)=>{
      alpha(a); c.drawImage(hot?ink.light:ink.mist,x-w/2,y-h/2,w,h);
    };
    const spark = (x,y,s,a,hot)=>{
      glow(x,y,s,s,a,hot); glow(x,y,1.5*s,.052*s,a); glow(x,y,.05*s,1.2*s,a);
    };
    c.globalCompositeOperation='lighter';
    glow(0,224,564,117,.45,gild>.58); glow(0,218,270,35,.7);
    alpha(.9); c.drawImage(ink.base,-254,166,508,116);
    for(let i=0;i<10;i++){
      const a=i*tau/10+t*.22;
      spark(cos(a)*217,224+sin(a)*47,14+sin(t+i)*6,.92,i%2);
    }
    glow(0,70,384,469,.16);
    glow(0,-55,420,550,gild*.23,true);

    // The bottle pivots about its rounded lower chamber. Locate the dripping
    // rim in world coordinates so motion never separates it from the fluid.
    const tilt=2.08+g*.32+.055*cos(t*1.3);
    const bx=-152-g*57, by=-169+sin(t*1.55)*7;
    const lipX=bx+110*sin(tilt), lipY=by-110*cos(tilt);
    const jarAlpha=1-ease(finished*2);
    glow(bx,by,281,253,.37*jarAlpha);
    for (let i=0;i<32;i++){
      const p=(i*.398+t*.22)%1;
      const a=i*25.8+t*.5;
      glow(bx+(59+106*p)*cos(a),by+(58+75*p)*sin(a),7,7,jarAlpha*sin(p*PI),i%4===0);
    }
    c.save(); c.translate(bx,by); c.rotate(tilt);
    c.globalCompositeOperation='source-over'; alpha(jarAlpha);
    c.drawImage(ink.jar,-65,-122,130,194); c.restore();
    glow(lipX,lipY,44,44,jarAlpha*.77);
    const fall=(p,s)=>[lipX+(p*15+s)*sin(PI*p)+(-10-lipX)*p,lipY+(218-lipY)*p*p];
    if(g>.01){
      for(let j=-1;j<=1;j++){
        const stream=new Path2D();
        for(let i=0;i<=24;i++)stream.lineTo(...fall(i/24,j*3+3*sin(t*4+i*.53)));
        alpha((j?.27:.67)*jarAlpha*sat(g*9)); c.lineWidth=j?1:2;
        c.strokeStyle='#92ffd5'; c.stroke(stream);
      }
    }
    for(let i=0;i<9;i++){
      const p=(t*1.25+i*.331)%1;
      const [x,y]=fall(p,i?sin(i*69)*11:0);
      const a=jarAlpha*(i?sat(g*5)*.77:1);
      glow(x,y,24,34,a);
      alpha(a); dot(c,x,y,i?1.45:3,i?2:4.7,'#bcffe2');
    }

    function branch(j,side,extent,density,hue) {
      c.save(); c.scale(side*extent,extent); c.rotate(.047*sin(t*1.3+j));
      alpha(density); shape(c,'M0 0Q48 -29 111 -30M36 -18Q45 -42 80 -51M71 -27Q94 -17 120 -17',
        null,hue>.6?'#f3c974':'#a3e8ac',1.9);
      const leaves=[[25,-13,-1.35,.87],[40,-22,-1,.97],[51,-35,-.74,.85],
        [71,-48,-.36,.93],[54,-22,.9,.91],[77,-27,.44,1.12],
        [98,-18,.75,1.12],[105,-30,-.16,1.06],[111,-28,.21,1.17]];
      for(let i=0;i<leaves.length;i++){
        const [x,y,a,k]=leaves[i];
        c.save(); c.translate(x,y); c.rotate(a+.085*sin(t*1.8+i+j)); c.scale(k,k);
        const gold=ease((hue-i*.025)*1.36);
        if(gold<1){alpha(density); c.drawImage(ink.foliage[0],-3,-17,92,34)}
        if(gold>0){alpha(density*gold);c.drawImage(ink.foliage[1],-3,-17,92,34)}
        c.restore();
      }
      c.restore();
    }
    function bamboo(side,angle,height,scale) {
      c.save(); c.translate(side*14,221); c.rotate(angle+.014*sin(t+side*3)); c.scale(scale,scale);
      const density=side?.81:1;
      for(let j=0;j<7;j++){
        const p=sat(height-j);
        if (!p) break;
        const hue=sat(gild*1.35-j*.055);
        const width=1-j*.055;
        c.globalCompositeOperation='source-over';
        const y=-j*65-p*65;
        alpha(density); c.drawImage(ink.poles[0],-13*width,y-4*p,26*width,76*p);
        if(hue>0){alpha(density*hue);c.drawImage(ink.poles[1],-13*width,y-4*p,26*width,76*p)}
        c.save(); c.translate(0,y);
        const direction=side||((j%2===0)?1:-1);
        if(p>.17&&(!side||j%2===1)){
          const spread=side?.81:.94;
          branch(j+side,direction,ease((p-.17)/.83)*(spread+.12*sin(j*3+2)),density,hue);
        }
        c.restore();
        c.globalCompositeOperation='lighter'; glow(1,y,49,20,.49*p,hue>.65);
      }
      c.translate(0,-height*65);
      c.globalCompositeOperation='source-over';
      for(let j=-1;j<2;j++){
        c.save(); c.rotate(-1.36+.41*j); c.scale(j?.75:1,1);
        alpha(1); c.drawImage(ink.foliage[0],-3,-17,92,34);
        alpha(gild); c.drawImage(ink.foliage[1],-3,-17,92,34); c.restore();
      }
      c.restore();
    }
    bamboo(-1,-.5,1.92+g*2.07,.75);
    bamboo(1,.54,2.22+g*2.39,.8);
    bamboo(0,.092,3.25+g*2.96,1);
    // Thin forked arcs are rooted at the nodes of the golden bamboo.
    const charge=sat((g-.52)*2.2);
    if(charge>0){
      c.save(); c.translate(0,221); c.rotate(.092);
      for(let j=0;j<5;j++){
        const f=j%2?1:-1, tick=floor(t*10)+j*33;
        const a=charge*(.62+.31*sin(t*6+j));
        const arc=new Path2D();
        for(let i=0;i<=24;i++){
          const p=i/24, jitter=sin(tick*19+i*67.3)*9;
          arc.lineTo(sin(PI*p)*(82+39*sin(j+j*t*.34)+jitter)*f,-65*(j+p)+sin(i*tick)*7);
        }
        c.strokeStyle='#ffb319'; alpha(a*.19); c.lineWidth=7; c.stroke(arc);
        c.strokeStyle='#fff3b4'; alpha(a);c.lineWidth=1.55;c.stroke(arc);
        spark(0,-65*(j+1),46,a,true);
      }
      c.restore();
    }
    for(let i=0;i<66;i++){
      const p=(t*(.085+.03*cos(i))+i*.733)%1;
      const x=(206-105*p)*cos(i*4+t*.45)+48*sin(t*.77+i*7);
      const y=230-p*(314+g*184);
      const size=(i%6===0?14:6)+3*sin(t*3+i);
      glow(x,y,size,size,sin(p*PI)*.96,i%2===1||gild>.68);
    }
    spark(-10,221,69,.89,g>.63);
    glow(0,222,529,6,.89,g>.63);
    if(finished>0)glow(0,12,220+finished*546,690,.66*sin(PI*finished),true);
    c.restore();
  };
})();

;
// In the plane of the spell. All points in these effects are local to the focus.
function makeMagic(C, image, circle, glint, reduced){
  const {sin,cos,PI,min,max}=Math, tau=2*PI;
  const green=Art.lights[0],gold=Art.gold,blue=Art.lights[2];
  const violet=document.createElement('canvas');
  violet.width=violet.height=160;
  const m=violet.getContext('2d'),g=m.createRadialGradient(80,80,0,80,80,80);
  g.addColorStop(0,'#ffbcff');g.addColorStop(.24,'#ad49efcc');g.addColorStop(1,'#4000ac00');
  m.fillStyle=g;m.fillRect(0,0,160,160);
  const sparks=new Map();
  const prn=i=>{const n=sin(i*124.81)*514.3;return n-Math.floor(n)};
  const stroke=(col,width,alpha)=>{
    C.globalAlpha=min(1,max(0,alpha));C.lineWidth=width;C.strokeStyle=col;C.stroke();
  };
  // Lightning follows the same channel for several frames. Forks start on its actual path.
  function arc(x0,y0,x1,y1,t,alpha,seed=0,fork=true){
    if(alpha<.015)return;
    const tick=Math.floor(t*(reduced.matches?1.4:7)),key=tick*199+seed*13;
    const dx=x1-x0,dy=y1-y0,d=Math.hypot(dx,dy);
    if(d<1)return;
    const n=fork?29:11;
    let last=0;
    C.beginPath();C.moveTo(x0,y0);
    const sub=[];
    for(let j=1;j<=n;j++){
      const a=j/n;
      const z=sin(a*PI)*min(40,d*.17)*(prn(key+j)-.5+.42*sin(14*a+key));
      const u=x0+dx*a-dy*z/d,v=y0+dy*a+dx*z/d;
      C.lineTo(u,v);
      if(fork&&(j===9||j===17)){
        const r=(z>=last?1:-1)*.24;
        sub.push([u,v,u+dx*.19-dy*r,v+dy*.19+dx*r]);
      }
      last=z;
    }
    stroke('#ffab31',fork?11:4,alpha*.12);
    stroke('#ffac22',fork?3.5:1.8,alpha*.51);
    stroke('#ffefba',fork?1.38:.84,alpha*.96);
    for(const [x,y,X,Y] of sub)arc(x,y,X,Y,t,alpha*.62,seed+3,false);
  }
  function thunder(t,q,blast,fade){
    C.save();C.globalCompositeOperation='lighter';
    const energy=.38+q*.62+blast*.77;
    const extent=360+blast*420;
    image(gold,0,-157,350,145,fade*(.31+q*.5));
    for(let i=0;i<7;i++){
      const dir=i%2?1:-1,a=t*(.6+.11*i)+i*2.5;
      const px=dir*(i*34+24+sin(a)*34);
      const py=-extent*cos(.45*i+.23);
      const intensity=(.62+.38*sin(t*3.1+i*2.4)) * energy*fade;
      arc(0,-156,px,py,t,intensity,i);
      image(gold,px,py,64,64,intensity);
    }
    if(blast>.01){
      for(let i=-1;i<2;i++)arc(0,-132,i*362,-682,t,blast*1.55,i+32);
      image(Art.white,0,-300,24,523,.51*blast);
      image(gold,0,0,600,700,.37*blast);
    }
    for(let i=0;i<3;i++){
      const a=i*tau/3+t;
      glint(228*cos(a),-202+54*sin(a),43,gold,.65+q*.25);
    }
    C.restore();
  }
  // Spatial cage in three planes. Its bronze threads rotate out of phase and
  // converge on the seal instead of detonating outwards.
  function net(t,q,blast,full,fade){
    C.save();C.globalCompositeOperation='lighter';
    const R=(full?261:240)*(1-.61*q-.14*blast);
    const n=full?24:12;
    for(let j=0;j<3;j++){
      C.save();C.rotate(j*PI/3+t*.105);
      const tilt=.41+.12*sin(t*.4+j),a0=t*(j===1?-.69:.63)+j*2;
      circle(R,R*tilt,0,'#ffc566',.7*fade,1.15);
      circle(R+5,R*tilt+5,0,'#ffd480',.31*fade,.7);
      for(let i=0;i<n;i++){
        const a=a0+i*tau/n, b=a+PI*(.72+.12*sin(t*.9+j));
        const ax=R*cos(a),ay=R*tilt*sin(a);
        C.beginPath();C.moveTo(ax,ay);
        C.quadraticCurveTo(-R*.12*sin(a),R*.12*cos(b),R*cos(b),R*tilt*sin(b));
        stroke('#ffcc73',.86+q*.6,(.18+.4*q+.19*cos(a)*cos(a)+blast)*fade);
        image(gold,ax,ay,13,13,.86*fade);
      }
      C.restore();
    }
    C.restore();
  }
  // Project a wireframe half-sphere onto the protective field.
  function shield(t,q,impact,fade){
    C.save();C.globalCompositeOperation='lighter';
    const R=227+q*52+impact*24;
    const alpha=(.45+q*.38+impact*.34)*fade;
    const glow=C.createRadialGradient(0,0,0,0,0,R);
    glow.addColorStop(0,'#10105000');glow.addColorStop(.68,'#0059b82d');
    glow.addColorStop(.96,'#2d89ea66');glow.addColorStop(1,'#65daffb0');
    C.fillStyle=glow;C.globalAlpha=min(1,alpha);C.beginPath();C.arc(0,0,R,0,tau);C.fill();
    circle(R,R,0,'#99edff',alpha,2);
    C.rotate(.42);C.beginPath();
    const turn=t*.33;
    for(let j=0;j<12;j++){
      const a=j*PI/12+turn;
      C.moveTo(R*sin(a),0);C.ellipse(0,0,Math.abs(R*sin(a)),R,0,0,tau);
    }
    for(let i=-7;i<=7;i++){
      const a=i*PI/16;C.moveTo(-cos(a)*R,sin(a)*R);C.lineTo(cos(a)*R,sin(a)*R);
    }
    stroke('#98e5ff',1,.21*alpha);
    for(let i=0;i<6;i++){
      const a=t*.47+i*tau/6;
      glint(R*cos(a),R*sin(a),45,blue,alpha);
    }
    C.restore();
  }
  function talisman(x,y,t,active,selected=false){
    C.save();C.translate(x,y);C.globalCompositeOperation='source-over';
    C.fillStyle=active?'#074941':'#152329';C.globalAlpha=.93;
    C.beginPath();C.arc(0,0,39,0,tau);C.fill();
    C.globalCompositeOperation='lighter';
    const hue=active?'#8fffde':'#ffd78a',shine=active?green:gold;
    image(shine,0,0,142,142,.32);
    circle(39,39,0,hue,.84,1.35);
    circle(34,34,0,hue,.5,.93);
    const s=(t*.68)%1;
    if(!active)circle(42+23*s,42+23*s,0,hue,(1-s)*.73,1.6);
    for(let i=0;i<4;i++)circle(46,46,0,hue,.91,2,t+i*PI/2,t+i*PI/2+.42);
    C.rotate(PI/4);C.globalAlpha=.7;C.strokeStyle=hue;C.lineWidth=1.5;
    C.strokeRect(-19,-19,38,38);
    C.rotate(-PI/4);
    C.beginPath();C.moveTo(0,-20);C.lineTo(8,1);C.lineTo(0,20);C.lineTo(-8,1);C.closePath();
    C.fillStyle=hue;C.globalAlpha=.85;C.fill();
    if(selected||active)glint(0,0,active?45:27,shine);
    C.restore();
  }
  function miasma(x,y,r,t,amount=1){
    C.save();C.translate(x,y);C.scale(r/100,r/100);
    C.globalCompositeOperation='source-over';
    const v=C.createRadialGradient(0,0,12,0,0,125);
    v.addColorStop(0,'#100526');v.addColorStop(.54,'#2b0e44e0');v.addColorStop(1,'#1b032b00');
    C.globalAlpha=amount;C.fillStyle=v;C.fillRect(-130,-130,260,260);
    C.globalCompositeOperation='lighter';
    image(violet,0,0,180,180,.48*amount);
    for(let i=0;i<26;i++){
      const a=i*2.4+t*(i%3===0?-.9:.77),r=54+18*sin(i*80+t);
      const X=cos(a)*r,Y=sin(a)*r;
      image(violet,X,Y,96,34,.34*amount,a+.87);
      C.beginPath();C.moveTo(X,Y);
      C.quadraticCurveTo(-Y*1.93,X*1.93,-X*.71,-Y*.71);
      stroke('#d179ff',.6+prn(i)*2,.41*amount);
    }
    image(violet,0,0,110,110,amount);
    glint(0,0,45,violet,amount);
    C.restore();
  }
  function leaves(t,w,h,blow){
    C.save();
    for(let i=0;i<26;i++){
      const z=prn(i+55),u=prn(i*9),a=t*(.4+z*.37)+i*14;
      let x=((u+t*(.016+z*.008))%1)*w+sin(a)*40;
      let y=((z+t*(.03+u*.023))%1)*h;
      x+=(x-w/2)*.33*blow;y+=(y-h*.4)*.36*blow;
      C.save();C.translate(x,y);C.rotate(.6+1.4*cos(a));
      C.scale(.35+.77*z,sin(a*2.7)*(.5+.8*z));
      C.globalAlpha=.21+.34*z;
      C.fillStyle=i%5?'#61b6a0':'#ebbf6b';
      C.beginPath();C.moveTo(-14,0);C.quadraticCurveTo(-2,-7,16,0);C.quadraticCurveTo(-1,2,-14,0);C.fill();
      C.restore();
    }
    C.restore();
  }
  return {arc,thunder,net,shield,talisman,miasma,violet,leaves};
}

;
// Five original exercises. A hand, a pointer and the keyboard all feed the same state.
function createTrial({scene,sound,select,reset,caption,restore,toast}){
  const $=id=>document.getElementById(id);
  const chapters=[
    // free-play effect index, title, margin inscription, success
    [0,'催生金雷竹','小瓶灵液','金雷竹大成，七十二口本命飞剑出世'],
    [1,'剑影分光','青元剑诀','三道剑影已经相连'],
    [4,'护体剑盾','凝芒护体','剑盾已挡下三道魔气'],
    [3,'辟邪神雷','金雷破魔','魔气消散，庚精现世'],
    [2,'大庚剑阵','庚精入剑','金丝合围，剑阵已成']
  ];
  const {PI,cos,sin,max,min}=Math, tau=2*PI;
  const clamp=n=>max(0,min(1,n));
  const names=['养竹','分光','御盾','引雷','合阵'];
  const nodes=[[-211,92],[0,-165],[211,92]];
  const clouds=[[-212,47],[210,-33]];
  const attacks=[-.66,PI+.56,PI/2-.58];
  const vict=$('victory');
  let page=-1,passed=false,elapsed=0,winTime=0,growth=0,down=false;
  let hits=[],count=0,flight=0,impact=0,blast=-1,flash=0,selected=-1;
  let px=0,py=0,hand=false,fault='',expires=0,holdingTime=0,lastTask='',lastTip='',previous=0;
  const particles=Array.from({length:70},(_,i)=>[sin(i*17)*28,cos(i*31)*27,i*2.41]);
  let unlocked=false;
  try{unlocked=localStorage.getItem('qingyuan.full.v1')==='1'}catch{}
  scene.full=unlocked;
  function text(){
    let task,tip='',p=0;
    const act=hand?'捏合':'长按';
    const hold=hand?'拇指与食指捏合，其余三指伸直':'可按住画面任意处或空格键';
    const ready=growth>=1;
    if(passed){
      task=chapters[page][3];tip=page===4?'七十二剑全阵已解锁':'即将进入下一关';p=1;
    }else if(page===0){
      task=ready?'松开，让金雷竹化为飞剑':act+'催动小瓶，滴下灵液';
      tip=hold;p=growth;
    }else if(page===1||page===4&&count<3){
      task=(page===1?'引剑影穿过三枚金印':'收集三枚庚精，布下剑阵')+'　'+count+' / 3';
      tip=hand?'移动掌心，让剑光触碰金印':'移过或点亮金印，也可按 1、2、3';p=count/(page===1?3:4);
    }else if(page===2){
      task=(down?'维持剑盾':'持续'+act+'撑起剑盾')+'　'+count+' / 3';
      tip=down?'挡下三道魔气后即可松开':hold;p=count/3;
    }else if(page===3){
      task=(ready?'松开引雷，驱散魔气':act+'蓄满金环，松开引雷')+'　'+count+' / 2';
      tip=hand?'移动掌心可选中魔气':'自动锁定最近的魔气，逐团驱散';p=(count+growth)/2;
    }else{
      task=ready?'松开，金丝合围':act+'收拢金丝，封住阵眼';
      tip='三十六口飞剑已入阵';p=.75+growth*.25;
    }
    if(expires>elapsed&&!passed)tip=fault;
    if(task!==lastTask)$('task').textContent=lastTask=task;
    if(tip!==lastTip)$('advice').textContent=lastTip=tip;
    $('progress').style.transform='scaleX('+clamp(p)+')';
    $('progress').classList.toggle('ready',ready||passed);
  }
  function enter(n){
    reset();
    page=n;passed=down=false;hits=[];growth=elapsed=winTime=flight=impact=flash=expires=count=0;
    selected=blast=-1;px=0;py=65;holdingTime=0;
    const [mode,title,sub]=chapters[n];
    scene.full=false;
    select(mode,'trial');scene.center();
    caption(title,sub,'壹贰叁肆伍'[n]+'关');
    $('steps').innerHTML=names.map((name,i)=>'<span class="'+(i===n?'now':i<n?'lit':'')+'">'+name+'</span>').join('');
    text();
  }
  function layout(active){
    document.body.classList.toggle('trial',active);
    $('lesson').hidden=$('leave').hidden=!active;
    for(const id of ['forms','enter','auto','hint','clean','guide'])$(id).hidden=active;
  }
  function start(mode){
    previous=mode;layout(true);enter(0);
  }
  function quit(claim=false){
    reset();
    if(vict.open)vict.close();
    layout(false);
    page=-1;down=false;
    scene.full=unlocked;scene.center();restore(claim?2:previous);
  }
  function win(){
    passed=true;winTime=0;down=false;sound.charge(false);
    if(page===4){
      unlocked=true;scene.full=true;
      try{localStorage.setItem('qingyuan.full.v1','1')}catch{}
      sound.complete();
    }else sound.cue(chapters[page][0]);
    text();
  }
  function picking(){
    return !passed&&(page===1||page===4&&count<3);
  }
  function collect(i){
    if(!picking()||hits[i])return;
    hits[i]=true;count++;impact=1;
    if(count===3&&page===1)win();
    else {sound.cue(i);text()}
  }
  function point(x,y){
    if(page<0||passed)return;
    px=x;py=y;
    if(picking())nodes.forEach(([a,b],i)=>{
      if(Math.hypot(x-a,y-b)<55)collect(i);
    });
  }
  function closest(){
    let index=-1,best=Infinity;
    clouds.forEach(([a,b],i)=>{
      const d=Math.hypot(px-a,py-b);
      if(d<best&&!hits[i]){best=d;index=i}
    });
    return index;
  }
  function press(){
    if(page<0)return true;
    if(passed||picking()||flash>.14)return false;
    down=true;expires=0;
    holdingTime=performance.now();
    return true;
  }
  function release(cancel){
    if(page<0)return true;
    if(!down)return false;
    if(!cancel)fill();
    down=false;
    if(cancel||page===2||passed){growth=0;return false}
    if(growth<1){
      fault='还差一点，保持到进度条亮起再松开';expires=elapsed+1.55;
      growth=0;text();return false;
    }
    if(page===3){
      blast=closest();hits[blast]=true;count++;flash=1;growth=0;
      if(count===2)win();
    }else win();
    text();return true;
  }
  function fill(){
    const duration=page===0?2200:page===4?1700:1075;
    growth=clamp((performance.now()-holdingTime)/duration);
  }
  function update(dt){
    elapsed+=dt;
    flash=max(0,flash-dt*1.75);impact=max(0,impact-dt*1.93);
    if(passed){
      winTime+=dt;
      if(winTime>(page===0?2.95:page===4?2.35:1.75)){
        if(page===4){if(!vict.open)vict.showModal()}
        else enter(page+1);
      }
      return;
    }
    if(page===2){
      flight+=dt*.78;
      if(flight>=1){
        flight=0;
        if(down){impact=1;sound.cue(4);if(++count===3)win()}
        else{fault='魔气穿过了阵心，持续'+(hand?'捏合':'长按')+'即可抵挡';expires=elapsed+1.15}
      }
    }else if(down)fill();
    if(page===3)selected=closest();
    text();
  }
  function paint(C,tools,t){
    const {magic,glint,image,circle}=tools;
    C.save();
    if(page===0){
      C.globalAlpha=1-clamp(winTime*.83);
      if(C.globalAlpha>0)paintBamboo(C,t,passed?1:growth,clamp(winTime/1.6));
    }
    if(page===1||page===4){
      C.globalCompositeOperation='lighter';
      for(let i=0;i<3;i++){
        const [x,y]=nodes[i],j=(i+1)%3;
        if(hits[i]&&hits[j]){
          C.beginPath();C.moveTo(x,y);C.lineTo(...nodes[j]);
          C.strokeStyle='#fff1a7';C.lineWidth=1.6;C.globalAlpha=.76;C.stroke();
        }
        if(count<3||page===1)magic.talisman(x,y,t+i,!!hits[i]);
      }
      if(count<3){
        const [x,y]=[max(-318,min(318,px)),max(-261,min(246,py))];
        glint(x,y,51,Art.lights[0]);
        for(let j=0;j<3;j++){
          const a=j*tau/3+t*2;
          image(Art.small[0],x+cos(a)*31,y+sin(a)*31,21,72,.97,a-PI/2);
        }
      }
      if(page===4&&!passed){
        magic.miasma(0,0,96-growth*48,t,.95);
        if(count===3){
          C.save();C.scale(1-growth*.48,1-growth*.48);
          image(Art.gold,0,0,203,203,growth*.43);
          C.restore();
        }
      }
    }
    if(page===2){
      const a=attacks[Math.min(count,2)],r=465-232*flight;
      if(!passed){
        const x=r*cos(a),y=r*sin(a);
        C.globalCompositeOperation='lighter';
        image(magic.violet,x+cos(a)*54,y+sin(a)*54,58,240,.8,a-PI/2);
        magic.miasma(x,y,45,t);
      }
      if(impact>0){
        const b=attacks[count-1];
        C.globalCompositeOperation='lighter';
        glint(cos(b)*232,sin(b)*232,124,Art.lights[2],impact);
        circle(243,243,0,'#e8ffff',impact,6,b-.69,b+.69);
      }
    }
    if(page===3){
      clouds.forEach(([x,y],i)=>{
        if(hits[i]&&i!==blast)return;
        if(!hits[i]){
          magic.miasma(x,y,86,t);
          if(selected===i){
            C.save();C.translate(x,y);C.globalCompositeOperation='lighter';
            for(let j=0;j<4;j++)circle(94,94,0,'#ffdb82',.95,2,t+j*PI/2,t+j*PI/2+.74);
            C.restore();
          }
        }else if(flash>0){
          C.globalCompositeOperation='lighter';
          for(let j=0;j<4;j++)magic.arc(j*66-80,-520,x,y,t,flash,j*17);
          glint(x,y,230,Art.gold,flash);
          for(let [a,b,p] of particles){
            const r=(1-flash)*185;
            image(Art.gold,x+a+r*cos(p),y+b+r*sin(p),26,3,flash,p);
          }
        }
      });
    }
    C.restore();
  }
  $('leave').onclick=()=>quit();
  $('claim').onclick=()=>quit(true);
  $('again').onclick=()=>{vict.close();enter(0)};
  vict.oncancel=e=>{e.preventDefault();quit(true)};
  return {
    start,quit,press,release,point,update,paint,
    get active(){return page>=0},get page(){return page},get passed(){return passed},
    get growth(){return growth},get down(){return down},get winTime(){return winTime},
    get picking(){return picking()},get impact(){return impact},
    set hand(val){hand=val},
    key(i){if(picking()){point(...nodes[i])}}
  };
}

;
function createScene(canvas, lake){
  const C=canvas.getContext('2d',{alpha:false});
  const sky=document.createElement('canvas'),bg=sky.getContext('2d',{alpha:false});
  const TAU=2*Math.PI, {sin,cos,pow,exp,PI,min,max}=Math;
  const clamp=(a,l=0,h=1)=>max(l,min(h,a));
  const mix=(a,b,t)=>a+(b-a)*t;
  const dim=matchMedia('(prefers-reduced-motion: reduce)');
  const magic=makeMagic(C,image,circle,glint,dim);
  const tools={magic,glint,image,circle};
  const light=['#4affe1','#ffbd63','#6ec6ff'];
  let w,h,dpr,k,homeX,homeY,water,compact=false;
  let x=0,y=0,targetX=0,targetY=0,idle=10;
  let clock=0,mode=0,tint=0,change=8,auto=false,holding=false,charge=0,age=10,power=0;
  let activeTime=0, lastFrame=0,raf=0,holdSince=0;
  let suspended=false;
  let trial=null;
  let seed=771;
  function rand(){seed=seed*16807%2147483647;return seed/2147483647}
  const grains=Array.from({length:360},()=>[rand(),rand(),rand(),rand()]);
  const blades=Array.from({length:144},(_,i)=>({i,q:rand(),r:rand(),u:rand(),v:rand(),pos:null,start:null}));
  const trail=Array.from({length:96},()=>({x:0,y:0}));
  let trailDt=0;
  function paintSky(){
    bg.setTransform(dpr,0,0,dpr,0,0);
    bg.fillStyle='#051822';bg.fillRect(0,0,w,h);
    if(!lake.naturalWidth)return;
    // Fit the complete valley on wide screens. Narrow screens keep the moon and the distant pavilion.
    const width=h*lake.naturalWidth/lake.naturalHeight;
    if(width>w)bg.drawImage(lake,Math.max(w-width,w*.82-width*.785),0,width,h);
    else bg.drawImage(lake,0,0,w,h);
    let shade=bg.createLinearGradient(0,0,0,h);
    for(let [v,a] of [[0,.56],[.17,.11],[.46,.12],[.67,.12],[.77,.27],[.9,.78],[1,.96]]){
      shade.addColorStop(v,'rgba(0,10,19,'+a+')');
    }
    bg.fillStyle=shade;bg.fillRect(0,0,w,h);
    let side=bg.createLinearGradient(0,0,w,0);
    for(let [v,a] of [[0,.55],[.13,.34],[.35,0],[.75,0],[1,.28]]){
      side.addColorStop(v,'rgba(0,11,20,'+a+')');
    }
    bg.fillStyle=side;bg.fillRect(0,0,w,h);
  }
  function resize(){
    w=innerWidth;h=innerHeight;
    if(!w||!h)return;
    compact=matchMedia('(max-aspect-ratio:1/1)').matches;
    const short=h<541&&w>h;
    dpr=min(max(devicePixelRatio||1,w<1100?1.5:1),2,Math.sqrt(3400000/(w*h)));
    sky.width=canvas.width=Math.round(w*dpr);
    sky.height=canvas.height=Math.round(h*dpr);
    homeX=w*.5;homeY=h*(compact?.477:short?.415:w<1170?.436:.414);
    k=compact?min(w/738,h/1430):min(h/(short?1010:w<1170?1010:960),w/1135);
    water=h*.752;
    x=targetX=homeX;y=targetY=homeY;
    trail.forEach(p=>{p.x=x;p.y=y});
    paintSky();
  }
  function image(img,x,y,w,h,opacity=1,angle=0){
    if(opacity<.003||!w||!h)return;
    if(Array.isArray(img)){
      const desired=1.55*h*k*dpr;
      let i=0;
      while(i+1<img.length && img[i].height>desired)i++;
      img=img[i];
    }
    C.globalAlpha=clamp(opacity);
    if(!angle)C.drawImage(img,x-w/2,y-h/2,w,h);
    else {C.save();C.translate(x,y);C.rotate(angle);C.drawImage(img,-w/2,-h/2,w,h);C.restore()}
  }
  function streak(x,y,w,h,color,opacity,angle=0){
    image(color,x,y,w,h,opacity,angle);
  }
  function circle(rx,ry,angle,col,alpha,thick=1,from=0,to=TAU){
    C.beginPath();C.ellipse(0,0,rx,ry,angle,from,to);C.lineWidth=thick;
    C.globalAlpha=clamp(alpha);C.strokeStyle=col;C.stroke();
  }
  function glint(x,y,size,c,alpha=1){
    image(c,x,y,size,size,alpha*.8);
    image(Art.white,x,y,size*1.7,size*.047,alpha);
    image(Art.white,x,y,size*.061,size*.87,alpha);
  }
  function ambient(t){
    C.globalCompositeOperation='lighter';
    for(let i=0;i<166;i++){
      let [u,v,s,r]=grains[i];
      const a=.18+.7*pow(.5+.5*sin(t*(.6+u*1.6)+s*97),3);
      const px=(u*w+sin(t*.21+s*90)*18);
      const py=(v*h+5*h-(t*(r*9+2))%h)%h;
      if(py>h*.9)continue;
      const radius=(i%8?1.3:3)*(.45+s);
      C.globalAlpha=a; C.fillStyle=i%3?'#ffe1a2':'#71ffe8';
      C.beginPath();C.arc(px,py,radius*.46,0,TAU);C.fill();
      if(i%4===0)image(i%3?Art.gold:Art.lights[0],px,py,radius*6,radius*6,a*.65);
    }
    // Faint intermittent shooting stars.
    for(let i=0;i<2;i++){
      const p=(t+9*i+5)%18/1.5;
      if(p<1){
        const sx=w*(.33+i*.49-p*.21),sy=h*(.04+p*.24);
        image(Art.white,sx,sy,w*.12,1.8,sin(PI*p)*.75,-.48);
      }
    }
  }
  function reflection(t){
    const px=mix(homeX,x,.86), py=water+max(0,(y-homeY)*.35);
    const glow=Art.lights[tint];
    C.save();C.translate(px,py);C.scale(k,k);
    image(glow,0,0,660,64,.32);
    image(glow,0,20,185,208,.19);
    image(Art.white,0,1,290,4,.6);
    for(let i=0;i<116;i++){
      const [u,v,s,r]=grains[i];
      const X=(u-.5)*(45+v*370)+sin(t*s+i)*14;
      const Y=pow(v,1.6)*151-9+sin(t*1.2+r*151)*2;
      const a=(1-v)*(.15+.5*pow(sin(t*.85+20*r),2));
      image(i%7===0?Art.gold:i%3?glow:Art.white,X,Y,6+s*98,1+r*3,a);
    }
    for(let i=0;i<4;i++){
      const r=(i*.25+t*.19)%1;
      circle(8+275*r,2+r*21,0,light[tint],.43*pow(1-r,1.7),1.3);
    }
    C.restore();
  }
  function bolt(r,start,end,t,weight){
    let a=start,rad=r;
    C.beginPath();C.moveTo(r*cos(a),r*sin(a));
    for(let j=1;j<=24;j++){
      a=mix(start,end,j/24);
      rad=r+sin(j*75.85+t*1.5)*sin(j*1.27+t)*11;
      C.lineTo(rad*cos(a),rad*sin(a));
    }
    C.strokeStyle='#ffc256';C.lineWidth=4;C.globalAlpha=weight*.25;C.stroke();
    C.strokeStyle='#ffebb0';C.lineWidth=1.25;C.globalAlpha=weight;C.stroke();
  }
  function aura(t,appear){
    const glow=Art.lights[tint],col=light[tint];
    const q=charge,fade=appear*(1-q*.45);
    image(glow,0,0,748,748,.14);
    image(glow,0,0,211,436,.25+q*.22);
    if(mode===0||mode===4){
      const R=mode===0?1:.84;
      image(Art.seals[tint],0,0,448*R,448*R,fade,-t*.083);
      circle(87,87,0,col,.48*fade,.9);
      circle(79,79,0,col,.28*fade,1);
      for(let i=0;i<10;i++){
        const a=i*TAU/10+t*.24;
        circle(194,194,0,col,.35*fade,.85,a,a+.21);
        circle(190,190,0,col,.47*fade,.9,-a,-a+.04);
        glint(172*cos(a),172*sin(a),17,Art.gold,fade*(.6+.4*sin(t+i)));
      }
      if(mode===0){
        for(let j=0;j<24;j++){
          const a=j*TAU/24-t*.09;
          image(glow,197*cos(a),197*sin(a),147,94,.16*fade,a);
          image(Art.gold,160*cos(a),160*sin(a),65,65,.13*fade);
        }
        for(let i=0;i<18;i++){
          const a=i*2.40+t*(.22+i*.005);
          const r=209+54*sin(t*.41+i*7);
          circle(r,r,0,i%4?col:'#ffcf6b',(.21+.17*sin(t+i))*fade,.95,a,a+.7);
          image(i%4?glow:Art.gold,r*cos(a),r*sin(a),4,35,.79*fade,a);
        }
      }
    }else if(mode===2){
      image(Art.seals[1],0,0,390,390,.67*fade,t*.16);
      magic.net(t,q,clamp(1-age),api.full,fade);
    }else if(mode===1){
      streams(t,fade);
    }else if(mode===3){
      C.save();C.translate(0,-199);C.scale(1,.248);
      image(Art.seals[1],0,0,680,680,.98*fade,t*.18);
      C.restore();
      image(Art.gold,0,-195,510,82,.41*fade);
      image(Art.white,0,-195,580,5,.6*fade);
      magic.thunder(t,q,clamp(1-age)*power,fade);
    }
    if(mode===4)magic.shield(t,q,trial?.active?trial.impact:clamp(1-age),fade);
    if(mode===0||mode===3){
      for(let j=0;j<4;j++){
        const a=t*.25+j*1.62,tick=Math.floor(t*12);
        const energy=dim.matches?0:pow((sin(t*3-j*5)+1)*.5,3)*fade;
        if(energy>.03)bolt(223+13*sin(a*5),a,a+1.12,tick+j,energy*.93);
      }
    }
    for(let j=0;j<146;j++){
      const [u,v,s,r]=grains[j+170];
      const p=(r+t*(.08+s*.12))%1;
      const a=u*TAU+t*(s-.5)*.29;
      const radius=(80+260*p)*(1-.45*q);
      const px=radius*cos(a),py=radius*sin(a);
      const alpha=sin(PI*p)*(.24+.5*v);
      image(j%3?glow:Art.gold,px,py,4+v*6,4+v*6,alpha);
      if(j%7===0)glint(px,py,9+v*16,Art.gold,alpha);
      if(mode===0||q>.25){
        image(j%6?glow:Art.gold,px,py,90+120*s,1.3+2.6*v,alpha*(.52+.45*q),a);
      }
    }
  }
  // A travelling helix with the input history as its moving axis.
  function dragon(f,t,lane){
    const sample=trail[Math.min(95,Math.floor(f*95))];
    const size=min(1.1,w/k/1050);
    const a=f*TAU*1.08-t*.95;
    const twist=f*16-t*2.1+lane*TAU/3;
    const radius=sin(f*PI)*(lane===0?6:lane>2?70:47);
    const active=clamp((3-idle)*1.35);
    const X=(sample.x-x)/k+(300-710*f)*size*(1-active*.75);
    const Y=(sample.y-y)/k+sin(a)*154*(1-active*.77);
    const angle=Math.atan2(-cos(a)*1045,710*size);
    return {X:X-sin(angle)*cos(twist)*radius,Y:Y+cos(angle)*cos(twist)*radius,
      Z:sin(twist)*radius,ang:angle-PI/2};
  }
  function streams(t,fade){
    for(let i=0;i<15;i++){
      C.beginPath();
      const lane=i%3+(i%5)*.05;
      for(let j=0;j<96;j++){
        const f=j/95;
        const p=dragon(f,t,lane+.23*sin(i+t+f*6));
        C.lineTo(p.X+sin(i*56)*9,p.Y+cos(i*56)*8);
      }
      C.strokeStyle=i%4?'#77ffe3':'#ffd985';
      C.lineWidth=i%3?.9:4.5;C.globalAlpha=fade*(i%3?.43:.085);C.stroke();
    }
  }
  // x/y are local to the moving focus, z controls projection and occlusion.
  function layout(b,t){
    const {i,q,r,u,v}=b;
    let X=0,Y=0,Z=0,ang=0,len=0,wid=.68,alpha=1,palette=tint;
    if(mode===0){
      const outer=i<48;
      if(i>=72)return null;
      const a=outer?i*TAU/48+t*.116-PI/2:i*TAU/24-t*.17;
      len=outer?(i%3===0?143:i%3===1?104:104):(i%2===0?66:54);
      let R=(outer?187:67)+len/2+sin(t*1.6+i*.52)*4;
      Z=sin(a*2+t*.4)*(outer?28:12);
      X=R*cos(a);Y=R*sin(a)*.989;
      ang=a-PI/2+(outer?.025:-.103);
      wid=outer?(i%3===0?.74:.70):.8;
      alpha=outer?(i%3===0?1:.91):.84;
    }else if(mode===1){
      const f=.062+.938*i/144,lane=i%4;
      ({X,Y,Z,ang}=dragon(f,t,lane));
      len=(50+49*v)*(1-.45*f);
      alpha=(1-f*.49)*(lane===0?1:.59);
      palette=lane===0?0:q>.3?2:0;
    }else if(mode===2){
      const n=api.full?24:12,j=i%3;
      if(i>=n*3)return null;
      const a=Math.floor(i/3)*TAU/n+t*(j===1?-.69:.63)+j*2;
      const R=api.full?261:240,tilt=.41+.12*sin(t*.4+j),rot=j*PI/3+t*.105;
      Z=sin(a)*85;
      const radial=R*(1-Z/1050);
      X=radial*(cos(a)*cos(rot)-tilt*sin(a)*sin(rot));
      Y=radial*(cos(a)*sin(rot)+tilt*sin(a)*cos(rot));
      ang=Math.atan2(Y,X)+PI/2;
      len=(api.full?80:112)*(1-charge*.58);
      alpha=.99-charge*.6;palette=1;
    }else if(mode===3){
      if(i>=72)return null;
      const p=(u+t*(.25+.32*q))%1;
      Z=r*320-160;
      X=(v-.5)*(min(w/k*.88,1010))*(1-.45*p);
      Y=(1-p)*495-185+sin(v*TAU)*26;
      ang=PI+X/1040;
      len=70+79*q;alpha=pow(sin(PI*p),.64);palette=i%8?1:0;
    }else{
      if(i>=72)return null;
      const j=i%3,n=(i-j)/3;
      const a=n*TAU/24+t*(j===1?-.83:.74);
      const rx=j===1?196:282,ry=j===1?180:115,phi=j===1?-.3:j===0?.57:-.57;
      X=rx*cos(a)*cos(phi)-ry*sin(a)*sin(phi);
      Y=rx*cos(a)*sin(phi)+ry*sin(a)*cos(phi);
      Z=sin(a)*(j===1?72:195);
      ang=phi+Math.atan2(ry*cos(a),-rx*sin(a))-PI/2+(j===1?PI:0);
      len=j===1?63:80;alpha=.85;palette=j===1?0:j===0?2:0;
    }
    return {X,Y,Z,ang,len,wid,alpha,palette};
  }
  function swords(t,flare){
    const drawn=[];
    for(let b of blades){
      const next=layout(b,t);
      const s=b.start;
      if(!next&&!s){b.pos=null;continue}
      let f=clamp((change-.2*b.q)/.85);
      f=f*f*(3-2*f);
      if(f<1){
        const from=s||{...next,X:0,Y:0,Z:0,alpha:0};
        const to=next||{...s,X:0,Y:0,Z:0,alpha:0};
        const curl=sin(f*PI)*52;
        b.pos={X:mix(from.X,to.X,f)+cos(b.i*9)*curl,Y:mix(from.Y,to.Y,f)+sin(b.i*9)*curl,
          Z:mix(from.Z,to.Z,f),ang:from.ang+f*Math.atan2(sin(to.ang-from.ang),cos(to.ang-from.ang)),
          len:mix(from.len,to.len,f),wid:mix(from.wid,to.wid,f),alpha:mix(from.alpha,to.alpha,f),
          palette:f>.5?to.palette:from.palette};
      }else {b.pos=next;b.start=null}
      if(b.pos)drawn.push(b.pos);
    }
    drawn.sort((a,b)=>a.Z-b.Z);
    C.save();
    const spread=mode===2?1-charge*.61-clamp(1-age)*.14:
      mode===4?1+charge*.08+flare*.15:1-charge*.59+flare*.43;
    if(mode===0||mode===4)C.rotate(charge*.65+flare*.21);
    for(const s of drawn){
      const {X,Y,Z,ang,len,wid,alpha,palette}=s;
      const proj=1050/(1050-Z);
      const px=X*proj*spread,py=Y*proj*spread;
      const length=len*proj*(1-charge*.28+flare*.16);
      const bright=alpha*clamp(.97+Z/540,.23,1);
      C.globalCompositeOperation='lighter';
      image(Art.lights[palette],px,py,length*.43,length*1.87,bright*.42,ang);
      if((mode!==0&&mode!==2)||flare>.05){
        image(Art.lights[palette],px+sin(ang)*length*.75,py-cos(ang)*length*.75,
          length*.086,length*2.65,bright*.54,ang);
      }
      C.globalCompositeOperation='source-over';
      image(Art.small[palette],px,py,length*.425*wid,length*1.132,bright,ang);
    }
    C.restore();
  }
  function mainSword(t,flare){
    const heroSize=[287,165,244,335,237][mode];
    const head=mode===1?dragon(0,t,0):null;
    const offset=head?.X??0;
    const height=head?.Y??sin(t*1.38)*6;
    const angle=head?.ang??(mode===3?PI:0);
    const L=heroSize*(1+charge*.17+flare*.16);
    C.save();C.translate(offset,height);C.rotate(angle);
    C.globalCompositeOperation='lighter';
    image(Art.lights[tint],0,0,L*.47,L*1.68,.47);
    image(Art.white,0,0,L*.14,L*1.55,.43);
    image(Art.gold,0,-L*.24,L*.6,L*.6,.45);
    C.globalCompositeOperation='source-over';
    image(Art.large[tint],0,0,L*.425,L*1.132,1);
    C.globalCompositeOperation='lighter';
    glint(0,-L*.24,41,Art.lights[tint],.76);
    glint(0,L*.496,61+10*sin(t*2),Art.lights[tint],.95);
    image(Art.white,0,L*.5,183,2.4,.7);
    C.restore();
  }
  function effects(t,flare){
    C.globalCompositeOperation='lighter';
    const glow=Art.lights[tint];
    if(charge>.01&&!(trial.active&&trial.page===2)){
      const r=345-charge*72;
      circle(r,r,0,'#ffe798',.27*charge,1);
      circle(r,r,0,'#ffe798',.97,2.3,-PI/2,-PI/2+TAU*charge);
      glint(r*sin(TAU*charge),-r*cos(TAU*charge),54,Art.gold);
      image(glow,0,0,410,410,.6*charge);
    }
    if(age<1.3){
      const f=age/1.3,wave=(1-pow(1-f,3))*power;
      circle(16+wave*590,16+wave*590,0,light[tint],.84*(1-f)**2,2);
      circle(12+wave*580,12+wave*580,0,'#fff1bc',.81*(1-f)**3,.8);
      image(glow,0,0,830*power,830*power,flare*.48);
      for(let i=0;i<104;i++){
        const [u,v,s]=grains[i];
        const r=(125+wave*(360+420*u)),a=i*2.4+v;
        streak(r*cos(a),r*sin(a),48+196*v,2+5*s,i%4?glow:Art.gold,(1-f)**2,a);
      }
    }
  }
  function render(ms){
    if(suspended)return;
    const elapsed=lastFrame?(ms-lastFrame)*.001:.016;
    const dt=min(.096,elapsed);
    lastFrame=ms;idle+=dt;age+=dt;change+=dt*(dim.matches?4:1);
    clock+=dt*(dim.matches?.22:1)*(1+charge*.85);
    const t=clock;
    if(trial.active)trial.update(min(.25,elapsed));
    charge=trial.active&&!trial.passed?(trial.page===2?(trial.down?.8:0):trial.growth)
      :holding?clamp((performance.now()-holdSince)*.00093):max(0,charge-dt*4.6);
    const flare=age<1.3?sin(min(PI,age*5.6))*exp(-age*2.3)*power:0;
    if(idle>2.6&&!holding){
      targetX=homeX+(auto?sin(t*.66)*k*88:0);
      targetY=homeY+(auto?cos(t*.78)*k*38:0);
    }
    const follow=1-exp(-dt*(idle>2.6?2.3:9.5));
    x+=(targetX-x)*follow;y+=(targetY-y)*follow;
    trailDt+=dt;
    while(trailDt>1/55){
      const tip=trail.pop();tip.x=x;tip.y=y;trail.unshift(tip);trailDt-=1/55;
    }
    C.setTransform(1,0,0,1,0,0);C.globalAlpha=1;C.globalCompositeOperation='source-over';
    C.drawImage(sky,0,0);C.setTransform(dpr,0,0,dpr,0,0);
    ambient(t);magic.leaves(t,w,h,flare);reflection(t);
    C.save();C.translate(x,y);C.scale(k,k);
    const p=trial.page;
    const bamboo=p===0&&!trial.passed;
    const guide=p===1&&!trial.passed;
    const emerging=p===0?clamp(trial.winTime*1.65):1;
    if(!bamboo&&!guide&&emerging>0){
      C.save();
      if(emerging<1)C.scale(emerging,emerging);
      if(p===4&&trial.picking)C.scale(.66,.66);
      if(p===3)C.scale(.82,.82);
      if(p===2)C.scale(.83,.83);
      aura(t,clamp(change*1.4));swords(t,flare);
      if(p!==4||trial.passed)mainSword(t,flare);
      effects(t,flare);
      C.restore();
    }
    if(trial.active)trial.paint(C,tools,t);
    C.restore();
    if(auto&&(activeTime+=elapsed)>=10){activeTime=0; api.next()}
    raf=requestAnimationFrame(render);
  }
  const api={
    full:false,
    attach(value){trial=value},
    suspend(value){
      if(suspended===value)return;
      suspended=value;
      cancelAnimationFrame(raf);
      lastFrame=0;
      if(!suspended&&!document.hidden)raf=requestAnimationFrame(render);
    },
    point(a,b){
      if(trial.active){trial.point((a*w-homeX)/k,(b*h-homeY)/k);return}
      idle=0;
      targetX=homeX+(a-.5)*w*(compact?.69:.85);
      targetY=homeY+(b-homeY/h)*h*(compact?.55:.71);
    },
    center(){
      idle=20;targetX=homeX;targetY=homeY;
      if(trial.active){x=homeX;y=homeY;charge=0;age=10;holding=false;trail.forEach(p=>{p.x=x;p.y=y})}
    },
    set(n){
      if(n===mode)return;
      for(let b of blades)b.start=b.pos;
      mode=n;tint=[0,0,1,1,2][n];change=0;activeTime=0;
    },
    hold(){if(!holding)holdSince=performance.now();holding=true},
    release(cancel=false){
      if(!holding)return false;
      holding=false;
      if(cancel){charge=0;return false}
      charge=trial.active?1:clamp((performance.now()-holdSince)*.00093);
      power=(.53+.76*charge)*(dim.matches?.6:1);age=0;
      return {full:charge>=.99};
    },
    auto(v){auto=v;activeTime=0},
    next(){}
  };
  resize();if(!lake.complete)lake.addEventListener('load',paintSky);
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(raf);lastFrame=0;
    if(!document.hidden&&!suspended)raf=requestAnimationFrame(render);
  });
  raf=requestAnimationFrame(render);
  return api;
}

;
/* Gameplay and collision rules. Input, rendering, and persistence live outside this module. */
const COMBAT_SPELLS = Object.freeze([
  {name:'青元剑芒', cost:5, tip:'沿挥剑方向突刺', shape:'line', cooldown:.36},
  {name:'剑影分光', cost:12, tip:'三道剑气扇形散开', shape:'fan', cooldown:.60},
  {name:'大庚剑阵', cost:28, tip:'卷入阵心四周的目标', shape:'circle', cooldown:1.16},
  {name:'辟邪神雷', cost:20, tip:'在指尖位置降下一列金雷', shape:'bolt', cooldown:.90},
  {name:'护体剑盾', cost:16, tip:'暂时抵挡漏过的骷髅', shape:'shield', cooldown:.85}
]);

const COMBAT_REALMS = Object.freeze([
  {name:'炼气', xp:0, maxMana:100, spawnInterval:1.30},
  {name:'筑基', xp:3, maxMana:112, spawnInterval:1.08},
  {name:'结丹', xp:8, maxMana:126, spawnInterval:.88},
  {name:'元婴', xp:15, maxMana:144, spawnInterval:.70},
  {name:'化神', xp:25, maxMana:164, spawnInterval:.54}
]);

class CombatEngine {
  static swipeCost = 2;

  constructor({random = Math.random, onEvent = () => {}} = {}) {
    this.random = random;
    this.onEvent = onEvent;
    this.width = 800;
    this.height = 600;
    this.reset();
  }

  reset() {
    this.targets = [];
    this.mana = this.maxMana = COMBAT_REALMS[0].maxMana;
    this.health = this.maxHealth = 3;
    this.spell = this.realmIndex = this.xp = this.score = this.kills = 0;
    this.combo = this.bestCombo = this.time = 0;
    this.cooldown = this.swipeCooldown = this.shield = 0;
    this.wave = 1;
    this.ended = false;
    this.reason = null;
    this._comboTime = this._hurtCooldown = this._warningCooldown = 0;
    this._nextSpawn = .66;
    this._lastTrap = 0;
    this._lastElixir = 0;
    this._id = 0;
    this._aim = -Math.PI / 2;
  }

  get realm() { return COMBAT_REALMS[this.realmIndex]; }
  get nextRealm() { return COMBAT_REALMS[this.realmIndex + 1] || null; }

  _spawnInterval() {
    // Keep realm differences visible even in a long round.
    const waveMultiplier = Math.max(.84, 1 - (this.wave - 1) * .04);
    return this.realm.spawnInterval * waveMultiplier;
  }

  select(index) {
    if (!Number.isInteger(index) || !COMBAT_SPELLS[index]) return false;
    this.spell = index;
    return true;
  }

  aim(angle) {
    if (Number.isFinite(angle)) this._aim = angle;
  }

  resize(width, height) {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) return;
    const horizontal = width / this.width;
    const vertical = height / this.height;
    const scale = Math.min(width, height) / Math.min(this.width, this.height);
    for (const target of this.targets) {
      target.x *= horizontal;
      target.y *= vertical;
      target.prevX *= horizontal;
      target.prevY *= vertical;
      target.vx *= horizontal;
      target.vy *= vertical;
      target.r = Math.max(14, Math.min(52, target.r * scale));
    }
    this.width = width;
    this.height = height;
  }

  update(dt) {
    if (this.ended || !Number.isFinite(dt) || dt <= 0) return;
    // Ignore large wall-clock gaps when a browser sleeps or its tab is hidden.
    dt = Math.min(dt, .25);
    this.time += dt;
    this.wave = 1 + Math.floor(this.time / 16);
    this.mana = Math.min(this.maxMana, this.mana + (2.25 + this.realmIndex * .24) * dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.swipeCooldown = Math.max(0, this.swipeCooldown - dt);
    this.shield = Math.max(0, this.shield - dt);
    this._hurtCooldown = Math.max(0, this._hurtCooldown - dt);
    this._warningCooldown = Math.max(0, this._warningCooldown - dt);
    this._comboTime -= dt;
    if (this._comboTime <= 0) this.combo = 0;

    if (this.time >= this._nextSpawn) {
      this._launchWave();
      this._nextSpawn = this.time + this._spawnInterval() * (.94 + this.random() * .12);
    }

    const gravity = this.height * .64;
    const missed = [];
    this.targets = this.targets.filter(target => {
      target.prevX = target.x;
      target.prevY = target.y;
      target.x += target.vx * dt;
      target.y += target.vy * dt + .5 * gravity * dt * dt;
      target.vy += gravity * dt;
      target.angle += target.spin * dt;
      const expired = target.vy > 0 && target.y - target.r > this.height;
      if (expired && target.type === 'skull') missed.push(target);
      return !expired;
    });
    for (const target of missed) {
      this._miss(target);
      if (this.ended) break;
    }
  }

  strike(from, to, {tap = false} = {}) {
    if (this.ended || !this._point(from) || !this._point(to)) return false;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (!tap && Math.hypot(dx, dy) < 3.5) return false;
    if (Math.hypot(dx, dy) >= 9) this._aim = Math.atan2(dy, dx);
    const tolerance = tap ? 13 : 8;
    const hits = this.targets.filter(target => this._nearSegment(target, from, to, tolerance));
    if (!hits.length) return false;

    const requiresStrike = hits.some(target => target.type !== 'elixir');
    const alreadyPaid = this.swipeCooldown > 0;
    const cost = CombatEngine.swipeCost;
    const canStrike = requiresStrike && (alreadyPaid || this._spend(cost, to, -1));
    if (canStrike && !alreadyPaid) this.swipeCooldown = .16;
    return this._hit(canStrike ? hits : hits.filter(target => target.type === 'elixir'));
  }

  cast(x, y, charge = 1) {
    if (this.ended || !Number.isFinite(x) || !Number.isFinite(y) || this.cooldown > 0) return false;
    const spell = COMBAT_SPELLS[this.spell];
    if (!this._spend(spell.cost, {x, y}, this.spell)) return false;
    this.cooldown = spell.cooldown;
    const strength = Math.max(0, Math.min(1, Number.isFinite(charge) ? charge : 1));
    const aim = this._aim;
    const center = {x, y};
    const size = Math.min(this.width, this.height);
    const radius = Math.min(245, Math.max(83, size * (.2 + .075 * strength)));
    const length = Math.min(480, Math.max(128, size * (.26 + .18 * strength)));
    const spread = Math.max(20, Math.min(47, size * .072));
    this._emit('cast', {x, y, spell:this.spell, angle:aim, radius, length, spread, charge:strength, shape:spell.shape});

    if (spell.shape === 'shield') {
      this.shield = 2.35 + strength * 1.4;
      return true;
    }
    let hits;
    if (spell.shape === 'circle') {
      hits = this.targets.filter(target => Math.hypot(target.x - x, target.y - y) <= radius + target.r);
    } else if (spell.shape === 'bolt') {
      const top = {x, y:0};
      const bottom = {x, y:this.height};
      hits = this.targets.filter(target => this._nearSegment(target, top, bottom, spread));
    } else {
      const offsets = spell.shape === 'fan' ? [-.39, 0, .39] : [0];
      const directions = offsets.map(offset => ({
        x:x + Math.cos(aim + offset) * length,
        y:y + Math.sin(aim + offset) * length
      }));
      hits = this.targets.filter(target => directions.some(end =>
        this._nearSegment(target, center, end, spell.shape === 'line' ? spread : spread * .59)
      ));
    }
    this._hit(hits);
    return true;
  }

  _point(point) { return !!point && Number.isFinite(point.x) && Number.isFinite(point.y); }

  _emit(type, data) { this.onEvent({type, time:this.time, ...data}); }

  _spend(cost, {x, y}, spell) {
    if (this.mana >= cost) {
      this.mana -= cost;
      return true;
    }
    if (this._warningCooldown <= 0) {
      this._warningCooldown = .55;
      this._emit('lowMana', {x, y, spell, cost});
    }
    return false;
  }

  _launchWave() {
    const roll = this.random();
    const supplyDue = this.time - this._lastElixir > (this.mana < this.maxMana * .3 ? 4.8 : 8.2);
    const trapDelay = this.time - this._lastTrap;
    const trapDue = this.time >= 8.5 && trapDelay > 4.8 && (roll > .80 || trapDelay > 12.5);
    if (this.time > 4.9 && (supplyDue || roll < .15 && this.time - this._lastElixir > 3)) {
      this._lastElixir = this.time;
      this._launch('elixir');
    } else if (trapDue) {
      this._lastTrap = this.time;
      this._launch('trap');
      this._launch('skull', .12);
    } else {
      this._launch('skull');
      if (this.wave >= 2 && roll > .64) this._launch('skull', .11);
    }
  }

  _launch(type, delay = 0) {
    const id = ++this._id;
    const width = this.width;
    const height = this.height;
    const size = Math.min(width, height);
    const r = Math.max(17, Math.min(45, size * .052)) * (type === 'elixir' ? .89 : 1);
    const direction = id % 2 ? 1 : -1;
    const start = .12 + this.random() * .28;
    const landing = .57 + this.random() * .30;
    const x = width * (direction > 0 ? start : 1 - start);
    const endX = width * (direction > 0 ? landing : 1 - landing);
    const floor = height + r * (1.25 + delay * 3);
    const peak = height * (.20 + this.random() * .16);
    const upwardSpeed = Math.sqrt(2 * height * .64 * (floor - peak));
    const travelTime = 2 * upwardSpeed / (height * .64);
    const variant = type === 'trap' ? (this.random() < .5 ? 'talisman' : 'mist') :
      type === 'elixir' ? (this.random() < .36 ? 'herb' : 'pill') : '';
    this.targets.push({
      id, type, variant, x, y:floor, prevX:x, prevY:floor, r,
      vx:(endX - x) / travelTime, vy:-upwardSpeed,
      angle:(this.random() - .5) * .36, spin:(type === 'skull' ? .24 : .58) * (this.random() - .5)
    });
  }

  _nearSegment(target, from, to, tolerance) {
    function distance(point, start, end) {
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const lengthSquared = dx * dx + dy * dy;
      const t = lengthSquared ? Math.max(0, Math.min(1, (
        (point.x - start.x) * dx + (point.y - start.y) * dy
      ) / lengthSquared)) : 0;
      return Math.hypot(point.x - start.x - t * dx, point.y - start.y - t * dy);
    }
    const padding = target.r + tolerance;
    const prev = {x:target.prevX ?? target.x, y:target.prevY ?? target.y};
    if (distance(target, from, to) <= padding || distance(prev, from, to) <= padding ||
        distance(from, prev, target) <= padding || distance(to, prev, target) <= padding) return true;
    // Crossing paths can meet between two sampled frames even when all four endpoints are far apart.
    const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    return cross(from, to, target) * cross(from, to, prev) < 0 &&
      cross(prev, target, from) * cross(prev, target, to) < 0;
  }

  _hit(hits) {
    if (!hits.length) return false;
    const trap = hits.find(target => target.type === 'trap');
    if (trap) {
      const {x, y} = trap;
      this._remove([trap]);
      this._emit('trap', {x, y, target:trap});
      this._end('trap', trap);
      return true;
    }
    this._remove(hits);
    for (const target of hits) {
      const {x, y} = target;
      if (target.type === 'elixir') {
        const prior = this.mana;
        this.mana = Math.min(this.maxMana, prior + (target.variant === 'herb' ? 24 : 38));
        this._emit('elixir', {x, y, target, amount:this.mana - prior});
      } else {
        this._defeatSkull(target);
      }
    }
    return true;
  }

  _remove(hits) {
    const removed = new Set(hits);
    this.targets = this.targets.filter(target => !removed.has(target));
  }

  _defeatSkull(target) {
    const {x, y} = target;
    this.kills++;
    this.xp++;
    this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this._comboTime = 2.15;
    const points = 100 + Math.min(175, (this.combo - 1) * 25);
    this.score += points;
    this._emit('kill', {x, y, target, points, score:this.score, combo:this.combo, xp:this.xp});
    if (this.nextRealm && this.xp >= this.nextRealm.xp) {
      const previousInterval = this._spawnInterval();
      this.realmIndex++;
      const timeUntilSpawn = Math.max(0, this._nextSpawn - this.time);
      this._nextSpawn = this.time + timeUntilSpawn * (this._spawnInterval() / previousInterval);
      this.maxMana = this.realm.maxMana;
      this.mana = Math.min(this.maxMana, this.mana + 22);
      this.health = Math.min(this.maxHealth, this.health + 1);
      this._emit('realm', {x, y, index:this.realmIndex, realm:this.realm});
    }
  }

  _miss(target) {
    if (this.time < 7.6 || this._hurtCooldown > 0) return;
    const x = target.x;
    const y = this.height - Math.max(72, target.r * 2);
    const blocked = this.shield > 0;
    this._hurtCooldown = .95;
    if (!blocked) {
      this.health--;
      this.combo = 0;
    }
    this._emit('hurt', {x, y, target, health:this.health, blocked});
    if (this.health <= 0) this._end('health', {x, y});
  }

  _end(reason, {x, y}) {
    this.ended = true;
    this.reason = reason;
    this._emit('end', {x, y, reason});
  }
}

;
// Battle props and effects use CSS-pixel coordinates. The controller owns the
// canvas transform and the match clock, so effects also pause with the game.
function createCombatArt(context) {
  const tau = Math.PI * 2;
  const halfPi = Math.PI / 2;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = value => Math.max(0, Math.min(1, value));
  const mint = '#86ffdc';
  const violet = '#adabff';
  const gold = '#ffc981';
  const colors = [mint, '#84defd', '#ffcf85', '#ffe2a0', '#8de7ed'];
  const atlasSize = 144;
  const effects = [];

  function fillPath(c, outline, fill, stroke, width = 1) {
    const path = new Path2D(outline);
    if (fill) {
      c.fillStyle = fill;
      c.fill(path);
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke(path);
    }
    return path;
  }

  function linear(c, x, y, endX, endY, stops) {
    const gradient = c.createLinearGradient(x, y, endX, endY);
    for (const [position, color] of stops) gradient.addColorStop(position, color);
    return gradient;
  }

  function oval(c, x, y, rx, ry, fill, stroke, width = 1, turn = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, turn, 0, tau);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.lineWidth = width;
      c.strokeStyle = stroke;
      c.stroke();
    }
  }

  function glow(c, x, y, radius, color, alpha = 1) {
    c.save();
    c.globalAlpha *= alpha;
    const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color + 'c2');
    gradient.addColorStop(.3, color + '52');
    gradient.addColorStop(.72, color + '18');
    gradient.addColorStop(1, color + '00');
    c.fillStyle = gradient;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    c.restore();
  }

  function cache(paint) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = atlasSize * 2;
    const c = canvas.getContext('2d');
    c.setTransform(2, 0, 0, 2, canvas.width / 2, canvas.height / 2);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    paint(c);
    return canvas;
  }

  function skull(c) {
    glow(c, 0, -2, 67, '#6552c9', .82);
    const shape = 'M0-47C-30-47-43-32-42-8C-42 6-37 16-28 20L-25 29-17 35-14 43Q0 50 14 43L18 34 26 28 29 20C38 16 42 6 42-8C43-32 30-47 0-47Z';
    const ivory = linear(c, -23, -44, 28, 42, [
      [0, '#c7c5ce'], [.22, '#ffefce'], [.45, '#dfd7bb'], [.76, '#a298a2'], [1, '#655669']
    ]);
    fillPath(c, shape, ivory, '#eccdab', 1.45);
    c.save();
    c.clip(new Path2D(shape));
    oval(c, -21, -24, 25, 35, '#2b163033', null, 1, -.6);
    oval(c, 25, -21, 23, 33, '#f7d8ae26', null, 1, .44);
    fillPath(c, 'M-43 4Q-26 12-21 29L-13 46-49 49ZM43 4Q26 12 21 29L13 46 49 49Z', '#56435a80');
    fillPath(c, 'M-37 13Q-32 6-23 7Q-17 9-18 17L-26 22ZM37 13Q32 6 23 7Q17 9 18 17L26 22Z', '#f8e4bd8c');
    c.restore();

    const sockets = linear(c, 0, -17, 0, 13, [[0, '#362735'], [.58, '#140d1e'], [1, '#342344']]);
    const eyes = [
      ['M-36-10Q-33-22-19-21Q-6-19-7-7Q-10 4-21 4Q-33 3-36-10Z', -21],
      ['M36-10Q33-22 19-21Q6-19 7-7Q10 4 21 4Q33 3 36-10Z', 21]
    ];
    for (const [outline, x] of eyes) {
      fillPath(c, outline, sockets, '#806a74', 1.35);
      glow(c, x, -9, 13, '#e488ff', .9);
      oval(c, x, -9, 5.5, 3.3, '#d890f7');
      oval(c, x, -9.1, 2.3, 2.15, '#fff1e9');
    }
    fillPath(c, 'M0-3Q-4 6-8 14Q-3 18 0 13Q4 18 8 14Q5 6 0-3Z', '#342638', '#8a717e', .8);
    fillPath(c, 'M-21 25Q0 21 21 25L17 35 14 40Q0 43-14 40L-17 35Z', '#39293d', '#94767b', .8);
    for (let column = -2; column <= 2; column++) {
      const x = column * 6.65;
      const bevel = Math.abs(column);
      fillPath(c, 'M' + (x - 2.6) + ' ' + (26 + bevel) + 'q2.6-1.5 5.2 0l-.4 7.1h-4.4Z',
        '#e8d4b4', '#a89188', .55);
      fillPath(c, 'M' + (x - 2.3) + ' ' + (35 + bevel / 2) + 'h4.6l-.5 4h-3.6Z',
        '#bda497', '#796577', .45);
    }
    fillPath(c, 'M-21-43-19-33-7-29-8-24M-19-33-25-28M24-39 20-29 25-25M-37 0-34 6-36 10M34 5 29 9 30 15', null, '#67566c', 1);
    fillPath(c, 'M-21-42-20-33-7-29M-34 6-32 10M21-29 25-25', null, '#f7e5c2', .8);
    fillPath(c, 'M0-39 6-32 0-25-6-32ZM0-35V-28M-11-31h2m18 0h2', null, '#6d5273', 1.1);
    fillPath(c, 'M-31-23Q-23-28-11-22M31-23Q23-28 11-22', null, '#fcf0d7a3', 1.5);
  }

  function elixir(c) {
    glow(c, 0, 4, 64, '#239f77', .9);
    const jade = linear(c, -37, 5, 34, 19, [
      [0, '#0f302e'], [.21, '#15866a'], [.42, '#64d4a4'], [.59, '#2baa80'], [.83, '#0b5042'], [1, '#09302e']
    ]);
    const bronze = linear(c, -15, 0, 17, 0, [[0, '#a06532'], [.37, '#f8de99'], [.66, '#f4bd6e'], [1, '#754323']]);
    const bottle = 'M-13-38H13L11-26Q10-19 17-17Q25-14 23-6Q22-1 19 2Q12 8 22 11Q32 17 32 30Q32 47 0 48Q-32 47-32 30Q-32 17-22 11Q-12 8-19 2Q-22-1-23-6Q-25-14-17-17Q-10-19-11-26Z';
    fillPath(c, bottle, jade, '#bdf7be', 1.25);
    c.save();
    c.clip(new Path2D(bottle));
    oval(c, -11, 19, 14, 19, '#b4fff53f', null, 1, .69);
    fillPath(c, 'M-31 36Q-5 46 18 39Q9 51-13 52ZM17-13Q23-8 18-2L13 2Q18-7 13-17Z', '#c4ffe035');
    fillPath(c, 'M-31 34Q-13 51 23 41M-25 20Q-3 11 24 20M-18-12Q1-17 17-13', null, '#ade5b396', .9);
    c.restore();
    fillPath(c, 'M-13-42Q0-46 13-42L13-36Q0-31-13-36ZM-11-28Q0-25 11-28L11-25Q0-22-11-25ZM-20 4Q0 9 20 4L21 8Q0 15-21 8Z', bronze, '#f7dea0', .85);
    oval(c, 0, 30, 14, 13, '#0f5249', '#f6dda5', 1.3);
    oval(c, 0, 30, 9, 9, null, '#87dcb8', .75);
    fillPath(c, 'M0 21Q9 28 0 38Q-9 28 0 21ZM0 23V35', '#a8f4c6', '#dbf4cb', .7);
    fillPath(c, 'M-18 11Q-26-4-42-1Q-38 13-18 11ZM19 15Q35-2 46 4Q41 19 19 15Z', '#3bac8c', '#9ef6cd', 1.15);
    fillPath(c, 'M-38 1-22 10M42 6 24 14', null, '#def9a4', .8);
    fillPath(c, 'M-19-6Q-18-13-11-14M-27 26Q-24 21-20 20', null, '#e1fff2ba', 2);
    glow(c, 0, 31, 16, '#73ffd4', .29);
  }

  function talisman(c) {
    glow(c, 0, 0, 70, '#fe4b25', .78);
    const paper = linear(c, -28, -43, 24, 45, [
      [0, '#f9bf63'], [.29, '#ffb15f'], [.61, '#e2783f'], [1, '#7d3928']
    ]);
    const outline = 'M-28-37-22-43 26-43 32-38 27-29 30 33 21 42 15 37 7 45-1 37-9 41-15 35-26 42-30 31-29-25Z';
    fillPath(c, outline, paper, '#ffd48c', 1.4);
    fillPath(c, 'M-22-34H25L22 31 13 34 7 38-1 31-12 34-22 31ZM-22-29H25M-23 27 22 24', null, '#993326bc', 1.25);
    fillPath(c, 'M-8-30H9M-8-26H9M0-29V-19M-12-17H13L7-11M-8-8 12-8 3 0 11-1-7 20-2 6-12 8 0-4M-10 23 10 19', null, '#5b2425', 3);
    fillPath(c, 'M-14-20 12-20M1-7-3 0M13 10 6 17M-16-5-21 1M17-5 23 3', null, '#ffeead', .95);
    oval(c, 0, -38, 5, 4, '#802c22', '#e9984f', 1);
    fillPath(c, 'M-23 39-27 54-21 48-17 57-13 38M15 39 19 56 23 48 30 52 24 40', '#a9442e', '#f2a35b', .85);
    fillPath(c, 'M-24-32-20-30M21-36 26-36M-22 14-21 24M25-12 25 1', null, '#ffe4a6', 1);
  }

  function herb(c) {
    glow(c, 0, 0, 63, '#239f77', .76);
    const stems = new Path2D('M-4 41Q5 8 2-31M-5 36Q-19 10-36-10M4 32Q19 8 38-3M0 18Q-11-7-21-22');
    c.strokeStyle = '#4b6234';
    c.lineWidth = 3.7;
    c.stroke(stems);
    c.strokeStyle = '#b0db76';
    c.lineWidth = 1.35;
    c.stroke(stems);
    const leaf = 'M0 0Q7-22 28-35Q29-12 0 0Z';
    const folds = [
      [0, 19, -.26, .95], [-11, 15, -1.36, 1.07], [-18, 5, -1.5, .85],
      [12, 20, .44, .98], [17, 10, -.12, .64], [3, -2, -.51, .9],
      [-3, -2, -1.26, .91], [2, -13, -.6, .76], [-4, 28, -1.85, .76]
    ];
    for (const [x, y, angle, scale] of folds) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.scale(scale, scale);
      const green = linear(c, -3, -4, 22, -26, [[0, '#074c43'], [.38, '#218a64'], [.72, '#64cc89'], [1, '#afe3a0']]);
      fillPath(c, leaf, green, '#a2e6b0', 1);
      fillPath(c, 'M0 0Q16-14 27-33M7-8Q9-16 10-19M13-15Q21-15 23-21', null, '#daffc6ad', .8);
      c.restore();
    }
    fillPath(c, 'M-9 31Q0 37 9 32L8 38Q0 42-7 38Z', '#b98443', '#ffda93', 1.3);
    fillPath(c, 'M2 40-2 47M1 42 5 49M-4 41-11 44M5 40 11 45', null, '#e2ba77', 1);
    for (const [x, y, r] of [[1,-35,6],[-18,-24,4],[27,-11,4]]) {
      glow(c,x,y,15,'#66ffb7',.46);
      for (let i = 0; i < 5; i++) {
        const angle = i * tau / 5;
        oval(c, x + Math.cos(angle) * r * .56, y + Math.sin(angle) * r * .56,
          r * .39, r * .25, '#d4ffcb', null, 1, angle);
      }
      oval(c,x,y,1.8,1.8,'#ffe499');
    }
  }

  function poison(c) {
    glow(c, 0, 0, 69, '#b33272', .9);
    for (let i = 0; i < 8; i++) {
      const angle = i * tau / 8;
      c.save();
      c.rotate(angle);
      const mist = c.createRadialGradient(0, -24, 4, 0, -24, 34);
      mist.addColorStop(0, i % 2 ? '#af3676' : '#bb4b7d');
      mist.addColorStop(.68, '#832950ba');
      mist.addColorStop(1, '#752b5300');
      oval(c, 0, -26, 24, 35, mist, null, 1, .75);
      fillPath(c, 'M-14-24Q-34-42-9-51Q6-54 20-43Q-7-48-8-37Q-6-31 5-28',
        null, '#ffd17675', .9);
      c.restore();
    }
    fillPath(c, 'M0-32 28 21Q31 26 24 27H-24Q-31 26-28 21Z', '#2d1424c7', '#ffbb78', 2);
    fillPath(c, 'M0-21 20 19H-20Z', null, '#ff9869a3', .8);
    fillPath(c, 'M-2-13H2L1 10H-1Z', '#ffe1a1');
    oval(c, 0, 16, 2.25, 2.25, '#ffe1a1');
  }

  const sprites = {
    skull: cache(skull),
    elixir: cache(elixir),
    herb: cache(herb),
    trap: cache(talisman),
    mist: cache(poison)
  };
  const blastPalettes = {
    fire: {
      core: '#fff4d2', rim: '#ffc477', spark: '#ff733c', halo: '#ec4224',
      smoke: cache(c => blastCloud(c, '#402525', '#a3573d'))
    },
    mist: {
      core: '#fff0ff', rim: '#fca2e0', spark: '#e45dae', halo: '#a42f86',
      smoke: cache(c => blastCloud(c, '#3d223d', '#a24485'))
    }
  };
  const paperShard = new Path2D('M-5-7 5-5 3 0 5 5-2 8-4 3Z');

  function blastCloud(c, dark, lit) {
    const wisps = [
      [-31, 2, 33, .75], [-7, -25, 39, .89], [22, -12, 46, .83],
      [28, 23, 36, .67], [-11, 26, 39, .76], [-12, -2, 48, .63]
    ];
    for (const [x, y, size, opacity] of wisps) {
      const gradient = c.createRadialGradient(x - size * .14, y - size * .23, 1, x, y, size);
      gradient.addColorStop(0, lit + 'b4');
      gradient.addColorStop(.54, dark + 'd8');
      gradient.addColorStop(1, dark + '00');
      c.globalAlpha = opacity;
      oval(c, x, y, size, size * .89, gradient);
    }
  }

  function target(entity, time, difficulty = 0) {
    const {x, y, r, type} = entity;
    const phase = Number(entity.id) || 0;
    const mist = type === 'trap' && ['mist', 'poison', 'miasma'].includes(entity.variant);
    const variant = type === 'elixir' && entity.variant === 'herb' ? 'herb' : type;
    const sprite = sprites[mist ? 'mist' : variant];
    if (!sprite || !Number.isFinite(r) || r <= 0) return;
    const size = atlasSize * r / 42;
    const rotation = Math.sin(entity.angle || 0) * (type === 'skull' ? .26 : .4);
    const breath = reduced.matches ? 1 : 1 + Math.sin(time * 3 + phase) * .035;
    context.save();
    context.translate(x, y);
    context.rotate(mist ? 0 : rotation);
    context.scale(breath, breath);
    if (type === 'elixir') {
      const twinkle = .53 + .27 * Math.sin(time * 3.6 + phase);
      glow(context, 0, 0, r * 1.7, '#46e5b4', twinkle);
    }
    if (type === 'trap') {
      oval(context, 0, 0, r * 1.05, r * 1.05, null, '#ff965168', 1);
    }
    context.drawImage(sprite, -size / 2, -size / 2, size, size);
    if (type === 'skull' && difficulty >= 4) {
      oval(context, 0, 0, r * 1.1, r * 1.1, null, '#b88bff53', 1);
    }
    context.restore();
  }

  function sword(x, y, angle, alpha = 1) {
    if (alpha <= 0) return;
    const blade = Art.large[0][1];
    const width = 31;
    const height = width * blade.height / blade.width;
    context.save();
    context.globalAlpha *= clamp(alpha);
    context.translate(x, y);
    context.rotate(angle - halfPi);
    context.globalCompositeOperation = 'lighter';
    context.drawImage(Art.lights[0], -34, -69, 68, 112);
    context.globalCompositeOperation = 'source-over';
    context.drawImage(blade, -width / 2, -height * .81, width, height);
    oval(context, 0, 0, 2.3, 2.3, '#f2fff2', null);
    context.restore();
  }

  function trail(points, time) {
    if (points.length < 2) return;
    const ageLimit = reduced.matches ? .13 : .27;
    context.save();
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.globalCompositeOperation = 'lighter';
    for (let index = 1; index < points.length; index++) {
      const from = points[index - 1];
      const to = points[index];
      const stamp = to.t ?? to.time ?? time;
      const fade = clamp(1 - (time - stamp) / ageLimit);
      if (fade <= 0) continue;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const distance = Math.hypot(dx, dy);
      if (distance < .8) continue;
      const width = 2 + 10 * fade;
      const normalX = -dy / distance * width;
      const normalY = dx / distance * width;
      context.globalAlpha = fade * .28;
      context.beginPath();
      context.moveTo(from.x + normalX * .55, from.y + normalY * .55);
      context.lineTo(to.x + normalX, to.y + normalY);
      context.lineTo(to.x - normalX * .62, to.y - normalY * .62);
      context.lineTo(from.x - normalX * .33, from.y - normalY * .33);
      context.closePath();
      context.fillStyle = mint;
      context.fill();
      context.globalAlpha = fade * .9;
      context.lineWidth = .8 + fade * 1.9;
      context.strokeStyle = '#d9fff2';
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.stroke();
    }
    context.restore();
  }

  function effect(event, time) {
    const location = event.target || event;
    const x = event.x ?? location.x;
    const y = event.y ?? location.y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const kind = event.type;
    const spell = event.spell ?? event.index ?? 0;
    const modeByEvent = {
      kill: {color: violet, lifetime: .68, particles: 17},
      elixir: {color: mint, lifetime: .8, particles: 14},
      trap: {lifetime: 1.18, particles: 58},
      hurt: {color: event.blocked ? '#8de7ed' : '#ee747c', lifetime: .62, particles: 14},
      realm: {color: gold, lifetime: 1.15, particles: 42},
      cast: {color: colors[spell] || mint, lifetime: .62, particles: 24}
    };
    const style = modeByEvent[kind];
    if (!style) return;
    const count = reduced.matches ? Math.ceil(style.particles / 3) : style.particles;
    const seeds = Array.from({length: count}, (_, index) => ({
      angle: kind === 'trap' ? tau * (index + Math.random() * .9) / count : Math.random() * tau,
      speed: .28 + Math.random() * .72,
      size: 1.5 + Math.random() * 5.4
    }));
    effects.push({
      kind, spell, x, y, time, seeds, ...style,
      blast: kind === 'trap' ? (['mist', 'poison', 'miasma'].includes(location.variant) ? 'mist' : 'fire') : null,
      radius: event.radius ?? event.r ?? location.r ?? 36,
      angle: event.angle ?? location.angle ?? -Math.PI / 4,
      shape: event.shape,
      length: event.length ?? 190,
      spread: event.spread ?? 20
    });
    if (effects.length > 40) effects.shift();
  }

  function shatter(fx, age, fade) {
    const size = atlasSize * fx.radius / 42;
    const sprite = sprites.skull;
    context.save();
    context.rotate(fx.angle);
    for (const side of [-1, 1]) {
      context.save();
      context.translate(0, side * (5 + 83 * age));
      context.rotate(side * age * 1.9);
      context.beginPath();
      context.rect(-size / 2, side < 0 ? -size / 2 : 0, size, size / 2);
      context.clip();
      context.globalAlpha *= fade * .86;
      context.drawImage(sprite, -size / 2, -size / 2, size, size);
      context.restore();
    }
    context.restore();
  }

  function arc(radius, alpha, color, width) {
    context.save();
    context.globalAlpha *= clamp(alpha);
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    context.arc(0, 0, radius, 0, tau);
    context.stroke();
    context.restore();
  }

  function ray(x, y, dx, dy, color, width) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + dx, y + dy);
    context.stroke();
  }

  function storm(fx, fade) {
    context.save();
    context.globalAlpha *= fade;
    const measured = context.canvas.clientHeight || context.canvas.height / context.getTransform().a;
    const height = Math.max(fx.y, measured);
    for (const bolt of fx.seeds.slice(0, 4)) {
      const drift = Math.sin(bolt.angle);
      const width = fx.spread * (.45 + bolt.speed * .55);
      context.beginPath();
      context.moveTo(drift * width, -fx.y);
      for (let i = 1; i <= 18; i++) {
        const bend = Math.sin(i * 1.68 + bolt.angle) * width * .78 + width * drift * .22;
        context.lineTo(bend, height * i / 18 - fx.y);
      }
      context.strokeStyle = '#fcb45945';
      context.lineWidth = 10;
      context.stroke();
      context.strokeStyle = '#ffe4ab';
      context.lineWidth = 1.6;
      context.stroke();
    }
    context.restore();
  }

  function swordBeams(fx, fade, reach) {
    const offsets = fx.shape === 'fan' ? [-.39, 0, .39] : [0];
    const distance = Math.max(1, fx.length * reach);
    const baseWidth = fx.spread * (fx.shape === 'fan' ? .53 : .77);
    for (const offset of offsets) {
      context.save();
      context.rotate(fx.angle + offset);
      context.globalAlpha *= fade;
      const color = linear(context, 0, 0, distance, 0, [
        [0, fx.color + '00'], [.3, fx.color + '65'], [.87, fx.color + 'df'], [1, '#fff7cb']
      ]);
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(0, 0);
      context.quadraticCurveTo(distance * .55, -baseWidth, distance, 0);
      context.quadraticCurveTo(distance * .55, baseWidth, 0, 0);
      context.fill();
      ray(distance * .55, 0, distance * .46, 0, '#f5fff1', .65 + fade);
      context.restore();
    }
  }

  function formation(radius, spin, fx, fade) {
    arc(radius, fade * .85, fx.color, 1.65);
    arc(Math.max(1, radius * .9), fade * .57, '#f3ffe5', .9);
    const count = fx.kind === 'realm' ? 12 : 8;
    context.save();
    context.rotate(spin);
    context.globalAlpha *= fade * .66;
    const outer = radius * 1.08;
    const inner = radius * .8;
    for (let index = 0; index < count; index++) {
      context.rotate(tau / count);
      fillPath(context, 'M0 ' + -outer + 'l3 5-3 5-3-5ZM0 ' + -inner + 'v5',
        fx.color, fx.color, 1.06);
    }
    context.restore();
  }

  function paintTrapBlast(fx, age) {
    const palette = blastPalettes[fx.blast];
    const canvasWidth = context.canvas.clientWidth || context.canvas.width / context.getTransform().a;
    const canvasHeight = context.canvas.clientHeight || context.canvas.height / context.getTransform().d;
    const extent = Math.min(430, Math.max(170, fx.radius * 5.4, Math.min(canvasWidth, canvasHeight) * .48));
    context.save();
    context.translate(fx.x, fx.y);

    if (reduced.matches) {
      const fade = (1 - clamp(age / .8)) ** 2;
      glow(context, 0, 0, extent * .68, palette.halo, fade * .63);
      glow(context, 0, 0, extent * .31, palette.core, fade * .55);
      arc(extent * .59, fade * .67, palette.rim, 2);
      arc(extent * .54, fade * .32, palette.spark, 1);
      context.restore();
      return;
    }

    // Draw the lingering cloud behind the bright edge of the blast.
    const smokeAge = clamp((age - .04) / 1.14);
    const smokeFade = clamp(smokeAge * 7) * (1 - smokeAge) ** 1.35;
    for (let index = 0; index < 7; index++) {
      const seed = fx.seeds[Math.floor(index * fx.seeds.length / 7)];
      const offset = extent * (.06 + smokeAge * .46) * seed.speed;
      const size = extent * (.63 + smokeAge * .61) * (.7 + seed.speed * .3);
      context.save();
      context.translate(Math.cos(seed.angle) * offset, Math.sin(seed.angle) * offset - extent * smokeAge * .13);
      context.rotate(seed.angle + smokeAge * .7);
      context.globalAlpha *= smokeFade * (fx.blast === 'mist' ? .78 : .68);
      context.drawImage(palette.smoke, -size / 2, -size / 2, size, size);
      context.restore();
    }

    context.globalCompositeOperation = 'lighter';
    const flare = (1 - clamp(age / .28)) ** 1.65;
    if (flare > 0) {
      const diameter = extent * (.19 + .23 * clamp(age / .28));
      glow(context, 0, 0, extent * .67, palette.halo, flare);
      glow(context, 0, 0, diameter * 1.45, palette.rim, flare * .95);
      glow(context, 0, 0, diameter * .83, palette.core, flare);
      context.save();
      context.globalAlpha *= flare * .92;
      oval(context, 0, 0, diameter * .2, diameter * .17, palette.core);
      context.restore();
    }

    // Two expanding fronts, with a hot first edge and a softer trailing wake.
    const wave = clamp(age / .76);
    const radius = extent * (.12 + .88 * (1 - (1 - wave) ** 2.4));
    const waveFade = (1 - wave) ** 1.25;
    arc(radius, waveFade * .49, palette.halo, 11 * waveFade + 1);
    arc(radius, waveFade * .95, palette.rim, 3.5 * waveFade + .7);
    arc(radius * .96, waveFade * .76, palette.core, 1.45);
    const echo = clamp((age - .075) / .83);
    if (age >= .075) {
      const echoRadius = extent * (.06 + .81 * (1 - (1 - echo) ** 2.2));
      arc(echoRadius, (1 - echo) ** 1.6 * .44, palette.spark, 5 * (1 - echo) + 1);
    }

    const sparkAge = clamp(age / .94);
    const sparkFade = (1 - sparkAge) ** 1.2;
    const travel = (1 - (1 - sparkAge) ** 2.8) * extent;
    if (sparkFade > 0) {
      for (const seed of fx.seeds) {
        const dx = Math.cos(seed.angle), dy = Math.sin(seed.angle);
        const distance = (travel + 8) * (.32 + seed.speed * .88);
        const x = dx * distance, y = dy * distance + extent * .16 * sparkAge ** 2;
        const length = (seed.size * 3 + extent * .075) * (.36 + seed.speed * .64) * sparkFade;
        context.save();
        context.globalAlpha *= sparkFade * (.43 + seed.speed * .57);
        ray(x - dx * length, y - dy * length, dx * length, dy * length, palette.spark, 1.7 + seed.size * .29);
        ray(x - dx * length * .43, y - dy * length * .43, dx * length * .43, dy * length * .43, palette.core, .65 + seed.speed * .89);
        context.restore();
      }
    }

    // Talisman paper tumbles through the sparks. Poison only leaves luminous flecks.
    if (fx.blast === 'fire') {
      context.globalCompositeOperation = 'source-over';
      const shardAge = clamp(age / 1.13);
      const shardFade = (1 - shardAge) ** .82;
      const shardDistance = extent * (1 - (1 - shardAge) ** 2);
      for (let index = 1; index < fx.seeds.length; index += 4) {
        const seed = fx.seeds[index];
        const reach = shardDistance * (.33 + seed.speed * .47);
        context.save();
        context.translate(Math.cos(seed.angle) * reach, Math.sin(seed.angle) * reach + extent * shardAge ** 2 * .21);
        context.rotate(seed.angle + age * (3 + seed.speed * 7));
        const scale = (.5 + seed.size * .13) * (1 - shardAge * .28);
        context.scale(scale, scale);
        context.globalAlpha *= shardFade;
        context.fillStyle = index % 3 ? '#f9a965' : '#b96547';
        context.fill(paperShard);
        context.strokeStyle = palette.rim;
        context.lineWidth = .9;
        context.stroke(paperShard);
        context.restore();
      }
    }
    context.restore();
  }

  function paintEffects(time) {
    for (let index = effects.length - 1; index >= 0; index--) {
      const fx = effects[index];
      const age = time - fx.time;
      const fraction = clamp(age / fx.lifetime);
      if (fraction >= 1) {
        effects.splice(index, 1);
        continue;
      }
      if (fx.kind === 'trap') {
        paintTrapBlast(fx, Math.max(0, age));
        continue;
      }
      const fade = (1 - fraction) ** 1.45;
      const expansion = 1 - (1 - fraction) ** 3;
      const major = fx.kind === 'realm';
      const reach = major ? Math.max(160, fx.radius * 5.4) :
        fx.kind === 'cast' ? Math.max(75, fx.radius) : fx.radius * 2.6;
      const radius = Math.max(4, reach * expansion);

      context.save();
      context.translate(fx.x, fx.y);
      if (fx.kind === 'kill' && !reduced.matches) shatter(fx, age, fade);
      context.globalCompositeOperation = 'lighter';
      glow(context, 0, 0, radius * (major ? 1 : .75), fx.color, fade * (major ? .62 : .45));
      if (fx.kind === 'cast' && fx.shape === 'bolt') {
        storm(fx, fade);
      } else if (fx.kind === 'cast' && ['line', 'fan'].includes(fx.shape)) {
        swordBeams(fx, fade, expansion);
      } else if (fx.kind === 'realm' || fx.kind === 'cast' && ['circle', 'shield'].includes(fx.shape)) {
        formation(radius, age * 3.2, fx, fade);
      } else {
        arc(radius, fade * .88, fx.color, major ? 3.6 : 1.35);
        if (major || fx.kind === 'elixir') arc(radius * .66, fade * .4, '#fff7c3', 1);
      }
      context.globalAlpha *= fade;
      for (const seed of fx.seeds) {
        const speed = radius * seed.speed;
        const px = Math.cos(seed.angle) * speed;
        const py = Math.sin(seed.angle) * speed + (fx.kind === 'elixir' ? -30 * fraction : 19 * fraction ** 2);
        const length = seed.size * (major ? 2.5 : 1.7);
        const tipX = Math.cos(seed.angle) * length;
        const tipY = Math.sin(seed.angle) * length;
        ray(px, py, tipX, tipY, fx.color, .8 + seed.speed * 1.75);
      }
      if (fx.kind === 'kill') {
        const span = (28 + fx.radius * 1.8) * (1 - fraction * .36);
        const dx = Math.cos(fx.angle) * span;
        const dy = Math.sin(fx.angle) * span;
        ray(-dx, -dy, dx * 2, dy * 2, fx.color, 5 * fade);
        ray(-dx, -dy, dx * 2, dy * 2, '#f2fff1', Math.max(.2, 2 * fade));
      }
      context.restore();
    }
  }

  return {target, sword, trail, effect, paintEffects};
}

;
// Cosmetic previews. The original sword renderer stays in charge of the blade,
// and the combat engine remains the only source of hit areas and spell costs.
function createCombatStances(context, drawBaseSword) {
  const fullCircle = Math.PI * 2;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function flankingSwords(x, y, angle, alpha, scale) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    for (const side of [-1, 1]) {
      context.save();
      context.translate(-7 * scale, side * 18 * scale);
      context.rotate(side * .13);
      context.scale(.81, .81);
      drawBaseSword(0, 0, 0, alpha * .83);
      context.restore();
    }
    context.restore();
  }

  function bladeFormation(x, y, time, alpha, scale) {
    const radius = 46 * scale;
    const seal = Art.seals[1].at(-1);
    const sword = Art.small[1].at(-1);
    const sealSize = radius * 2.36;
    context.save();
    context.translate(x, y);
    context.globalCompositeOperation = 'lighter';
    context.save();
    context.rotate(-time * .25);
    context.globalAlpha *= alpha * .76;
    context.drawImage(seal, -sealSize / 2, -sealSize / 2, sealSize, sealSize);
    context.restore();

    context.save();
    context.globalAlpha *= alpha * .62;
    context.strokeStyle = '#ffd289';
    context.lineWidth = 1.1;
    for (let plane = 0; plane < 3; plane++) {
      const rotation = plane * Math.PI / 3 + time * .27;
      context.beginPath();
      context.ellipse(0, 0, radius, radius * .43, rotation, 0, fullCircle);
      context.stroke();
    }
    context.restore();

    context.globalAlpha *= alpha * .87;
    for (let blade = 0; blade < 8; blade++) {
      const azimuth = blade * fullCircle / 8 + time * .84;
      context.save();
      context.rotate(azimuth);
      context.translate(radius * .9, 0);
      context.rotate(-Math.PI / 2 + .19);
      context.drawImage(sword, -4 * scale, -10 * scale, 8 * scale, 20 * scale);
      context.restore();
    }
    context.restore();
  }

  function bladeLightning(x, y, angle, time, alpha) {
    // The shared sprite's exposed blade runs from x=-42 to +11 relative to
    // the cursor. Draw the charge over that span, leaving the hilt visible.
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.globalCompositeOperation = 'lighter';
    context.globalAlpha *= alpha;

    context.save();
    context.globalAlpha *= .62;
    context.drawImage(Art.gold, -48, -17, 67, 34);
    context.restore();

    const path = new Path2D();
    let boltY = -2;
    path.moveTo(-42, boltY);
    const phase = time * 17;
    for (let segment = 1; segment <= 10; segment++) {
      const at = -42 + segment * 5.25;
      boltY = segment === 10 ? 0 : Math.sin(segment * 6.4 + phase) * 3.3 +
        (segment % 2 ? 2.2 : -2.2);
      path.lineTo(at, boltY);
      if (segment === 2 || segment === 5 || segment === 7) {
        const side = segment % 2 ? 1 : -1;
        path.moveTo(at, boltY);
        path.lineTo(at + 3.8, boltY + side * 6);
        path.lineTo(at + 9, boltY + side * (7.5 + Math.sin(phase + segment) * 2.5));
        path.moveTo(at, boltY);
      }
    }
    context.lineJoin = 'round';
    context.lineCap = 'round';
    for (const [thickness, color] of [
      [7.2, '#ffb13c35'],
      [3.4, '#ffd646b0'],
      [1.28, '#fff2a9']
    ]) {
      context.lineWidth = thickness;
      context.strokeStyle = color;
      context.stroke(path);
    }
    context.restore();
  }

  function shieldRing(x, y, angle, time, alpha, scale) {
    const radius = 39 * scale;
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.translate(-24, 0);
    context.globalCompositeOperation = 'lighter';
    const fade = context.globalAlpha * alpha;
    const rim = context.createLinearGradient(-radius, -radius, radius, radius);
    rim.addColorStop(0, '#9cfff4');
    rim.addColorStop(.55, '#53addcaa');
    rim.addColorStop(1, '#bef9ff');
    context.beginPath();
    context.arc(0, 0, radius, 0, fullCircle);
    context.globalAlpha = fade * .24;
    context.lineWidth = 6;
    context.strokeStyle = '#4ecbe2';
    context.stroke();
    context.globalAlpha = fade * .91;
    context.lineWidth = 1.6;
    context.strokeStyle = rim;
    context.stroke();

    const sweep = time * 1.4 - Math.PI / 3;
    context.globalAlpha = fade * .72;
    context.drawImage(Art.lights[2], radius * Math.cos(sweep) - 9, radius * Math.sin(sweep) - 9, 18, 18);
    context.restore();
  }

  return function draw({x, y, angle, slot, time, alpha = 1, width, height}) {
    if (slot === 0) {
      drawBaseSword(x, y, angle, alpha);
      return;
    }
    const scale = Math.max(.76, Math.min(1, Math.min(width || 600, height || 600) / 500));
    const motionTime = reducedMotion.matches ? 0 : time;
    if (slot === 1) flankingSwords(x, y, angle, alpha, scale);
    if (slot === 2) bladeFormation(x, y, motionTime, alpha, scale);
    if (slot === 4) shieldRing(x, y, angle, motionTime, alpha, scale);
    drawBaseSword(x, y, angle, alpha);
    if (slot === 3) bladeLightning(x, y, angle, motionTime, alpha);
  };
}

;
function createCombatSound() {
  const limits = {
    kill: .06, elixir: .14, trap: .25, hurt: .18,
    realm: .5, cast: .075, lowMana: .42, end: .38
  };
  const MAX_VOICES = 22;
  const voices = new Set();
  const last = new Map();
  let context, master, grain, limiter;
  let enabled = false;
  let destroyed = false;
  let revision = 0;

  function createContext() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    context = new Audio();
    master = context.createGain();
    master.gain.value = .57;
    limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -17;
    limiter.knee.value = 16;
    limiter.ratio.value = 5;
    limiter.attack.value = .004;
    limiter.release.value = .16;
    master.connect(limiter).connect(context.destination);

    // A small reusable air buffer. Tilt the noise spectrum away from
    // sharp high frequencies so several quick hits remain comfortable.
    grain = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = grain.getChannelData(0);
    let smooth = 0;
    for (let i = 0; i < samples.length; i++) {
      const white = Math.random() * 2 - 1;
      smooth += .37 * (white - smooth);
      samples[i] = smooth * .7 + white * .3;
    }
    return true;
  }

  function retire(voice, cut) {
    if (!voices.delete(voice)) return;
    voice.source.onended = null;
    if (cut) {
      try { voice.source.stop(); } catch (_) { /* Already ended */ }
    }
    for (const node of voice.nodes) node.disconnect();
  }

  function clearVoices() {
    for (const voice of voices) retire(voice, true);
    last.clear();
  }

  async function enable(flag) {
    const run = ++revision;
    if (destroyed) return false;
    enabled = Boolean(flag);
    try {
      if (!enabled) {
        clearVoices();
        if (context?.state === 'running') await context.suspend();
        return false;
      }
      if (!context && !createContext()) {
        enabled = false;
        return false;
      }
      if (!document.hidden && context.state !== 'running') await context.resume();
      return run === revision && enabled && context.state === 'running';
    } catch (_) {
      if (run === revision) enabled = false;
      return false;
    }
  }

  function onVisibility() {
    if (!enabled || !context) return;
    if (document.hidden) {
      clearVoices();
      context.suspend().catch(() => {});
    } else context.resume().catch(() => {});
  }

  function onHide(event) {
    if (!event.persisted) destroy();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    enabled = false;
    revision++;
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onHide);
    clearVoices();
    if (context && context.state !== 'closed') context.close().catch(() => {});
    context = master = grain = limiter = null;
  }

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onHide);

  function voice({t, from, to, duration, level, wave='sine', pan=0, attack=.006, priority=0}) {
    if (voices.size >= MAX_VOICES) {
      if (!priority) return;
      const expendable = [...voices].find(item => item.priority < priority);
      if (!expendable) return;
      retire(expendable, true);
    }
    const gain = context.createGain();
    const nodes = [gain];
    let source;
    let pitch;
    if (wave === 'air') {
      source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = .94;
      source.buffer = grain;
      source.loop = true;
      source.connect(filter).connect(gain);
      nodes.push(filter);
      pitch = filter.frequency;
    } else {
      source = context.createOscillator();
      source.type = wave;
      source.connect(gain);
      pitch = source.frequency;
    }
    pitch.setValueAtTime(from, t);
    if (to !== from) pitch.exponentialRampToValueAtTime(to, t + duration * .7);
    gain.gain.setValueAtTime(.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, t + duration);

    if (pan && context.createStereoPanner) {
      const stereo = context.createStereoPanner();
      stereo.pan.value = pan;
      gain.connect(stereo).connect(master);
      nodes.push(stereo);
    } else gain.connect(master);
    nodes.push(source);
    const active = {source, nodes, priority};
    voices.add(active);
    source.onended = () => retire(active, false);
    if (wave === 'air') source.start(t, Math.random() * .9);
    else source.start(t);
    source.stop(t + duration + .008);
  }

  function event(detail) {
    if (!context || context.state !== 'running' || !enabled || document.hidden || !detail) return;
    const type = detail.type;
    if (!Object.prototype.hasOwnProperty.call(limits, type)) return;
    const now = context.currentTime;
    if (now - (last.get(type) ?? -Infinity) < limits[type]) return;
    if (type === 'end' && now - (last.get('trap') ?? -Infinity) < .6) return;
    last.set(type, now);

    const t = now + .007;
    const spread = Number.isFinite(detail.pan)
      ? Math.min(1, Math.max(-1, detail.pan))
      : (Math.random() - .5) * .36;
    const shift = 1 + (Math.random() - .5) * .05;
    const priority = type === 'trap' || type === 'realm' || type === 'end' ? 2
      : type === 'elixir' || type === 'hurt' ? 1 : 0;
    function tone(from, to, duration, level, {delay=0, wave='sine', pan=spread, attack=.006}={}) {
      voice({t:t+delay, from:from*shift, to:to*shift, duration, level, wave, pan, attack, priority});
    }
    function air(from, to, duration, level, options={}) {
      tone(from, to, duration, level, {...options, wave:'air'});
    }
    function chime(frequency, level, delay=0, pan=spread) {
      tone(frequency*1.006, frequency, .48, level, {delay, pan, attack:.008});
      tone(frequency*2.77, frequency*2.75, .2, level*.37, {delay, pan});
    }

    if (type === 'kill') {
      const combo = Number.isFinite(detail.combo) ? detail.combo : 1;
      const root = [587, 698, 784, 880, 1047][Math.max(0, Math.min(4, Math.trunc(combo) - 1))];
      air(3400, 710, .135, .145, {attack:.012});
      tone(188, 120, .095, .13, {wave:'triangle'});
      tone(root*1.025, root, .24, .09, {delay:.023});
    } else if (type === 'elixir') {
      air(770, 2750, .21, .115, {attack:.045});
      chime(523.25, .095, .008);
      chime(783.99, .095, .064, -spread);
      chime(1046.5, .065, .132);
    } else if (type === 'trap') {
      air(2800, 180, .23, .24, {attack:.018, pan:0});
      tone(196, 45, .49, .22, {wave:'triangle', pan:0, attack:.024});
      tone(146, 70, .64, .13, {delay:.04, pan:-.2});
      tone(154, 72, .58, .09, {delay:.05, pan:.2});
      air(325, 94, .7, .17, {delay:.065, attack:.12});
    } else if (type === 'hurt') {
      air(1100, 360, .18, .14);
      tone(220, 122, .2, .105, {wave:'triangle'});
    } else if (type === 'realm') {
      tone(146.8, 146.2, .91, .14, {pan:0, attack:.035});
      for (const [index, frequency] of [293.66, 440, 587.33, 698.46, 880].entries()) {
        chime(frequency, .113 - index*.011, index*.088, index % 2 ? .24 : -.24);
      }
      air(380, 1650, .67, .115, {attack:.12});
    } else if (type === 'lowMana') {
      tone(278, 183, .17, .075, {wave:'triangle'});
      tone(196, 163, .125, .048, {delay:.08});
    } else if (type === 'end') {
      chime(293.66, .095, .035);
      chime(220, .089, .135);
      tone(146.8, 144, .76, .105, {delay:.23, attack:.055});
    } else if (type === 'cast') {
      const selected = detail.spell ?? detail.index ?? 0;
      switch (selected) {
        case 1:
          for (const [index, frequency] of [1174, 1396, 1760].entries()) {
            const delay = index*.045;
            tone(frequency, frequency*.76, .2, .075, {delay, pan:index*.32-.32});
          }
          air(2300, 4650, .29, .155, {attack:.055});
          break;
        case 2:
          tone(196, 110, .43, .19, {wave:'triangle', attack:.018, pan:0});
          chime(293.66, .12, .02, -.32);
          chime(440, .095, .07, .32);
          air(620, 1500, .37, .14, {attack:.09});
          break;
        case 3:
          air(4850, 420, .25, .19, {attack:.014, pan:0});
          air(1080, 175, .51, .22, {delay:.05, attack:.054, pan:-spread});
          tone(145, 66, .58, .18, {pan:0, attack:.04});
          tone(526, 330, .31, .055, {delay:.048});
          break;
        case 4:
          air(390, 2060, .47, .13, {attack:.11});
          chime(698.46, .115, .05, -.2);
          chime(1046.5, .09, .13, .2);
          tone(523.25, 523.25, .43, .071, {attack:.08});
          break;
        default:
          air(950, 2900, .27, .14, {attack:.06});
          tone(350, 708, .18, .071, {wave:'triangle'});
      }
    }
  }

  return {enable, event, destroy};
}

;
function createBattle({ toggleCamera, onOpen, onClose, onStart, dismissPanel }) {
  const $ = id => document.getElementById(id);
  const root = $('battle');
  const canvas = $('battle-stage');
  const ctx = canvas.getContext('2d');
  const background = $('battle-background');
  const footer = $('battle-footer');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = createCombatSound();
  const art = createCombatArt(ctx);
  const drawStance = createCombatStances(ctx, art.sword);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const engine = new CombatEngine({ onEvent });
  const swordColors = ['#8df0cf','#83f8e1','#ffe1a0','#ffcc7a','#b6e8ff'];
  const clampPoint = (x, y) => ({ x: clamp(x, 9, width - 9), y: clamp(y, 9, height - 9) });

  let phase = 'closed';
  let cameraPhase = 'off';
  let width = 640, height = 480, resolution = 1;
  let animation = 0, lastFrame = 0, visualTime = 0, nextHudTime = 0;
  let finishAt = 0, noticeTimer = 0, comboUntil = 0, lastWarning = -5;
  let shakeStarted = -Infinity;
  let audioEnabled = false, record = 0, previousFocus;
  let cursor = { x: 320, y: 264 }, angle = -Math.PI / 3;
  let charge = null, pointer = null, handPoint = null, lastHandTime = 0, quietHandUntil = 0;
  const trail = [];

  try { record = Number(localStorage.getItem('qingyuan.combat.record')) || 0; } catch {}

  const spellButtons = COMBAT_SPELLS.map((spell, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'combat-spell';
    button.setAttribute('aria-pressed', 'false');
    button.title = spell.tip + ' · ' + spell.cost + ' 灵力';
    button.innerHTML = '<svg class="ui-icon" aria-hidden="true"><use href="#icon-form-' + index +
      '"/></svg><span><strong></strong><small></small></span><kbd aria-hidden="true">' + (index + 1) + '</kbd>';
    button.querySelector('strong').textContent = spell.name;
    button.querySelector('small').textContent = spell.cost + ' 灵力';
    button.addEventListener('click', () => {
      select(index);
      if (phase === 'playing') canvas.focus({ preventScroll: true });
    });
    $('battle-spells').append(button);
    return button;
  });

  for (let i = 0; i < engine.maxHealth; i++) $('battle-health').append(document.createElement('i'));
  const healthGems = Array.from($('battle-health').children);

  function setNotice(message, tone = '', duration = 1.65) {
    const banner = $('battle-event');
    banner.textContent = message;
    banner.dataset.tone = tone;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { banner.textContent = ''; }, duration * 1000);
  }

  function onEvent(event) {
    sound.event({ ...event, pan: Number.isFinite(event.x) ? (event.x / width - .5) * 1.6 : 0 });
    art.effect(event, visualTime);
    switch (event.type) {
      case 'kill':
        if (event.combo > 1) {
          $('battle-combo').textContent = event.combo + ' 连斩';
          comboUntil = visualTime + 1.1;
        }
        break;
      case 'elixir':
        setNotice(event.amount > 0 ? '灵力恢复 +' + Math.round(event.amount) : '灵力已满', '', .9);
        break;
      case 'realm':
        setNotice('突破 · ' + event.realm.name, '', 2.1);
        break;
      case 'hurt':
        if (!event.blocked) {
          $('battle-combo').textContent = '';
          setNotice('骷髅逃脱 · 护体受损', 'warning');
        }
        break;
      case 'lowMana':
        if (visualTime - lastWarning > .58) {
          const name = COMBAT_SPELLS[event.spell]?.name || '挥剑';
          setNotice('灵力不足，无法使用「' + name + '」', 'warning');
          lastWarning = visualTime;
        }
        break;
      case 'cast':
        if (event.shape === 'shield') setNotice('护体剑盾已展开', '', 1);
        break;
      case 'trap':
        shakeStarted = visualTime;
        setNotice(event.target?.variant === 'mist' ? '触发毒瘴' : '触发爆炸符', 'warning', 1.25);
        break;
      case 'end':
        cancelInput();
        finishAt = visualTime + (event.reason === 'trap'
          ? (reducedMotion.matches ? .52 : 1.15)
          : (reducedMotion.matches ? .16 : .83));
        setPhase('finishing');
        break;
    }
    refresh();
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const nextWidth = Math.round(bounds.width), nextHeight = Math.round(bounds.height);
    cursor = { x: cursor.x * nextWidth / width, y: cursor.y * nextHeight / height };
    width = nextWidth;
    height = nextHeight;
    resolution = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2_500_000 / (width * height)));
    canvas.width = Math.max(1, Math.round(width * resolution));
    canvas.height = Math.max(1, Math.round(height * resolution));
    engine.resize(width, height);
    trail.length = 0;
    handPoint = null;
  }

  function refresh() {
    const realm = COMBAT_REALMS[engine.realmIndex];
    const upcoming = COMBAT_REALMS[engine.realmIndex + 1];
    const mana = Math.floor(engine.mana + .001);
    const manaBar = $('battle-mana'), xpBar = $('battle-xp');
    manaBar.max = engine.maxMana;
    manaBar.value = engine.mana;
    $('battle-mana-text').textContent = mana + '/' + engine.maxMana;
    xpBar.max = upcoming ? upcoming.xp - realm.xp : 1;
    xpBar.value = upcoming ? engine.xp - realm.xp : 1;
    $('battle-xp-text').textContent = upcoming ? xpBar.value + '/' + xpBar.max : '圆满';
    $('battle-realm').textContent = realm.name;
    $('battle-score').textContent = engine.score;
    $('battle-kills').textContent = engine.kills;
    const seconds = Math.floor(engine.time);
    $('battle-time').textContent = [Math.floor(seconds / 60), seconds % 60]
      .map(value => String(value).padStart(2, '0')).join(':');
    $('battle-health').setAttribute('aria-label', '护体 ' + engine.health + ' / ' + engine.maxHealth);
    $('battle-vitality').classList.toggle('shielded', engine.shield > 0);
    healthGems.forEach((gem, index) => gem.classList.toggle('depleted', index >= engine.health));
    spellButtons.forEach((button, index) => {
      const chosen = index === engine.spell;
      button.setAttribute('aria-pressed', String(chosen));
      button.classList.toggle('low', engine.mana < COMBAT_SPELLS[index].cost);
      button.dataset.cooling = String(chosen && engine.cooldown > 0);
    });
  }

  function draw() {
    applyShake();
    ctx.setTransform(resolution, 0, 0, resolution, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (phase === 'intro') return;
    for (const target of engine.targets) art.target(target, visualTime, engine.realmIndex);
    art.trail(trail, visualTime);
    art.paintEffects(visualTime);
    if (phase !== 'playing') return;
    drawStance({
      x: cursor.x, y: cursor.y, angle, alpha: .93,
      slot: engine.spell, time: visualTime, width, height
    });
    if (charge) {
      const fraction = chargeFraction();
      const radius = 21 + 22 * fraction;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cursor.x, cursor.y, radius, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * fraction);
      ctx.lineWidth = 2;
      ctx.strokeStyle = swordColors[engine.spell];
      ctx.shadowBlur = 11;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.stroke();
      ctx.restore();
    }
  }

  function applyShake() {
    const elapsed = visualTime - shakeStarted;
    const length = .58;
    if (reducedMotion.matches || elapsed >= length || phase !== 'finishing') {
      if (canvas.style.transform) canvas.style.transform = background.style.transform = '';
      return;
    }
    const decay = (1 - elapsed / length) ** 2;
    const strength = Math.min(28, Math.min(width, height) * .046) * decay;
    const x = (Math.cos(elapsed * 61) * .78 + Math.sin(elapsed * 131) * .22) * strength;
    const y = (Math.sin(elapsed * 79 + .6) * .49 + Math.sin(elapsed * 148) * .13) * strength;
    const translation = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    canvas.style.transform = translation;
    background.style.transform = translation + ` scale(${1 + decay * .08})`;
  }

  function frame(now) {
    animation = 0;
    if (phase === 'closed' || document.hidden) return;
    const dt = lastFrame ? clamp((now - lastFrame) / 1000, 0, .075) : 0;
    lastFrame = now;
    if (phase !== 'paused') visualTime += dt;
    if (phase === 'playing') engine.update(dt);
    if (phase === 'finishing' && visualTime >= finishAt) showResult();
    if (comboUntil && visualTime >= comboUntil) { $('battle-combo').textContent = ''; comboUntil = 0; }
    while (trail.length && visualTime - trail[0].t > .48) trail.shift();
    if (phase === 'playing' && visualTime >= nextHudTime) {
      refresh();
      nextHudTime = visualTime + .095;
    }
    draw();
    if (phase === 'playing' || phase === 'finishing' || phase === 'result' && visualTime < finishAt + 1.3) {
      animation = requestAnimationFrame(frame);
    }
  }

  function startFrames() {
    cancelAnimationFrame(animation);
    lastFrame = 0;
    animation = requestAnimationFrame(frame);
  }

  function setPhase(value) {
    phase = value;
    const inMatch = value === 'playing' || value === 'paused' || value === 'finishing';
    $('battle-status').hidden = !inMatch;
    $('battle-vitality').hidden = !inMatch;
    $('battle-pause').hidden = value !== 'playing';
    footer.hidden = value !== 'playing' && value !== 'finishing';
    $('battle-overlay').hidden = value === 'playing' || value === 'finishing' || value === 'closed';
    $('battle-intro').hidden = value !== 'intro';
    $('battle-paused').hidden = value !== 'paused';
    $('battle-result').hidden = value !== 'result';
    root.dataset.phase = value;
  }

  function open() {
    if (phase !== 'closed') return;
    previousFocus = document.activeElement;
    onOpen();
    if (!background.hasAttribute('src')) background.src = background.dataset.src;
    root.hidden = false;
    setPhase('intro');
    cancelInput();
    engine.reset();
    resize();
    refresh();
    startFrames();
    $('battle-start').focus({ preventScroll: true });
  }

  function close() {
    if (phase === 'closed') return;
    setPhase('closed');
    cancelAnimationFrame(animation);
    cancelInput();
    clearTimeout(noticeTimer);
    $('battle-event').textContent = $('battle-combo').textContent = '';
    root.hidden = true;
    onClose();
    if (previousFocus?.isConnected && previousFocus !== document.body) previousFocus.focus({ preventScroll: true });
    else $('battle-launch').focus({ preventScroll: true });
  }

  function start() {
    cancelInput();
    shakeStarted = -Infinity;
    engine.reset();
    engine.resize(width, height);
    art.reset?.();
    nextHudTime = 0;
    lastWarning = -5;
    trail.length = 0;
    cursor = { x: width * .5, y: height * .63 };
    angle = -Math.PI / 3;
    $('battle-event').textContent = $('battle-combo').textContent = '';
    setPhase('playing');
    refresh();
    setNotice('挥剑斩敌 · 避开陷阱', '', 1.8);
    startFrames();
    canvas.focus({ preventScroll: true });
    onStart();
  }

  function pause() {
    if (phase !== 'playing') return;
    cancelInput();
    cancelAnimationFrame(animation);
    setPhase('paused');
    $('battle-resume').focus({ preventScroll: true });
  }

  function resume() {
    if (phase !== 'paused') return;
    setPhase('playing');
    startFrames();
    canvas.focus({ preventScroll: true });
  }

  function showResult() {
    record = Math.max(record, engine.score);
    try { localStorage.setItem('qingyuan.combat.record', String(record)); } catch {}
    $('battle-reason').textContent = engine.reason === 'trap' ? '误击陷阱，灵阵已破。' : '护体耗尽，韩立暂避锋芒。';
    $('battle-final-realm').textContent = COMBAT_REALMS[engine.realmIndex].name;
    $('battle-final-kills').textContent = engine.kills;
    $('battle-final-score').textContent = engine.score;
    $('battle-final-best').textContent = record;
    $('battle-combo').textContent = '';
    setPhase('result');
    $('battle-restart').focus({ preventScroll: true });
  }

  function select(index) {
    if (phase !== 'playing') return;
    if (engine.spell === index) return;
    engine.select(index);
    const spell = COMBAT_SPELLS[index];
    if (spell) setNotice(spell.name + ' · ' + spell.tip, '', 1.4);
    refresh();
  }

  function move(target, hot = false) {
    const dx = target.x - cursor.x, dy = target.y - cursor.y;
    if (Math.hypot(dx, dy) > 5) {
      angle = Math.atan2(dy, dx);
      engine.aim(angle);
    }
    if (hot) {
      if (!trail.length || visualTime - trail.at(-1).t > .11) trail.length = 0;
      trail.push({ ...target, t: visualTime });
      if (trail.length > 30) trail.shift();
    }
    cursor = target;
  }

  function chargeFraction() {
    return clamp((performance.now() - charge.since) / 950, .12, 1);
  }

  function beginCharge(source) {
    if (phase === 'playing' && !charge) charge = { source, since: performance.now() };
  }

  function stopCharge(source, cast) {
    if (charge?.source !== source) return;
    const fraction = chargeFraction();
    charge = null;
    if (cast && phase === 'playing') engine.cast(cursor.x, cursor.y, fraction);
  }

  function cancelInput() {
    charge = pointer = handPoint = null;
    lastHandTime = quietHandUntil = 0;
  }

  function point(a, b) {
    if (phase !== 'playing' || pointer) return;
    const now = performance.now();
    const target = clampPoint(a * width, b * height);
    const gap = now - lastHandTime;
    lastHandTime = now;
    if (!handPoint || gap > 350 || charge || now < quietHandUntil) {
      handPoint = { ...target, time: now };
      move(target);
      return;
    }
    const threshold = Math.max(7, Math.min(width, height) * .021);
    const distance = Math.hypot(target.x - handPoint.x, target.y - handPoint.y);
    if (distance >= threshold && now - handPoint.time < 190) {
      const origin = handPoint;
      handPoint = { ...target, time: now };
      move(target, true);
      engine.strike(origin, target);
    } else {
      if (now - handPoint.time >= 160) handPoint = { ...target, time: now };
      move(target);
    }
  }

  function pinch(state) {
    if (phase !== 'playing' || pointer) return;
    if (state === 'start') beginCharge('hand');
    else {
      quietHandUntil = performance.now() + 155;
      handPoint = null;
      stopCharge('hand', state === 'release');
    }
  }

  function setCamera(value, label = '') {
    cameraPhase = value;
    const button = $('battle-camera');
    const status = value === 'off' ? '开启手势' : value === 'loading' ? '取消加载手势' : '关闭手势';
    button.title = label ? status + ' · ' + label : status;
    button.setAttribute('aria-label', status);
    button.setAttribute('aria-pressed', String(value !== 'off'));
    button.querySelector('span').textContent = value === 'active' ? '手势已开' : value === 'loading' ? '加载中' : '手势';
    $('battle-input').textContent = value === 'active'
      ? '快速挥动掌心扫击 · 保持手势换招 · 捏合蓄力，松指施法'
      : '按住划过目标扫击 · 长按原地或空格，松手发动所选招式';
    if (value === 'off') {
      stopCharge('hand', false);
      handPoint = null;
    }
  }

  canvas.addEventListener('pointerdown', event => {
    if (phase !== 'playing' || !event.isPrimary || event.button !== 0 || pointer) return;
    event.preventDefault();
    const target = clampPoint(event.clientX, event.clientY);
    pointer = { id: event.pointerId, origin: target, last: target, dragged: false, since: performance.now() };
    canvas.setPointerCapture(event.pointerId);
    canvas.focus({ preventScroll: true });
    move(target);
    beginCharge('pointer');
  });

  canvas.addEventListener('pointermove', event => {
    if (phase !== 'playing' || !event.isPrimary) return;
    const target = clampPoint(event.clientX, event.clientY);
    if (!pointer) {
      if (cameraPhase !== 'active' || performance.now() - lastHandTime > 400) move(target);
      return;
    }
    if (pointer.id !== event.pointerId) return;
    if (!pointer.dragged && Math.hypot(target.x - pointer.origin.x, target.y - pointer.origin.y) >= 8) {
      pointer.dragged = true;
      stopCharge('pointer', false);
    }
    if (pointer.dragged) {
      const previous = pointer.last;
      pointer.last = target;
      move(target, true);
      engine.strike(previous, target);
    } else move(target);
  });

  function finishPointer(event, cancelled) {
    if (!pointer || pointer.id !== event.pointerId) return;
    const tracked = pointer;
    pointer = null;
    if (cancelled || tracked.dragged || phase !== 'playing') {
      stopCharge('pointer', false);
      return;
    }
    if (performance.now() - tracked.since >= 240) stopCharge('pointer', true);
    else {
      stopCharge('pointer', false);
      engine.strike(cursor, cursor, { tap: true });
    }
  }
  canvas.addEventListener('pointerup', event => finishPointer(event, false));
  canvas.addEventListener('pointercancel', event => finishPointer(event, true));
  canvas.addEventListener('lostpointercapture', event => finishPointer(event, true));
  canvas.addEventListener('contextmenu', event => event.preventDefault());

  const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  document.addEventListener('keydown', event => {
    if (phase === 'closed' || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (dismissPanel()) return;
      if (phase === 'playing') pause();
      else if (phase === 'paused') resume();
      else close();
      return;
    }
    if (phase !== 'playing' || event.target instanceof HTMLInputElement) return;
    if (/^[1-5]$/.test(event.key)) select(Number(event.key) - 1);
    if (keys[event.key]) {
      event.preventDefault();
      const [dx, dy] = keys[event.key], from = cursor;
      const target = clampPoint(cursor.x + dx * 25, cursor.y + dy * 25);
      move(target, !charge);
      if (!charge) engine.strike(from, target);
    }
    if (event.code === 'Space' && event.target === canvas) {
      event.preventDefault();
      if (!event.repeat) beginCharge('keyboard');
    }
  });
  document.addEventListener('keyup', event => {
    if (event.code === 'Space') stopCharge('keyboard', true);
  });
  window.addEventListener('resize', () => {
    if (phase === 'closed') return;
    resize();
    draw();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(animation);
      pause();
    } else if (phase === 'finishing') startFrames();
  });
  window.addEventListener('blur', () => {
    if (phase === 'playing' && cameraPhase !== 'loading') pause();
  });
  $('battle-camera').onclick = toggleCamera;
  $('battle-sound').onclick = async () => {
    audioEnabled = await sound.enable(!audioEnabled);
    const button = $('battle-sound');
    const title = audioEnabled ? '关闭战斗音效' : '开启战斗音效';
    button.setAttribute('aria-pressed', String(audioEnabled));
    button.setAttribute('aria-label', title);
    button.title = title;
  };
  $('battle-start').onclick = $('battle-restart').onclick = start;
  $('battle-exit').onclick = $('battle-result-exit').onclick = $('battle-pause-exit').onclick = close;
  $('battle-pause').onclick = pause;
  $('battle-resume').onclick = resume;

  return { open, close, point, pinch, select, setCamera, message: setNotice, get active() { return phase !== 'closed'; } };
}

;
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const forms=JSON.parse($('forms-data').textContent);
  function setIcon(element,name){
    element.querySelector('use').setAttribute('href','#icon-'+name);
  }
  let current=0,automatic=false,camPhase='off',clean=false,toastTimer,lastHand=0;
  function toast(msg){
    clearTimeout(toastTimer);
    $('toast').textContent=msg;$('toast').style.opacity=1;
    toastTimer=setTimeout(()=>$('toast').style.opacity=0,2800);
  }
  const stage=$('stage'),scene=createScene(stage,$('lake'));
  const atlas=$('atlas'),audioPanel=$('audio-panel');
  const musicHome=audioPanel.parentNode,musicNext=audioPanel.nextSibling;
  const musicButtons=[$('music'),$('battle-music')];
  const musicStore=createLocalMusicStore();
  let musicRevision=0,rememberedMusicArmed=false,hasStoredMusic=false;
  const sound=createSound(({playing,track,fileName,volume})=>{
    musicButtons.forEach(button=>button.classList.toggle('playing',playing));
    const play=$('play');
    setIcon(play,playing?'pause':'play');
    play.querySelector('span').textContent=playing?'暂停':'播放';
    for(const b of $('tracks').children){
      b.setAttribute('aria-pressed',String(b.dataset.track===track));
      if(b.dataset.track==='local'){
        b.hidden=!fileName;b.querySelector('b').textContent=fileName;b.title=fileName;
      }
    }
    $('forget-music').hidden=!fileName&&!hasStoredMusic;
    document.querySelector('output').textContent=Math.round(volume*100)+'%';
  },reportMusic);
  function reportMusic(message){
    if($('battle').hidden)toast(message);
    else battle.message(message,'warning',3.2);
  }
  function playRememberedMusic(){
    if(!rememberedMusicArmed)return;
    rememberedMusicArmed=false;
    sound.startLocal();
  }
  function setAuto(v){
    automatic=v;scene.auto(v);$('auto').setAttribute('aria-pressed',String(v));
  }
  function caption(name,epithet,mark){
    $('name').textContent=name;$('epithet').textContent=epithet;
    $('seal').textContent=mark;
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
      $('name').animate([{opacity:0,filter:'blur(6px)'},{opacity:1,filter:'blur(0px)'}],{duration:520});
    }
  }
  function choose(index,source='manual'){
    if(trial.active&&source!=='trial')return;
    if(source!=='cycle')setAuto(false);
    if(source==='manual')scene.center();
    if(index===current&&source!=='restore')return;
    current=index;
    const [name,epithet]=forms[index];
    if(source!=='trial')caption(name,index===2&&scene.full?'七十二剑全阵':epithet,'壹贰叁肆伍'[index]+'式');
    document.querySelectorAll('[data-mode]').forEach(btn=>btn.setAttribute('aria-pressed',String(+btn.dataset.mode===index)));
    scene.set(index);sound.cue(index);
  }
  scene.next=()=>choose((current+1)%5,'cycle');
  const trial=createTrial({scene,sound,select:choose,reset,caption,restore:i=>choose(i,'restore'),toast});
  scene.attach(trial);
  function startTrial(){
    if(atlas.open)atlas.close();
    musicPanel(false);setAuto(false);
    if(clean)toggleClean();
    document.activeElement?.blur();
    trial.start(current);
    playRememberedMusic();
  }
  $('enter').onclick=$('guide-trial').onclick=startTrial;
  for(const button of document.querySelectorAll('[data-mode]')){
    button.onclick=()=>{
      choose(Number(button.dataset.mode));
      if(atlas.open)atlas.close();
      button.blur();
    };
  }
  function musicPanel(open){
    const inBattle=audioPanel.parentNode===$('battle-audio-dock');
    const activeButton=inBattle?$('battle-music'):$('music');
    for(const button of musicButtons)button.setAttribute('aria-expanded',String(open&&button===activeButton));
    audioPanel.hidden=!open;
    audioPanel.style.right=open&&!inBattle?Math.max(14,innerWidth-activeButton.getBoundingClientRect().left-172)+'px':'';
  }
  for(const button of musicButtons)button.onclick=()=>musicPanel(audioPanel.hidden);
  document.addEventListener('pointerdown',e=>{
    if(!audioPanel.hidden&&!audioPanel.contains(e.target)&&!musicButtons.some(button=>button.contains(e.target)))musicPanel(false);
  });
  $('play').onclick=()=>{
    musicRevision++;
    rememberedMusicArmed=false;
    sound.toggle();
  };
  for(const el of $('tracks').children)el.onclick=()=>{
    musicRevision++;
    rememberedMusicArmed=false;
    sound.select(el.dataset.track);
  };
  document.querySelector('.volume input').oninput=e=>sound.volume(e.target.value/100);
  $('import').onclick=()=>$('file').click();
  $('file').onchange=async e=>{
    const file=e.target.files[0];
    e.target.value='';
    if(!file)return;
    const revision=++musicRevision;
    rememberedMusicArmed=false;
    const loaded=await sound.load(file,{autoplay:false});
    if(!loaded||revision!==musicRevision)return;
    sound.startLocal();
    try{
      await musicStore.save(file);
      if(revision===musicRevision){
        hasStoredMusic=true;
        $('forget-music').hidden=false;
        $('music-local-note').textContent='本地曲目已保存，下次开战时可自动播放。';
      }
    }catch{
      if(revision===musicRevision)$('music-local-note').textContent='本次可播放，当前浏览器无法记住这首曲目。';
    }
  };
  $('forget-music').onclick=async ()=>{
    const revision=++musicRevision;
    rememberedMusicArmed=false;
    hasStoredMusic=false;
    sound.forgetLocal();
    try{
      await musicStore.clear();
      if(revision===musicRevision)$('music-local-note').textContent='本地曲目已移除。';
    }catch{
      if(revision===musicRevision)$('music-local-note').textContent='本次已停止使用本地曲目，浏览器未能清除保存记录。';
    }
  };
  const touch=matchMedia('(pointer:coarse)').matches;
  const hint=$('hint'), [controlHint,chargeHint]=hint.querySelectorAll('span');
  if(touch)controlHint.textContent='滑动御剑';
  const preview=$('cam-wrap');
  const cameraPreviewParent=preview.parentNode;
  const cameraPreviewNext=preview.nextSibling;
  const battle=createBattle({
    toggleCamera:()=>cam.toggle(),
    onStart:playRememberedMusic,
    dismissPanel(){
      if(audioPanel.hidden)return false;
      musicPanel(false);
      $('battle-music').focus({preventScroll:true});
      return true;
    },
    onOpen(){
      musicPanel(false);setAuto(false);reset();
      $('hud').inert=true;
      document.body.classList.add('battle-open');
      $('battle-camera-dock').append(preview);
      $('battle-audio-dock').append(audioPanel);
      scene.suspend(true);
    },
    onClose(){
      musicPanel(false);
      musicHome.insertBefore(audioPanel,musicNext);
      cameraPreviewParent.insertBefore(preview,cameraPreviewNext);
      document.body.classList.remove('battle-open');
      $('hud').inert=false;
      scene.suspend(false);
    }
  });
  musicStore.read().then(file=>{
    if(!file||musicRevision!==0)return;
    rememberedMusicArmed=true;
    hasStoredMusic=true;
    return sound.load(file,{autoplay:false});
  }).catch(()=>{});
  function enterBattle(){
    if(trial.active||atlas.open||$('victory').open)return;
    if(clean)toggleClean();
    battle.open();
  }
  $('battle-launch').onclick=enterBattle;
  const cam=createGesture({
    video:$('cam-video'), canvas:$('cam-overlay'),
    status(phase,label){
      camPhase=phase;trial.hand=phase==='active';
      if(phase!=='off')setAuto(false);
      const text={off:'开启手势',loading:'取消加载',active:'关闭手势'}[phase];
      $('camera').setAttribute('aria-pressed',String(phase!=='off'));
      $('camera').setAttribute('aria-label',text);
      $('camera').querySelector('span').textContent=text;
      $('camera').title=label?text+' · '+label:text;
      $('cam-wrap').hidden=phase==='off';$('cam-label').textContent=label;
      battle.setCamera(phase,label);
      const handActive=phase==='active';
      setIcon(hint,handActive?'hand':'mouse');
      controlHint.textContent=handActive?'掌心御剑':touch?'滑动御剑':'移动御剑';
      chargeHint.textContent=handActive?'捏合蓄力':'长按蓄力';
      if(phase==='off'){lastHand=0;scene.center()}
    },
    point(a,b){
      lastHand=performance.now();
      if(battle.active)battle.point(a,b);
      else scene.point(a,b);
    },
    pinch(state){
      if(battle.active){battle.pinch(state);return}
      pinching=state==='start';
      if(pinching)begin();
      else release(state==='cancel');
    },
    choose(i){
      if(battle.active)battle.select(i);
      else choose(i,'gesture');
    },
    error(msg){
      if(battle.active){battle.message(msg,'warning',3.5);return}
      if(clean)toggleClean();
      toast(msg);
    }
  });
  $('camera').onclick=()=>cam.toggle();
  $('stop-cam').onclick=()=>cam.stop();
  $('auto').onclick=()=>{
    if(!automatic&&camPhase!=='off')cam.stop();
    setAuto(!automatic);toast(automatic?'自动演阵 · 每十秒换一式':'已停止演阵');
    scene.center();
  };
  function toggleClean(){
    clean=!clean;musicPanel(false);
    $('hud').inert=clean;$('hud').setAttribute('aria-hidden',String(clean));
    $('restore').hidden=!clean;
  }
  $('restore').onclick=$('clean').onclick=toggleClean;
  async function full(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{toast('当前浏览器不支持全屏，可点右下角隐去界面')}
  }
  $('fullscreen').onclick=full;
  document.addEventListener('fullscreenchange',()=>{
    const flag=!!document.fullscreenElement;
    setIcon($('fullscreen'),flag?'exit':'full');
    $('fullscreen').title=flag?'退出全屏 (F)':'全屏 (F)';
    $('fullscreen').setAttribute('aria-label',flag?'退出全屏':'全屏');
  });
  $('capture').onclick=()=>{
    stage.toBlob(blob=>{
      if(!blob)return toast('留影失败，请重试');
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download='御剑灵阵 · '+forms[current][0]+' '+Date.now()+'.png';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
      toast('已生成留影 · '+forms[current][0]);
    });
  };
  function guide(){musicPanel(false);reset();atlas.showModal()}
  $('guide').onclick=guide;
  $('close').onclick=()=>atlas.close();
  atlas.onclick=e=>{
    if(e.target!==atlas)return;
    const r=atlas.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)atlas.close();
  };
  let pointer=null,keyboard=false,pinching=false;
  function begin(){
    playRememberedMusic();
    if(trial.press()){scene.hold();sound.charge(true)}
  }
  function aim(e){
    if(performance.now()-lastHand<480&&lastHand&&pointer===null)return;
    scene.point(e.clientX/innerWidth,e.clientY/innerHeight);
  }
  stage.onpointermove=e=>{if(e.isPrimary&&(e.movementX||e.movementY||e.pointerType!=='mouse'))aim(e)};
  stage.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary||pointer!==null)return;
    pointer=e.pointerId;stage.setPointerCapture(pointer);
    const wasPicking=trial.picking;
    document.activeElement?.blur();aim(e);if(!wasPicking)begin();
  };
  function release(cancel){
    if(pinching||keyboard||pointer!==null)return;
    const allowed=trial.release(cancel);
    const result=scene.release(cancel||!allowed);
    if(result)sound.burst(current,result.full);
    else sound.charge(false);
  }
  stage.onpointerup=stage.onlostpointercapture=stage.onpointercancel=e=>{
    if(e.pointerId!==pointer)return;
    pointer=null;release(e.type!=='pointerup');
  };
  stage.oncontextmenu=e=>e.preventDefault();
  function reset(){keyboard=pinching=false;pointer=null;release(true)}
  window.addEventListener('blur',reset);
  document.addEventListener('visibilitychange',reset);
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||atlas.open||$('victory').open||battle.active)return;
    if(e.key==='Escape'){
      if(!audioPanel.hidden)musicPanel(false);else if(trial.active)trial.quit();else if(clean)toggleClean();
      return;
    }
    if(e.target.matches('input'))return;
    if(e.code==='Space'){
      if(e.target.matches('button:focus-visible'))return;
      e.preventDefault();if(!e.repeat){keyboard=true;begin()}return;
    }
    if(e.repeat)return;
    if(e.key.toLowerCase()==='f'){full();return}
    if(trial.active){
      if(/^[1-3]$/.test(e.key))trial.key(+e.key-1);
      return;
    }
    if(e.key.toLowerCase()==='t')startTrial();
    else if(e.key.toLowerCase()==='b')enterBattle();
    else if(/^[1-5]$/.test(e.key))choose(+e.key-1);
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight')choose((current+(e.key==='ArrowLeft'?4:1))%5);
    else if(e.key.toLowerCase()==='h')toggleClean();
    else if(e.key==='?')guide();
  });
  document.addEventListener('keyup',e=>{
    if(e.code==='Space'&&keyboard){keyboard=false;release(false)}
  });
})();
