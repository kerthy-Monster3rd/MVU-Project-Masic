const NONCOMBAT_THEATER_PACK = Object.freeze({
  PACK_VER: '1.1.0-noncombat-pack',
  CHARACTER_MODULE,
  CHECK_MODULE,
  LOOT_MODULE,
  VIGNETTE_MODULE,
  MVU_CHARACTER_PARSER,
  MVU_NONCOMBAT_PARSER,
  MVU_NONCOMBAT_ACTOR_HELPER,
  clearAllCaches() {
    [CHARACTER_MODULE, CHECK_MODULE, LOOT_MODULE, VIGNETTE_MODULE].forEach(m => {
      try { if (m && typeof m.clearCache === 'function') m.clearCache(); } catch (_) {}
    });
  }
});
