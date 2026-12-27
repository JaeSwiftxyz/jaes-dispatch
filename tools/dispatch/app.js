import { createScene } from './scene.js';
import { convert, loadZip } from './converter.js';
import { createQueue } from './queue.js';

const $ = id => document.getElementById(id);
const formatBytes = bytes => bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const scene = createScene($('scene'), { reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches });
const queue = createQueue({ convert, launch: options => scene.launch(options), onChange: render });

function render(state = queue.snapshot()) {
  const focused = document.activeElement;
  const progressOnly = state.progressOnly;
  const focus = focused?.id || (focused?.dataset.format ? `format-${focused.dataset.format}` : focused?.dataset.remove ? `remove-${focused.dataset.remove}` : focused?.getAttribute('href'));
  if (progressOnly) {
    const active = state.jobs.filter(job => !['delivered', 'failed'].includes(job.state)).length;
    $('status').textContent = `${active} capsule${active === 1 ? '' : 's'} in the pipe${state.progress !== null ? ` · converting ${state.progress}%` : ''}.`;
    return;
  }
  $('staged').innerHTML = [...state.staged, ...state.jobs.filter(job => job.state !== 'delivered')].map(job => {
    const state = job.state || 'staged';
    const active = state !== 'staged';
    return `<div class="file-row" data-job="${job.id}">
      <div class="file-meta"><span>${escapeHtml(job.file.name)}</span><span class="file-size">${formatBytes(job.file.size)}${active ? ` · ${state}` : ''}</span></div>
      ${active && state !== 'failed' ? '' : `<label${state === 'failed' ? ' class="visually-hidden"' : ''}><span class="visually-hidden">Convert ${escapeHtml(job.file.name)} to</span><select data-format="${job.id}" aria-label="Output format for ${escapeHtml(job.file.name)}"${state === 'failed' ? ' hidden' : ''}>${job.targets.map(format => `<option value="${format}"${format === job.format ? ' selected' : ''}>${format}</option>`).join('')}</select></label><button class="remove" type="button" data-remove="${job.id}" aria-label="Remove ${escapeHtml(job.file.name)}">${state === 'failed' ? 'DISMISS' : 'REMOVE'}</button>`}
      ${state === 'failed' ? `<p class="error" role="alert">Returned to sender: ${escapeHtml(job.error)}</p>` : ''}
    </div>`;
  }).join('');
  $('send').disabled = !state.staged.some(job => job.format);
  $('send').textContent = state.staged.length > 1 ? `SEND ${state.staged.length} FILES BY DRAINPIPE` : 'SEND BY DRAINPIPE';
  const active = state.jobs.filter(job => !['delivered', 'failed'].includes(job.state)).length;
  const failed = state.jobs.filter(job => job.state === 'failed').length;
  $('status').textContent = active ? `${active} capsule${active === 1 ? '' : 's'} in the pipe${state.progress !== null ? ` · converting ${state.progress}%` : ''}.` : failed ? `${failed} dispatch${failed === 1 ? '' : 'es'} returned to sender.` : state.results.length ? `${state.results.length} deliver${state.results.length === 1 ? 'y' : 'ies'} ready.` : 'Awaiting your first dispatch.';
  $('scene-caption').textContent = active ? 'COURIER IN TRANSIT · KEEP THIS WINDOW OPEN' : 'ORDINARY DRAINPIPE. EXTRAORDINARY ERRANDS.';
  $('empty-delivery').hidden = state.results.length > 0;
  $('results').innerHTML = state.results.map(result => `<div class="result-row"><div class="file-meta"><span>${escapeHtml(result.name)}</span><span class="result-meta">${escapeHtml(result.original)} · ${formatBytes(result.inputSize)} → ${formatBytes(result.blob.size)}${result.count ? ` · ${result.count} ${escapeHtml(result.what)}, zipped` : ''}</span></div><a href="${result.url}" download="${escapeHtml(result.name)}">DOWNLOAD</a></div>`).join('');
  $('download-all').hidden = state.results.length < 2;
  $('download-all').textContent = `DOWNLOAD ALL ${state.results.length} AS ZIP`;
  $('clear-results').hidden = !state.results.length;
  if (focus && focused !== document.body) {
    const replacement = document.getElementById(focus) || document.querySelector(`[data-format="${focus.replace('format-', '')}"]`) || document.querySelector(`[data-remove="${focus.replace('remove-', '')}"]`) || [...document.querySelectorAll('#results a')].find(link => link.getAttribute('href') === focus);
    replacement?.focus({ preventScroll: true });
  }
}

function add(files) { if (files.length) queue.add(files); }
$('pick').addEventListener('change', event => { add([...event.target.files]); event.target.value = ''; });
$('chute').addEventListener('keydown', event => {
  if (event.target !== $('chute') || !['Enter', ' '].includes(event.key)) return;
  event.preventDefault(); $('pick').click();
});
let dragDepth = 0;
addEventListener('dragenter', event => { event.preventDefault(); dragDepth++; $('chute').classList.add('over'); });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('chute').classList.remove('over'); } });
addEventListener('dragover', event => event.preventDefault());
addEventListener('drop', event => { event.preventDefault(); dragDepth = 0; $('chute').classList.remove('over'); add([...event.dataTransfer.files]); });
$('staged').addEventListener('change', event => { if (event.target.dataset.format) queue.setFormat(+event.target.dataset.format, event.target.value); });
$('staged').addEventListener('click', event => { if (event.target.dataset.remove) queue.remove(+event.target.dataset.remove); });
$('send').addEventListener('click', () => queue.dispatch());
$('clear-results').addEventListener('click', () => queue.clearResults());
$('download-all').addEventListener('click', async () => {
  const button = $('download-all'); button.disabled = true;
  try {
    await loadZip(); const zip = new JSZip();
    for (const result of queue.snapshot().results) zip.file(result.name, result.blob);
    const blob = await zip.generateAsync({ type: 'blob' }), url = URL.createObjectURL(blob), anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'jaes-dispatch.zip'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) { $('status').textContent = `Could not bundle the delivery: ${error.message}`; }
  finally { button.disabled = false; }
});
addEventListener('pagehide', () => queue.clearResults(), { once: true });
render();
