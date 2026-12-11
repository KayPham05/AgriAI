// Revoke only the token created by this collection, never logout-all for a shared Admin.
function retireAdminSession(done, fail) {
  const sessionToken = String(pm.variables.get('admin_auth_token') || '');
  if (!sessionToken) { done(); return; }
  const baseUrl = String(pm.variables.get('base_url') || '').replace(/\/+$/, '');
  const header = { Authorization: 'Bearer ' + sessionToken };
  pm.sendRequest({ url: baseUrl + '/api/auth/logout', method: 'POST', header }, function (error, response) {
    if (error || !response || ![204, 401].includes(response.code)) { fail('Admin logout failed; token retained'); return; }
    pm.sendRequest({ url: baseUrl + '/api/auth/me', method: 'GET', header }, function (error, response) {
      if (error || !response || response.code !== 401) { fail('Admin token still usable after logout'); return; }
      const scope = pm.environment && pm.environment.name ? pm.environment : pm.collectionVariables;
      for (const key of ['admin_auth_token', 'adminSessionRunId']) scope.set(key, '');
      done();
    });
  });
}
