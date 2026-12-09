'use strict';

const { USER, ADMIN, PROFILE, RUN } = require('./newman_harness.cjs');
const MEDICINE = '88888888-8888-4888-8888-888888888888';
const PREDICTION = '99999999-9999-4999-8999-999999999999';
const page = items => ({ items, pageNumber: 1, pageSize: 100, totalCount: items.length });

function recoveryServer(noOp = '') {
  const state = { medicine: true, profile: true, prediction: true, active: true,
    adminSessions: new Set(['synthetic-admin-token']), deactivatedWithData: false };
  const user = () => ({ id: USER, email: `postman_${RUN}@example.com`, isActive: state.active, role: 'User' });
  const respond = request => {
    const token = request.headers.authorization?.replace('Bearer ', '');
    if (request.path === '/api/auth/login') {
      if (request.body.email === 'admin@example.com') {
        state.adminSessions.add('new-admin');
        return { status: 200, body: { token: 'new-admin', user: { id: ADMIN, role: 'Admin' } } };
      }
      return { status: 200, body: { token: 'owner', user: user() } };
    }
    if (request.path === '/api/auth/logout') {
      if (noOp !== 'admin logout' && !(noOp === 'final admin logout' && token === 'new-admin')) state.adminSessions.delete(token);
      return { status: 204 };
    }
    if (request.path === '/api/auth/me') {
      if (state.adminSessions.has(token)) return { status: 200, body: { id: ADMIN } };
      return token === 'owner' && state.active ? { status: 200, body: user() } : { status: 401 };
    }
    if (request.path === '/api/admin/medicines') return { status: 200, body: page(state.medicine ? [{ id: MEDICINE, productName: `Postman Medicine ${RUN}` }] : []) };
    if (request.path === `/api/admin/catalog/medicines/${MEDICINE}`) {
      if (noOp !== 'medicine') state.medicine = false;
      return { status: 204 };
    }
    if (request.path === `/api/admin/medicines/${MEDICINE}`) return { status: state.medicine ? 200 : 404, body: { id: MEDICINE } };
    if (['/api/admin/knowledge-documents', '/api/admin/images'].includes(request.path)) return { status: 200, body: page([]) };
    if (['/api/plants', '/api/diseases'].includes(request.path)) return { status: 200, body: [] };
    if (request.path === '/api/admin/users') return { status: 200, body: page([user()]) };
    if (request.path === '/api/agricultural-profiles') return { status: 200, body: state.profile ? [{ id: PROFILE, name: `Vuon Ca Chua ${RUN}` }] : [] };
    if (request.path === `/api/agricultural-profiles/${PROFILE}`) {
      if (request.method === 'DELETE') {
        if (token !== 'owner') return { status: 403 };
        if (noOp !== 'profile') state.profile = false;
        return { status: 204 };
      }
      return { status: state.profile ? 200 : 404, body: { id: PROFILE } };
    }
    if (request.path === '/api/predictions') return { status: 200, body: page(state.prediction ? [{ id: PREDICTION }] : []) };
    if (request.path === `/api/predictions/${PREDICTION}`) {
      if (request.method === 'DELETE') {
        if (!state.adminSessions.has(token)) return { status: 403 };
        if (noOp !== 'prediction') state.prediction = false;
        return { status: 204 };
      }
      return { status: state.prediction ? 200 : 404, body: { id: PREDICTION } };
    }
    if (request.path.endsWith('/status')) {
      state.deactivatedWithData = state.profile || state.prediction;
      if (noOp !== 'user status') state.active = false;
      return { status: 200, body: { ...user(), isActive: false } };
    }
    if (request.path === `/api/admin/users/${USER}`) return { status: 200, body: user() };
  };
  return { state, respond, clearFault() { noOp = ''; } };
}

module.exports = { recoveryServer };
