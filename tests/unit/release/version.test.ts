// What a pushed tag releases: the version both packages must name, whether it is a rehearsal, and the Android
// versionCode, which has to keep growing from one release to the next whatever workflow builds it.
import { describe, expect, it } from 'vitest';
import { releaseOf, versionCodeOf } from '../../../scripts/release/version';

describe('versionCodeOf', () => {
  it.each([
    ['0.5.0', 500],
    ['0.5.1', 501],
    ['0.10.0', 1000],
    ['1.0.0', 10000],
    ['1.2.3', 10203],
  ])('%s is %i', (version, code) => {
    expect(versionCodeOf(version)).toBe(code);
  });

  it('stays above the 91 that CI gave 0.4.0, so 0.5.0 installs over it', () => {
    expect(versionCodeOf('0.5.0')).toBeGreaterThan(91);
  });

  it.each(['0.100.0', '0.1.100'])('refuses %s, whose part of 100 or more would run into the next one', (version) => {
    expect(() => versionCodeOf(version)).toThrow(/below 100/);
  });

  it.each(['0.5', 'v0.5.0', '0.5.0.1', 'x.y.z'])('refuses %s, which is not major.minor.patch', (version) => {
    expect(() => versionCodeOf(version)).toThrow(/major\.minor\.patch/);
  });
});

describe('releaseOf', () => {
  const both = { extension: '0.5.0', app: '0.5.0' };

  it('a tag for the version both packages name is a release', () => {
    expect(releaseOf('v0.5.0', both)).toEqual({ tag: 'v0.5.0', version: '0.5.0', rehearsal: false, versionCode: 500 });
  });

  it('a tag with a suffix is a rehearsal of that version', () => {
    expect(releaseOf('v0.5.0-rehearsal.1', both)).toEqual({ tag: 'v0.5.0-rehearsal.1', version: '0.5.0', rehearsal: true, versionCode: 500 });
  });

  it('refuses a tag for another version than the extension names', () => {
    expect(() => releaseOf('v0.6.0', both)).toThrow(/extension is 0\.5\.0/);
  });

  it('refuses a tag when the app names another version', () => {
    expect(() => releaseOf('v0.5.0', { extension: '0.5.0', app: '0.4.0' })).toThrow(/app is 0\.4\.0/);
  });

  it('refuses a tag without the v', () => {
    expect(() => releaseOf('0.5.0', both)).toThrow(/v<major>\.<minor>\.<patch>/);
  });
});
