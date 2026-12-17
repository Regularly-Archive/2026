"""Build the local MediaPipe Hands loader used by the self-contained HTML.

The two inputs are qa/mediapipe-hands-0.4.1675469240.tgz (npm pack
@mediapipe/hands@0.4.1675469240) and qa/hands/Apache-2.0.txt.
"""
import base64
import gzip
import hashlib
import io
import json
from pathlib import Path
import tarfile


QA = Path(__file__).resolve().parents[1] / "qa"
ARCHIVE = QA / "mediapipe-hands-0.4.1675469240.tgz"
SHA256 = "bdd5be939c60cbd72a49f4b6141407683cf2a67263598e1a44757d70b3dfcb8a"
FILES = (
    "hands.js",
    "hands.binarypb",
    "hand_landmark_full.tflite",
    "hands_solution_packed_assets_loader.js",
    "hands_solution_packed_assets.data",
    "hands_solution_simd_wasm_bin.js",
    "hands_solution_simd_wasm_bin.wasm",
)

LOADER = r"""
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
      const files = __MEDIAPIPE_FILES__;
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
  __READ_COMPRESSED__
"""

INLINE_READER = r"""
  function readCompressed(encoded) {
    const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(encoded)
      : Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    return new Blob([bytes]);
  }
"""

WEB_READER = r"""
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
"""

def bundle(code: str, model_dir=None) -> str:
    """Embed compressed assets or emit small, same-origin files for the web."""
    raw = ARCHIVE.read_bytes()
    if hashlib.sha256(raw).hexdigest() != SHA256:
        raise ValueError("Unexpected MediaPipe Hands archive")
    license_text = (QA / "hands" / "Apache-2.0.txt").read_text(encoding="utf-8")
    notice = """/*
@mediapipe/hands 0.4.1675469240 · Google / The MediaPipe Authors
https://www.npmjs.com/package/@mediapipe/hands/v/0.4.1675469240
Copyright The Closure Library Authors.
SPDX-License-Identifier: Apache-2.0
Bundled for offline use with the full model and SIMD runtime.
Change to hands_solution_packed_assets.data: zero-filled the unused
lite model region, preserving the original loader offsets.
""" + license_text + "*/\n"
    payload = {}
    if model_dir is not None:
        model_dir.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as source:
        for name in FILES:
            data = source.extractfile("package/" + name).read()
            if name == "hands_solution_packed_assets.data":
                # Boundaries specified by hands_solution_packed_assets_loader.js.
                if len(data) != 4326731:
                    raise ValueError("Unexpected asset layout")
                data = data[:2341291] + bytes(4326731 - 2341291)
            data = gzip.compress(data, compresslevel=6, mtime=0)
            if model_dir is None:
                payload[name] = base64.b64encode(data).decode("ascii")
            else:
                prefix = hashlib.sha256(data).hexdigest()[:16]
                part_size = 768 * 1024
                parts = []
                for offset in range(0, len(data), part_size):
                    part = f"{prefix}-{offset // part_size}.bin"
                    (model_dir / part).write_bytes(data[offset:offset + part_size])
                    parts.append(part)
                payload[name] = parts
    marker = "// END HANDS LOADER"
    start = code.index("// BEGIN HANDS LOADER")
    end = code.index(marker, start) + len(marker)
    reader = INLINE_READER if model_dir is None else WEB_READER
    loader = LOADER.replace("__MEDIAPIPE_FILES__", json.dumps(payload)).replace("__READ_COMPRESSED__", reader)
    return code[:start] + notice + loader + code[end:]
