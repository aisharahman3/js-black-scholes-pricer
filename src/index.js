'use strict';

/*
 * Black-Scholes-Merton pricing for European options.
 *
 * Conventions used throughout:
 *   S     spot price of the underlying
 *   K     strike
 *   t     time to expiry, in years
 *   r     continuously-compounded risk-free rate
 *   sigma annualised volatility (as a decimal, e.g. 0.2 for 20%)
 *   q     continuous dividend yield (defaults to 0)
 *
 * The zero-dividend closed form is the classic Black-Scholes result; carrying
 * q through gives the Merton dividend extension.
 */

// Abramowitz & Stegun 7.1.26 approximation of erf, good to ~1.5e-7.
function erf(x) {
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x);

  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const s = 1 / (1 + p * x);
  const y = 1 - ((((a5 * s + a4) * s + a3) * s + a2) * s + a1) * s * Math.exp(-x * x);
  return sign * y;
}

// Standard normal CDF via erf.
function normCdf(x) {
  return 0.5 * (1 + erf(x / Math.SQRT2));
}

// Standard normal PDF.
function normPdf(x) {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function d1(S, K, t, r, sigma, q) {
  return (Math.log(S / K) + (r - q + 0.5 * sigma * sigma) * t) / (sigma * Math.sqrt(t));
}

function d2(S, K, t, r, sigma, q) {
  return d1(S, K, t, r, sigma, q) - sigma * Math.sqrt(t);
}

/**
 * Price a European option.
 * @param {'call'|'put'} type
 * @returns {number} present value of the option
 */
function price(type, S, K, t, r, sigma, q = 0) {
  if (t <= 0 || sigma <= 0) {
    // Degenerate: fall back to discounted intrinsic value.
    const fwd = S * Math.exp(-q * t) - K * Math.exp(-r * t);
    return type === 'call' ? Math.max(fwd, 0) : Math.max(-fwd, 0);
  }
  const D1 = d1(S, K, t, r, sigma, q);
  const D2 = D1 - sigma * Math.sqrt(t);
  const dfR = Math.exp(-r * t);
  const dfQ = Math.exp(-q * t);

  if (type === 'call') {
    return S * dfQ * normCdf(D1) - K * dfR * normCdf(D2);
  } else if (type === 'put') {
    return K * dfR * normCdf(-D2) - S * dfQ * normCdf(-D1);
  }
  throw new Error("type must be 'call' or 'put'");
}

const callPrice = (S, K, t, r, sigma, q = 0) => price('call', S, K, t, r, sigma, q);
const putPrice = (S, K, t, r, sigma, q = 0) => price('put', S, K, t, r, sigma, q);

/**
 * The full set of first- and second-order Greeks.
 * Theta is returned per-year; divide by 365 for a per-calendar-day figure.
 * Vega and rho are per unit change (1.0 = 100 vol points / 100% rate); scale
 * by 0.01 if you want the "per 1%" market convention.
 */
function greeks(type, S, K, t, r, sigma, q = 0) {
  const D1 = d1(S, K, t, r, sigma, q);
  const D2 = D1 - sigma * Math.sqrt(t);
  const dfR = Math.exp(-r * t);
  const dfQ = Math.exp(-q * t);
  const pdf = normPdf(D1);
  const sqrtT = Math.sqrt(t);

  const gamma = (dfQ * pdf) / (S * sigma * sqrtT);
  const vega = S * dfQ * pdf * sqrtT;

  let delta, theta, rho;
  if (type === 'call') {
    delta = dfQ * normCdf(D1);
    theta =
      -(S * dfQ * pdf * sigma) / (2 * sqrtT) -
      r * K * dfR * normCdf(D2) +
      q * S * dfQ * normCdf(D1);
    rho = K * t * dfR * normCdf(D2);
  } else {
    delta = -dfQ * normCdf(-D1);
    theta =
      -(S * dfQ * pdf * sigma) / (2 * sqrtT) +
      r * K * dfR * normCdf(-D2) -
      q * S * dfQ * normCdf(-D1);
    rho = -K * t * dfR * normCdf(-D2);
  }

  return { delta, gamma, vega, theta, rho };
}

/**
 * Recover the implied volatility that reproduces a given market price.
 * Bisection between 1e-6 and 500% vol -- slower than Newton but robust for the
 * whole surface, including deep wings where vega collapses.
 */
function impliedVol(type, marketPrice, S, K, t, r, q = 0, tol = 1e-8) {
  let lo = 1e-6;
  let hi = 5.0;
  for (let i = 0; i < 200; i++) {
    const mid = 0.5 * (lo + hi);
    const diff = price(type, S, K, t, r, mid, q) - marketPrice;
    if (Math.abs(diff) < tol) return mid;
    if (diff > 0) hi = mid;
    else lo = mid;
  }
  return 0.5 * (lo + hi);
}

module.exports = {
  normCdf,
  normPdf,
  price,
  callPrice,
  putPrice,
  greeks,
  impliedVol,
};
