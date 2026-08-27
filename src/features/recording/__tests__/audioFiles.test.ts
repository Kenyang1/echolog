// Kept-take custody helpers (audit B1 + the privacy/qa cache-orphan gates).

const mockMoved: string[] = [];
const mockDeleted: string[] = [];

jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    move(destination: MockFile) {
      if (this.uri.includes('unmovable')) throw new Error('locked');
      mockMoved.push(`${this.uri} -> ${destination.uri}`);
      this.uri = destination.uri;
    }
    delete() {
      if (this.uri.includes('undeletable')) throw new Error('locked');
      mockDeleted.push(this.uri);
    }
  }
  return { File: MockFile, Paths: { document: 'file:///doc' } };
});

// eslint-disable-next-line import/first
import { discardRecording, stashKeptTake } from '@/features/recording/audioFiles';

beforeEach(() => {
  mockMoved.length = 0;
  mockDeleted.length = 0;
});

describe('discardRecording (audit B1)', () => {
  it('deletes and never throws — even on a locked file', () => {
    discardRecording('file:///cache/take.m4a');
    expect(mockDeleted).toEqual(['file:///cache/take.m4a']);
    expect(() => discardRecording('file:///cache/undeletable.m4a')).not.toThrow();
  });
});

describe('stashKeptTake (privacy gate: cache orphans)', () => {
  it("moves the take into the sweep's ob-* namespace under the document dir", () => {
    const stashed = stashKeptTake('file:///cache/take.m4a');
    expect(stashed).toMatch(/^file:\/\/\/doc\/ob-keep-.*\.m4a$/);
    expect(mockMoved).toHaveLength(1);
    // The name must match sweepOrphanAudio's /\/ob-[^/]+\.m4a$/ so an
    // app-killed-on-Review orphan is reclaimed next launch.
    expect(/\/ob-[^/]+\.m4a$/.test(stashed)).toBe(true);
  });

  it('falls back to the original uri when the move fails', () => {
    expect(stashKeptTake('file:///cache/unmovable.m4a')).toBe('file:///cache/unmovable.m4a');
  });
});
