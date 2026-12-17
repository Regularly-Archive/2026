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

  // BEGIN HANDS LOADER
  const sources = ['https://cdn.jsdelivr.net/npm/', 'https://unpkg.com/']
    .map(host => host + '@mediapipe/hands@0.4.1675469240/');
  const modelError = '无法启动手势模型，请检查网络和浏览器图形加速后重试';
  let library;
  async function loadLibrary() {
    if (library) return library;
    if (window.Hands) return file => sources[0] + file;
    for (const base of sources) {
      const tag = document.createElement('script');
      tag.src = base + 'hands.js';
      tag.crossOrigin = 'anonymous';
      try {
        await timed(new Promise((resolve, reject) => {
          tag.onload = resolve;
          tag.onerror = reject;
          document.head.append(tag);
        }), 9000, '加载超时');
        if (window.Hands) return library = file => base + file;
      } catch (_) { /* 尝试备用源 */ }
      tag.remove();
    }
    throw new Error('无法加载手势识别，请检查网络后重试');
  }
  // END HANDS LOADER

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
