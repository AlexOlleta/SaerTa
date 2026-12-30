import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { goHome } from './home';

const url = 'http://localhost:5174/clases/c1/tareas/t1/devolucion';
const tabs = { get: vi.fn(), create: vi.fn(async () => ({})), update: vi.fn(async () => ({})) };
const windows = { update: vi.fn(async () => ({})) };
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('chrome', { tabs, windows });
});
afterEach(() => vi.unstubAllGlobals());

it('brings its tab to the front, also from another window', async () => {
  tabs.get.mockResolvedValue({ url: `${url}?a=1`, windowId: 3 });
  await goHome({ tabId: 7, url });
  expect(tabs.update).toHaveBeenCalledWith(7, { active: true });
  expect(windows.update).toHaveBeenCalledWith(3, { focused: true });
  expect(tabs.create).not.toHaveBeenCalled();
});

it('opens another tab if it is closed or has gone elsewhere', async () => {
  tabs.get.mockRejectedValueOnce(new Error('No tab'));
  await goHome({ tabId: 7, url });
  // Fuera de la app, Chrome no dice la dirección.
  for (const other of ['http://localhost:5174/clases', undefined]) {
    tabs.get.mockResolvedValueOnce({ url: other, windowId: 3 });
    await goHome({ tabId: 7, url });
  }
  expect(tabs.create.mock.calls).toEqual([[{ url }], [{ url }], [{ url }]]);
  expect(tabs.update).not.toHaveBeenCalled();
});
