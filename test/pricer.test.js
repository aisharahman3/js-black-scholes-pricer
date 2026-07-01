'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  normCdf,
  callPrice,
  putPrice,
  greeks,
  impliedVol,
} = require('../src/index.js');

test('normCdf at 0 is 0.5', () => {
  assert.ok(Math.abs(normCdf(0) - 0.5) < 1e-9);
});

test('normCdf(1.96) ~ 0.975', () => {
  assert.ok(Math.abs(normCdf(1.96) - 0.975) < 1e-4);
});

test('ATM call: S=K=100, t=1, r=0, sigma=0.2 -> ~7.9656', () => {
  // With r=0 the ATM call value is S*(2*N(sigma/2)-1) = 7.9656.
  const c = callPrice(100, 100, 1, 0.0, 0.2);
  assert.ok(Math.abs(c - 7.9656) < 1e-3, `got ${c}`);
});

test('classic Black-Scholes ATM ~ 10.4506', () => {
  // Textbook figure: S=K=100, t=1, r=0.05, sigma=0.2, q=0.
  const c = callPrice(100, 100, 1, 0.05, 0.2);
  assert.ok(Math.abs(c - 10.4506) < 1e-3, `got ${c}`);
});

test('put-call parity holds', () => {
  const S = 100, K = 95, t = 0.75, r = 0.03, sigma = 0.25;
  const c = callPrice(S, K, t, r, sigma);
  const p = putPrice(S, K, t, r, sigma);
  // C - P = S - K e^{-rt}
  const lhs = c - p;
  const rhs = S - K * Math.exp(-r * t);
  assert.ok(Math.abs(lhs - rhs) < 1e-6, `parity off by ${lhs - rhs}`);
});

test('call delta of a deep ITM option approaches 1', () => {
  const g = greeks('call', 200, 100, 1, 0.05, 0.2);
  assert.ok(g.delta > 0.98, `delta ${g.delta}`);
  assert.ok(g.gamma > 0);
  assert.ok(g.vega > 0);
});

test('implied vol inverts the pricer', () => {
  const trueVol = 0.32;
  const S = 120, K = 110, t = 0.5, r = 0.02;
  const mkt = callPrice(S, K, t, r, trueVol);
  const iv = impliedVol('call', mkt, S, K, t, r);
  assert.ok(Math.abs(iv - trueVol) < 1e-4, `got ${iv}`);
});

test('expired option is worth its intrinsic value', () => {
  assert.equal(callPrice(120, 100, 0, 0.05, 0.2), 20);
  assert.equal(putPrice(80, 100, 0, 0.05, 0.2), 20);
});
