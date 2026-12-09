// Resolve JSON values before encoding, never substitute raw credentials into JSON text.
if (pm.request.body && pm.request.body.mode === 'raw') {
  function resolveJsonValue(value) {
    if (typeof value === 'string') return value.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g,
      (_, key) => String(pm.variables.get(key) ?? ''));
    if (Array.isArray(value)) return value.map(resolveJsonValue);
    if (value && typeof value === 'object') return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, resolveJsonValue(item)]));
    return value;
  }
  const encoded = JSON.stringify(resolveJsonValue(JSON.parse(pm.request.body.raw)));
  // Prevent the runtime's later interpolation pass from expanding literal {{...}} in a value.
  pm.request.body.update(encoded.replace(/\{\{/g, '\\u007b\\u007b'));
}
