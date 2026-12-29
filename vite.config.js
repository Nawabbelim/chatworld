// The security policy makes the browser block connections to other servers.
const csp = "default-src 'self'; connect-src 'self'; object-src 'none'; form-action 'none'; base-uri 'none'";
export default {
  base: './',
  esbuild: { jsx: 'automatic' },
  worker: { format: 'es' },
  // GitHub Pages cannot send custom headers, so the built page also carries the policy.
  plugins: [{ name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend',
    attrs: { 'http-equiv': 'Content-Security-Policy', content: csp } }] }],
  preview: { host: '127.0.0.1', port: 4173, strictPort: true, headers: { 'Content-Security-Policy': csp } },
};
