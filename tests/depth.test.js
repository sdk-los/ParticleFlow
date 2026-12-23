const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const sources = ['constants.js', 'config.js', 'utils.js', 'particle.js'].map((file) =>
  fs.readFileSync(path.join(root, 'js', file === 'particle.js' ? 'particle.js' : file), 'utf8')
);

function loadSystem() {
  const context = {
    window: {
      innerWidth: 1200,
      innerHeight: 800,
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    },
    performance: { now: () => 0 },
  };
  context.window.window = context.window;
  context.window.ParticleSystem = {};
  vm.createContext(context);
  sources.forEach((source) => vm.runInContext(source, context));
  const { ParticleSystem } = context.window;
  ParticleSystem.canvasBounds = { width: 1200, height: 800 };
  ParticleSystem.isPointerActive = () => false;
  return ParticleSystem;
}

test('depth render state makes nearer particles larger and brighter', () => {
  const ParticleSystem = loadSystem();
  const { config, Particle } = ParticleSystem;
  config.depthEnabled = true;
  config.depthStrength = 1;
  config.parallaxStrength = 24;
  config.shadowBlur = 20;

  const far = new Particle(100, 100);
  const near = new Particle(100, 100);
  far.depth = 0;
  near.depth = 1;

  const farState = far.getRenderState();
  const nearState = near.getRenderState();

  assert.ok(nearState.size > farState.size);
  assert.ok(nearState.opacity > farState.opacity);
  assert.ok(nearState.shadowBlur > farState.shadowBlur);
});

test('screen split palette assigns colors by position, supports tilt and three zones', () => {
  const ParticleSystem = loadSystem();
  const { config } = ParticleSystem;
  config.screenSplitColor1 = '#111111';
  config.screenSplitColor2 = '#222222';
  config.screenSplitColor3 = '#333333';

  assert.equal(ParticleSystem.getScreenSplitParticleColor(100, 400), '#111111');
  assert.equal(ParticleSystem.getScreenSplitParticleColor(1100, 400), '#222222');

  config.screenSplitAngle = 90;
  assert.equal(ParticleSystem.getScreenSplitParticleColor(600, 100), '#111111');
  assert.equal(ParticleSystem.getScreenSplitParticleColor(600, 700), '#222222');

  config.screenSplitCount = 3;
  config.screenSplitAngle = 0;
  assert.equal(ParticleSystem.getScreenSplitParticleColor(100, 400), '#111111');
  assert.equal(ParticleSystem.getScreenSplitParticleColor(600, 400), '#222222');
  assert.equal(ParticleSystem.getScreenSplitParticleColor(1100, 400), '#333333');
});

test('screen split animation rotates the divider and refreshes runtime random colors', () => {
  const ParticleSystem = loadSystem();
  const { config } = ParticleSystem;
  config.screenSplitAngle = 0;
  config.screenSplitAngleAnimated = true;
  config.screenSplitAngleSpeed = 90;
  ParticleSystem.resetScreenSplitAnimation();
  ParticleSystem.updateScreenSplitAnimation(1000);
  ParticleSystem.updateScreenSplitAnimation(2000);
  assert.equal(ParticleSystem.screenSplitAnimationState.angle, 90);

  config.screenSplitRandomColors = true;
  config.screenSplitColorChangeSpeed = 1;
  ParticleSystem.resetScreenSplitAnimation();
  ParticleSystem.updateScreenSplitAnimation(1000);
  const firstColors = ParticleSystem.screenSplitAnimationState.colors;
  assert.equal(firstColors.length, 3);
  assert.match(firstColors[0], /^hsl\(/);
  ParticleSystem.updateScreenSplitAnimation(1500);
  assert.strictEqual(ParticleSystem.screenSplitAnimationState.colors, firstColors);
  ParticleSystem.updateScreenSplitAnimation(2000);
  assert.notStrictEqual(ParticleSystem.screenSplitAnimationState.colors, firstColors);
});

test('depth settings are exposed in the default configuration and panel', () => {
  const configSource = fs.readFileSync(path.join(root, 'js', 'config.js'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

  assert.match(configSource, /depthEnabled: false/);
  assert.match(configSource, /depthStrength: 0\.65/);
  assert.match(configSource, /bloom: 0/);
  assert.match(indexHtml, /<span>Эффекты<\/span>[\s\S]*data-setting="shadowBlur"/);
  assert.match(indexHtml, /<span>Эффекты<\/span>[\s\S]*data-setting="bloom"/);
  assert.match(indexHtml, /<span>Эффекты<\/span>[\s\S]*data-setting="depthEnabled"/);
  assert.match(indexHtml, /<span class="section-hint">Нагрузка и FPS<\/span>/);
  assert.match(indexHtml, /data-setting="depthEnabled"/);
  assert.match(indexHtml, /data-setting="parallaxStrength"/);
  assert.match(indexHtml, /data-depth-setting hidden/);
  assert.match(indexHtml, /Что такое сила глубины\?/);
  assert.match(indexHtml, /Что такое сила параллакса\?/);
  assert.match(indexHtml, /Что такое скорость глубины\?/);
  assert.match(indexHtml, /data-setting="screenSplitCount"/);
  assert.match(indexHtml, /data-setting="screenSplitAngle"/);
});
