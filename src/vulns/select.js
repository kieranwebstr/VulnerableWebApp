// Secure-mode switch.
//
// Every deliberately vulnerable feature is written as a pair of implementations:
// the vulnerable one students attack, and a fixed one that shows the correct
// approach. This helper picks one based on SECURE_MODE, once, at startup.
//
// Usage (from a route module):
//   const lookup = choose(config, {
//     vulnerable: (q) => ...,   // tagged  // VULN <challenge-id>
//     secure:     (q) => ...,
//   });
//
// Phase 1 only contains secure code, so nothing uses this yet. Phase 3 challenges
// are built on it.
function choose(config, impls) {
  if (typeof impls.vulnerable !== 'function' || typeof impls.secure !== 'function') {
    throw new Error('choose() needs both a vulnerable and a secure implementation');
  }
  return config.secureMode ? impls.secure : impls.vulnerable;
}

module.exports = { choose };
