// Reading a PDF on the oldest browsers we promise: the extension says Chrome 114, and a phone's WebView can be as old.
// pdf.js needs Promise.withResolvers (Chrome 119), which even its legacy build does not bring, and its modern build
// needs a Chrome from late 2025. Without them every PDF was reported as damaged.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const PDFJS = path.resolve('node_modules/pdfjs-dist');
const native = Object.getOwnPropertyDescriptor(Promise, 'withResolvers')!;

beforeEach(() => {
  vi.resetModules();
  delete (Promise as { withResolvers?: unknown }).withResolvers;
});
afterEach(() => {
  Object.defineProperty(Promise, 'withResolvers', native);
});

describe('a browser without Promise.withResolvers', () => {
  it('the phone reads a PDF', async () => {
    const { createResumeReader } = await import('../../../mobile/app/src/resumeImport/reader');
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.min.mjs');
    const base = `${pathToFileURL(PDFJS).href}/`;
    const read = createResumeReader({
      loadPdfjs: async () => ({
        getDocument: (params: object) => (pdfjs.getDocument as (p: unknown) => unknown)({ ...params, cMapUrl: `${PDFJS.replace(/\\/g, '/')}/cmaps/` }),
        GlobalWorkerOptions: pdfjs.GlobalWorkerOptions as never,
      }),
      assetBase: base,
      allowInProcess: true,
    });
    const bytes = new Uint8Array(readFileSync('tests/unit/mobile/fixtures/import/en-sample.pdf'));
    const r = await read({ name: 'resume.pdf', mimeType: '', bytes, source: 'picker' });
    expect(r.ok).toBe(true);
  });

  it('what is added works as the real one does, and leaves a browser that has it alone', async () => {
    await import('../../../src/import/pdfCompat');
    const { promise, resolve } = Promise.withResolvers<number>();
    resolve(7);
    expect(await promise).toBe(7);
    const second = Promise.withResolvers<number>();
    second.reject(new Error('no'));
    await expect(second.promise).rejects.toThrow('no');

    Object.defineProperty(Promise, 'withResolvers', native);
    vi.resetModules();
    await import('../../../src/import/pdfCompat');
    expect(Promise.withResolvers).toBe(native.value);
  });
});

describe('the worker both apps ship', () => {
  it('is the legacy build, with the same addition run first, as plain JavaScript', async () => {
    const { pdfWorkerSource } = await import('../../../scripts/pdfWorker');
    const source = pdfWorkerSource(PDFJS);
    const legacy = readFileSync(path.join(PDFJS, 'legacy/build/pdf.worker.min.mjs'), 'utf8');
    expect(source.endsWith(legacy)).toBe(true);
    const added = source.slice(0, -legacy.length);
    expect(Promise.withResolvers).toBeUndefined();
    new Function(added)();
    expect(typeof Promise.withResolvers).toBe('function');
  });

  it('the extension loads the legacy build too, and its config ships that worker', () => {
    expect(readFileSync('src/import/read.ts', 'utf8')).toContain("import('pdfjs-dist/legacy/build/pdf.min.mjs')");
    expect(readFileSync('wxt.config.ts', 'utf8')).toMatch(/contents: pdfWorkerSource\(pdfjsRoot\)/);
  });
});
