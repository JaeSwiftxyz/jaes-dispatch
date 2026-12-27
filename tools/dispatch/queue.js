import { defaultFormat, targets } from './formats.js';

export function createQueue({ convert, launch, onChange = () => {} }) {
  let staged = [], jobs = [], results = [], sequence = 0, running = false, progress = null;
  const emit = (progressOnly = false) => onChange({ ...snapshot(), progressOnly });

  function snapshot() {
    return { staged: [...staged], jobs: [...jobs], results: [...results], running, progress };
  }

  function add(files) {
    for (const file of files) staged.push({ id: ++sequence, file, format: defaultFormat(file), targets: targets(file) });
    emit();
  }
  function remove(id) {
    const before = staged.length;
    staged = staged.filter(job => job.id !== id);
    if (staged.length === before) jobs = jobs.filter(job => job.id !== id || !['failed', 'delivered'].includes(job.state));
    emit();
  }
  function setFormat(id, format) {
    const job = staged.find(item => item.id === id);
    if (!job) return;
    if (!job.targets.includes(format)) throw new Error(`${format} is not supported for ${job.file.name}.`);
    job.format = format; emit();
  }

  function dispatch() {
    const batch = staged.filter(job => job.format); staged = [];
    const active = jobs.filter(job => !['delivered', 'failed'].includes(job.state)).length;
    for (const [index, job] of batch.entries()) {
      job.state = 'queued'; job.handle = launch({ delay: (active + index) * .55 });
      job.handle.onArrive(() => {
        if (job.state === 'failed' || !job.result) return;
        const name = uniqueName(job.result.name);
        const url = URL.createObjectURL(job.result.blob);
        results.push({ name, blob: job.result.blob, url, count: job.result.count, what: job.result.what, original: job.file.name, inputSize: job.file.size });
        job.state = 'delivered';
        jobs = jobs.filter(item => item !== job);
        emit();
      });
      jobs.push(job);
    }
    if (!running) run();
    emit();
  }

  async function run() {
    running = true;
    while (jobs.some(job => job.state === 'queued')) {
      const job = jobs.find(item => item.state === 'queued');
      job.state = 'travelling'; progress = null; emit();
      try {
        job.result = await convert(job.file, job.format, { onProgress: value => { progress = value >= 0 && value <= 1 ? Math.round(value * 100) : null; emit(true); } });
        job.handle.ready(); progress = null;
      } catch (error) {
        console.error(`Dispatch conversion failed for ${job.file.name}:`, error);
        job.error = error.message || 'Something jammed in the drainpipe.'; job.state = 'failed'; job.handle.fail(); progress = null;
      }
      emit();
    }
    running = false; emit();
  }

  function uniqueName(name) {
    let candidate = name, index = 1;
    while (results.some(result => result.name === candidate)) { index++; candidate = name.replace(/(\.tar\.gz|\.[^.]+)?$/, `-${index}$1`); }
    return candidate;
  }

  function clearResults() {
    for (const result of results) URL.revokeObjectURL(result.url);
    results = []; emit();
  }

  return { add, remove, setFormat, dispatch, clearResults, snapshot };
}
