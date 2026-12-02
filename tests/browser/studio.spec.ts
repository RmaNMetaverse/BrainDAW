import { expect, test, type Page } from '@playwright/test';
import { bilateralPatterns } from '../../src/types/audio';

const sessionPreset = (page: Page) => page.getByRole('button', { name: /^Session preset,/ });

test('first click starts the original three layers in the four-engine console', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()); });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' }, configurable: true });
    const sources: AudioBufferSourceNode[] = [];
    const createSource = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function () {
      const source = createSource.call(this);
      sources.push(source);
      return source;
    };
    Object.assign(window, { testSources: sources });
    const original = AudioContext.prototype.createAnalyser;
    AudioContext.prototype.createAnalyser = function () {
      const analyser = original.call(this);
      Object.assign(window, { testAnalyser: analyser, testAudioContext: this });
      return analyser;
    };
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'BrainDAW' })).toBeVisible();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const analyser = (window as Window & { testAnalyser?: AnalyserNode }).testAnalyser;
    if (!analyser) return 0;
    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);
    return Math.max(...samples.map(Math.abs));
  })).toBeGreaterThan(0.008);
  await expect(page.getByText('Field recordings active')).toBeVisible({ timeout: 15_000 });
  const playback = await page.evaluate(() => ({
    type: (navigator as Navigator & { audioSession: { type: string } }).audioSession.type,
    loops: (window as Window & { testSources?: AudioBufferSourceNode[] }).testSources?.filter((source) => source.loop && source.loopStart > 0).length ?? 0,
  }));
  expect(playback.type).toBe('ambient');
  expect(playback.loops).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as Window & { testAudioContext?: AudioContext }).testAudioContext?.state)).toBe('suspended');
  expect(errors).toEqual([]);
});

test('an unavailable biome leaves the procedural engine running', async ({ page }) => {
  await page.route('**/biomes/**', (route) => route.abort());
  await page.goto('/');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByText('Procedural soundscape')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
});

test('a custom mix and timeline survive an IndexedDB round trip', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('slider', { name: 'Master', exact: true }).press('Home');
  await expect(page.getByRole('slider', { name: 'Master', exact: true })).toHaveAttribute('aria-valuenow', '0');
  await page.getByRole('button', { name: 'Session timeline' }).click();
  await page.getByRole('button', { name: 'Add stage' }).click();
  await page.getByLabel('Target beat (Hz)').fill('4.25');
  await page.getByRole('button', { name: 'Apply timeline' }).click();
  await page.getByRole('button', { name: 'Preset library' }).click();
  await page.getByLabel('Preset name').fill('Test Mix');
  await page.getByRole('button', { name: 'Save current mix' }).click();
  await expect(page.getByText('Saved Test Mix.')).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export current' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('Test-Mix.json');
  await page.reload();
  await sessionPreset(page).click();
  const library = page.getByRole('dialog', { name: 'Preset library' });
  await library.getByRole('searchbox', { name: 'Search presets' }).fill('Test Mix');
  await library.getByRole('button', { name: /^Test Mix/ }).click();
  await expect(sessionPreset(page)).toHaveText('Test Mix');
  await expect(page.getByRole('slider', { name: 'Master', exact: true })).toHaveAttribute('aria-valuenow', '0');
  await page.getByRole('button', { name: 'Session timeline' }).click();
  await expect(page.getByLabel('Target beat (Hz)')).toHaveValue('4.25');
});

test('the installed web app starts field audio with the network disconnected', async ({ page, context }) => {
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 20_000 }).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await expect(page.getByText('Field recordings active')).toBeVisible({ timeout: 15_000 });
});

test('searchable factory sessions apply their sound settings and preserve metadata in exports', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const trigger = sessionPreset(page);
  await expect(trigger).toHaveText('Deep Theta Rainforest');
  await trigger.press('Enter');
  const library = page.getByRole('dialog', { name: 'Preset library' });
  await expect(library.getByRole('button', { name: /^Deep Theta Rainforest/ })).toHaveAttribute('aria-pressed', 'true');
  await library.getByLabel('Category').selectOption('psychedelic');
  await library.getByRole('searchbox', { name: 'Search presets' }).fill('magic mushroom');
  await expect(library.getByRole('button', { name: /Warm Drift/ })).toHaveCount(0);
  await library.getByRole('button', { name: /Psilocybin.*Bloom/ }).click();
  await expect(library).toBeHidden();
  await expect(trigger).toHaveAccessibleName(/Session preset, Psilocybin.*Bloom/);
  await expect(trigger).toBeFocused();
  await expect(page.getByLabel('Entrainment mode')).toHaveValue('hybrid');
  await expect(page.getByRole('button', { name: 'Session timeline 3 stages' })).toBeVisible();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Preset library' }).click();
  const download = page.waitForEvent('download');
  await library.getByRole('button', { name: 'Export current' }).click();
  const stream = await (await download).createReadStream();
  const chunks = await stream.toArray();
  const preset = JSON.parse(Buffer.concat(chunks).toString());
  expect(preset.category).toBe('psychedelic');
  expect(preset.description).toContain('rainforest');
  expect(preset.timeline).toHaveLength(3);
});

test('mobile can switch between channels while transport and mixer remain available', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Brainwave channel' })).toBeVisible();
  await page.getByRole('button', { name: 'Nature', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Nature channel' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Brainwave channel' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});

test('nature corners keep independent settings and the centered mix survives export', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Nature', exact: true }).click();
  const pad = page.getByRole('group', { name: 'Nature blend XY pad' });
  await pad.press('Home');
  await expect(pad.getByText('25%', { exact: true })).toHaveCount(4);
  await page.getByRole('button', { name: 'Edit top left corner' }).click();
  await expect(page.getByRole('combobox', { name: 'Biome' })).toHaveValue('fireside');
  await page.getByRole('slider', { name: 'Crackle' }).press('End');
  await page.getByRole('button', { name: 'Edit top right corner' }).click();
  await page.getByRole('slider', { name: 'Rain intensity' }).press('Home');
  await page.getByRole('button', { name: 'Edit top left corner' }).click();
  await expect(page.getByRole('slider', { name: 'Crackle' })).toHaveAttribute('aria-valuenow', '1');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByText('Four-corner mix active')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Preset library' }).click();
  const output = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export current' }).click();
  const stream = await (await output).createReadStream();
  const exported = JSON.parse(Buffer.concat(await stream.toArray()).toString());
  expect(exported.nature.blend).toMatchObject({ x: 0.5, y: 0.5, corners: [
    { biome: 'fireside', fireCrackle: 1 }, { biome: 'rainstorm', rainIntensity: 0 },
    { biome: 'ocean_coast' }, { biome: 'jungle' },
  ] });
});

test('lucid dreaming sessions are searchable and the speaker mix loads its isochronic timeline', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Preset library' }).click();
  const library = page.getByRole('dialog', { name: 'Preset library' });
  await library.getByLabel('Category').selectOption('lucid');
  await library.getByRole('searchbox', { name: 'Search presets' }).fill('lucid dreaming');
  await expect(library.getByRole('button', { name: /Lucid Dreaming.*Bedtime Drift/ })).toBeVisible();
  await expect(library.getByRole('button', { name: /Lucid Dreaming.*Return to Sleep/ })).toBeVisible();
  await library.getByRole('button', { name: /Lucid Dreaming.*Speaker Mix/ }).click();
  await expect(sessionPreset(page)).toHaveAccessibleName(/Session preset, Lucid Dreaming.*Speaker Mix/);
  await expect(page.getByLabel('Entrainment mode')).toHaveValue('isochronic');
  await page.getByRole('button', { name: 'Session timeline 2 stages' }).click();
  await expect(page.getByLabel('Target beat (Hz)').last()).toHaveValue('4.9');
});

test('the preset grid combines engine filters with text and lists a mix’s enabled engines', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Preset library' }).click();
  const library = page.getByRole('dialog', { name: 'Preset library' });
  const filters = library.getByRole('group', { name: 'Engines' });
  await filters.getByRole('button', { name: 'Bilateral Beats', exact: true }).click();
  await expect(library.getByRole('status').getByText('5 presets')).toBeVisible();
  await filters.getByLabel('Only selected engines').check();
  await expect(library.getByRole('status').getByText('3 presets')).toBeVisible();
  await filters.getByRole('button', { name: 'Nature', exact: true }).click();
  await expect(library.getByRole('status').getByText('1 preset')).toBeVisible();
  const card = library.getByRole('button', { name: /Ember Steps/ });
  await expect(card.getByRole('img', { name: 'Nature' })).toBeVisible();
  await expect(card.getByRole('img', { name: 'Bilateral Beats' })).toBeVisible();
  await library.getByRole('searchbox').fill('ember STEPS');
  await expect(library.getByRole('status').getByText('1 preset')).toBeVisible();
  await card.click();
  await page.getByRole('button', { name: 'Bilateral Beats', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Bilateral Beats channel' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Pulse pattern' })).toHaveValue('sets');
  await expect(page.getByRole('button', { name: 'Bilateral Beats power' })).toHaveAttribute('aria-pressed', 'true');
});

test('the Bilateral worklet renders alternating bass on the intended ears and silence between sets', async ({ page }) => {
  await page.goto('/');
  const peaks = await page.evaluate(async (patterns) => {
    const rate = 24_000;
    const beatFrames = rate / 3;
    const context = new OfflineAudioContext(2, beatFrames * 13, rate);
    await context.audioWorklet.addModule('./worklets/bilateral-beats.worklet.js');
    const worklet = new AudioWorkletNode(context, 'bilateral-beats', {
      numberOfInputs: 0, outputChannelCount: [2], processorOptions: { patterns },
      parameterData: { bpm: 180, lengthMs: 130, width: 1, pattern: 1 },
    });
    worklet.connect(context.destination);
    const audio = await context.startRendering();
    return Array.from({ length: 13 }, (_, beat) => [0, 1].map((channel) => {
      const data = audio.getChannelData(channel);
      return Math.max(...data.subarray(beat * beatFrames, (beat + 1) * beatFrames).map(Math.abs));
    }));
  }, Object.values(bilateralPatterns).map(({ steps }) => [...steps]));
  for (const [index, side] of [...bilateralPatterns.sets.steps, 'L'].entries()) {
    const [left, right] = peaks[index];
    if (side === 'L') expect(left).toBeGreaterThan(0.2);
    else expect(left).toBeLessThan(0.0001);
    if (side === 'R') expect(right).toBeGreaterThan(0.2);
    else expect(right).toBeLessThan(0.0001);
  }
});

test('the Bilateral envelope follows its stages and optionally rings across beats', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async (patterns) => {
    async function render(parameterData: Record<string, number>) {
      const rate = 24_000;
      const context = new OfflineAudioContext(2, rate, rate);
      await context.audioWorklet.addModule('./worklets/bilateral-beats.worklet.js');
      const worklet = new AudioWorkletNode(context, 'bilateral-beats', {
        numberOfInputs: 0, outputChannelCount: [2], processorOptions: { patterns },
        parameterData: { lengthMs: 800, pitchHz: 100, pitchDrop: 0, kick: 0, width: 1, attack: 0.25, decay: 0.25,
          sustain: 0.4, release: 0.25, ...parameterData },
      });
      worklet.connect(context.destination);
      const buffer = await context.startRendering();
      return (channel: number, start: number, end: number) => {
        const samples = buffer.getChannelData(channel).subarray(Math.round(start * rate), Math.round(end * rate));
        return Math.sqrt(samples.reduce((total, sample) => total + sample ** 2, 0) / samples.length);
      };
    }
    const envelope = await render({ bpm: 30 });
    const strict = await render({ bpm: 180 });
    const overlap = await render({ bpm: 180, overlap: 1 });
    return {
      attack: envelope(0, 0, 0.02), peak: envelope(0, 0.18, 0.2), sustain: envelope(0, 0.46, 0.56),
      end: envelope(0, 0.79, 0.8), after: envelope(0, 0.81, 0.83),
      strict: [strict(0, 0.51, 0.57), strict(1, 0.51, 0.57)],
      overlap: [overlap(0, 0.51, 0.57), overlap(1, 0.51, 0.57)],
    };
  }, Object.values(bilateralPatterns).map(({ steps }) => [...steps]));
  expect(result.attack).toBeLessThan(0.025);
  expect(result.peak).toBeGreaterThan(0.55);
  expect(result.sustain).toBeCloseTo(0.4 / Math.sqrt(2), 2);
  expect(result.end).toBeLessThan(0.002);
  expect(result.after).toBe(0);
  expect(result.strict[0]).toBe(0);
  expect(result.strict[1]).toBeGreaterThan(0.1);
  expect(result.overlap[0]).toBeGreaterThan(0.1);
  expect(result.overlap[1]).toBeGreaterThan(0.1);
});

test('the Bilateral graph is draggable and keyboard edits persist in exported presets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await sessionPreset(page).click();
  const library = page.getByRole('dialog', { name: 'Preset library' });
  await library.getByRole('button', { name: /^Bilateral.*Soft Step/ }).click();
  await page.getByRole('button', { name: 'Bilateral Beats', exact: true }).click();
  await page.getByRole('slider', { name: 'Pulse length' }).press('End');
  await expect(page.getByText(/Fitted to one beat/)).toBeVisible();
  await page.getByRole('checkbox', { name: 'Let tails overlap' }).check();
  await expect(page.getByText(/Fitted to one beat/)).toHaveCount(0);
  const handle = page.getByRole('slider', { name: 'Decay end and sustain' });
  await handle.scrollIntoViewIfNeeded();
  const point = (await handle.boundingBox())!;
  const chart = (await page.locator('.envelope-plot').boundingBox())!;
  await page.mouse.move(point.x + point.width / 2, point.y + point.height / 2);
  await page.mouse.down();
  await page.mouse.move(point.x + point.width / 2, chart.y + chart.height / 4, { steps: 4 });
  await page.mouse.up();
  const sustain = page.getByRole('slider', { name: 'Sustain', exact: true });
  const value = Number(await sustain.getAttribute('aria-valuenow'));
  expect(value).toBeCloseTo(0.75, 1);
  await handle.press('ArrowUp');
  await expect(sustain).toHaveAttribute('aria-valuenow', String(Math.round((value + 0.01) * 100) / 100));
  await page.getByRole('combobox', { name: 'Body waveform' }).selectOption('triangle');
  await page.getByRole('button', { name: 'Preset library' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export current' }).click();
  const stream = await (await download).createReadStream();
  const exported = JSON.parse(Buffer.concat(await stream.toArray()).toString());
  expect(exported.bilateral).toMatchObject({ lengthMs: 2400, shape: { overlap: true, waveform: 'triangle',
    sustain: Math.round((value + 0.01) * 100) / 100 } });
});

test('turning engines off retires their sources and preserves mixer levels', async ({ page }) => {
  test.setTimeout(45_000);
  await page.addInitScript(() => {
    const retired: string[] = [];
    const stop = AudioScheduledSourceNode.prototype.stop;
    AudioScheduledSourceNode.prototype.stop = function (at) {
      retired.push(this.constructor.name);
      return stop.call(this, at);
    };
    const disconnect = AudioNode.prototype.disconnect;
    AudioNode.prototype.disconnect = function (...args: unknown[]) {
      if (this instanceof AudioWorkletNode) retired.push('Worklet');
      Reflect.apply(disconnect, this, args);
    };
    Object.assign(window, { retired });
  });
  await page.goto('/');
  const names = ['Brainwave', 'Nature', 'Synth Pad', 'Bilateral Beats'];
  await page.getByRole('button', { name: 'Enable Bilateral Beats' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByText('Field recordings active')).toBeVisible({ timeout: 15_000 });
  for (const name of names) {
    const level = page.getByRole('slider', { name: name + ' level' });
    const power = page.getByRole('button', { name: 'Enable ' + name, exact: true });
    await level.press('End');
    await power.click();
    await expect(power).toHaveAttribute('aria-pressed', 'false');
    await expect(level).toHaveAttribute('aria-valuenow', '1');
  }
  const count = (name: string) => page.evaluate((type) =>
    (window as Window & { retired?: string[] }).retired?.filter((entry) => entry === type).length ?? 0, name);
  await expect.poll(() => count('OscillatorNode')).toBeGreaterThanOrEqual(20);
  await expect.poll(() => count('AudioBufferSourceNode')).toBeGreaterThan(0);
  await expect.poll(() => count('Worklet')).toBeGreaterThanOrEqual(6);
  const power = page.getByRole('button', { name: 'Enable Bilateral Beats' });
  await power.click();
  await expect(power).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('slider', { name: 'Bilateral Beats level' })).toHaveAttribute('aria-valuenow', '1');
});
