import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueue } from '../queue.js';

const file = name => new File([name], name);
const result = (name, type = 'image/png') => ({ name, blob: new Blob([name], { type }) });

function setup(convert = vi.fn(async job => result(job.name.replace(/\.\w+$/, '.png')))) {
  const handles = [];
  const launch = vi.fn(({ delay }) => {
    const handle = { ready: vi.fn(), fail: vi.fn(), arrive: null, onArrive(callback) { this.arrive = callback; } };
    handle.delay = delay; handles.push(handle); return handle;
  });
  const queue = createQueue({ convert, launch });
  return { queue, convert, launch, handles };
}

async function settle() { for (let index = 0; index < 8; index++) await Promise.resolve(); }

describe('dispatch queue', () => {
  beforeEach(() => { vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(blob => `blob:${blob.size}`), revokeObjectURL: vi.fn() }); });

  it('stages valid targets and removes only unstaged jobs', () => {
    const { queue } = setup();
    queue.add([file('a.jpg'), file('b.md')]);
    expect(queue.snapshot().staged).toHaveLength(2);
    const [first, second] = queue.snapshot().staged;
    queue.setFormat(first.id, 'PNG'); queue.setFormat(second.id, 'HTML');
    expect(queue.snapshot().staged[0].format).toBe('PNG');
    expect(() => queue.setFormat(first.id, 'MP3')).toThrow('not supported');
    queue.remove(second.id);
    expect(queue.snapshot().staged.map(job => job.file.name)).toEqual(['a.jpg']);
    queue.dispatch();
    queue.remove(first.id);
    expect(queue.snapshot().jobs).toHaveLength(1);
  });

  it('converts sequentially and does not deliver until conversion and arrival', async () => {
    let finish;
    const convert = vi.fn(job => job.name === 'a.jpg' ? new Promise(resolve => { finish = () => resolve(result('a.png')); }) : Promise.resolve(result('b.png')));
    const { queue, handles } = setup(convert);
    queue.add([file('a.jpg'), file('b.jpg')]); queue.dispatch(); queue.dispatch();
    await settle();
    expect(convert).toHaveBeenCalledTimes(1);
    expect(handles.map(handle => handle.delay)).toEqual([0, .55]);
    expect(handles[0].ready).not.toHaveBeenCalled();
    finish(); await settle();
    expect(convert).toHaveBeenCalledTimes(2);
    expect(handles[0].ready).toHaveBeenCalledTimes(1);
    expect(queue.snapshot().results).toHaveLength(0);
    handles[0].arrive();
    expect(queue.snapshot().results).toHaveLength(1);
  });

  it('appends a second batch without cancelling the active one', async () => {
    const { queue, convert, handles } = setup();
    queue.add([file('a.jpg')]); queue.dispatch(); await settle();
    queue.add([file('b.jpg')]); queue.dispatch(); await settle();
    expect(convert).toHaveBeenCalledTimes(2);
    expect(handles).toHaveLength(2);
    handles.forEach(handle => handle.arrive());
    expect(queue.snapshot().results.map(item => item.name)).toEqual(['a.png', 'b.png']);
  });

  it('isolates failures and revokes each result URL once on clear', async () => {
    const convert = vi.fn(job => job.name === 'bad.jpg' ? Promise.reject(new Error('broken image')) : Promise.resolve(result('good.png')));
    const { queue, handles } = setup(convert);
    queue.add([file('bad.jpg'), file('good.jpg')]); queue.dispatch(); await settle();
    expect(handles[0].fail).toHaveBeenCalledTimes(1);
    expect(queue.snapshot().jobs[0].state).toBe('failed');
    handles[1].arrive();
    expect(queue.snapshot().results).toHaveLength(1);
    const url = queue.snapshot().results[0].url;
    queue.clearResults(); queue.clearResults();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(url);
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
  });

  it('makes repeated output filenames unique across results', async () => {
    const { queue, handles } = setup(vi.fn(async () => result('same.png')));
    queue.add([file('same.jpg'), file('same.png')]); queue.dispatch(); await settle();
    handles.forEach(handle => handle.arrive());
    expect(queue.snapshot().results.map(item => item.name)).toEqual(['same.png', 'same-2.png']);
  });

  it('staggers only from the currently queued work, not every file ever sent', async () => {
    const { queue, handles } = setup();
    for (let index = 0; index < 12; index++) {
      queue.add([file(`file-${index}.jpg`)]); queue.dispatch(); await settle(); handles.at(-1).arrive();
    }
    expect(handles.at(-1).delay).toBeLessThanOrEqual(2);
    expect(queue.snapshot().jobs.every(job => !job.result || job.state === 'delivered')).toBe(true);
  });
});
