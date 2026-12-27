let ffmpeg;
let currentRunId = null;

self.onmessage = async event => {
  const message = event.data;
  if (message.t === 'run') currentRunId = message.id;
  try {
    if (message.t === 'load') {
      importScripts(message.core);
      ffmpeg = await createFFmpegCore({
        mainScriptUrlOrBlob: `${message.core}#${btoa(JSON.stringify({ wasmURL: message.wasm, workerURL: '' }))}`,
      });
      ffmpeg.setLogger(() => {});
      ffmpeg.setProgress(progress => self.postMessage({ t: 'progress', id: currentRunId, progress: progress.progress }));
      self.postMessage({ id: message.id, ok: 1 });
      return;
    }
    if (!ffmpeg) throw new Error('The media engine is not loaded.');
    ffmpeg.FS.writeFile(message.input, message.data);
    let output = null;
    for (const args of message.tries) {
      ffmpeg.setTimeout(-1);
      ffmpeg.exec(...args);
      const result = ffmpeg.ret;
      ffmpeg.reset();
      if (message.multi) {
        const names = ffmpeg.FS.readdir('.').filter(name => name.startsWith('out') && name.endsWith(message.multi)).sort();
        output = names.map(name => { const data = ffmpeg.FS.readFile(name); ffmpeg.FS.unlink(name); return data; });
        if (output.length) break;
      } else if (result === 0) {
        try { output = ffmpeg.FS.readFile(message.output); } catch { output = null; }
        if (output?.length) break;
      }
      if (!message.multi) { try { ffmpeg.FS.unlink(message.output); } catch { /* No output was produced. */ } output = null; }
    }
    for (const name of [message.input, message.output]) { if (!message.multi || name === message.input) { try { ffmpeg.FS.unlink(name); } catch { /* Already removed. */ } } }
    const buffers = output ? output instanceof Uint8Array ? [output.buffer] : output.map(data => data.buffer) : [];
    self.postMessage({ id: message.id, ok: 1, out: output }, buffers);
  } catch (error) {
    if (message.input) { try { ffmpeg?.FS.unlink(message.input); } catch { /* No input was written. */ } }
    self.postMessage({ id: message.id, err: String(error?.message || error) });
  }
};
