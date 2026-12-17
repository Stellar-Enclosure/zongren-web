/* global window */
// Runtime configuration for Zongren web (public non-secret fields only).
// Deployments may mount a ConfigMap over /srv/app/config.js to override environment values.
window.__STELLAR_CONFIG__ = window.__STELLAR_CONFIG__ || Object.freeze({
  permissionEnvironment: 'local',
  permissionNamespace: 'default',
  // apiBaseUrl: '/zongren',
  // oauthConfig: {},
});
