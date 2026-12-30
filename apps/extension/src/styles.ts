/** Los colores de SaerTa. En un panel aislado: ni cambia Classroom ni Classroom lo cambia. */
export const styles = `
section {
  position: fixed;
  left: 1rem;
  bottom: 1rem;
  z-index: 2147483647;
  box-sizing: border-box;
  width: 20rem;
  max-width: calc(100vw - 2rem);
  max-height: 80vh;
  overflow-y: auto;
  padding: 1rem;
  border: 2px solid #0b6670;
  border-radius: 1rem;
  background: #ffffff;
  color: #0c3a42;
  font: 16px/1.5 system-ui, sans-serif;
  box-shadow: 0 4px 16px rgb(0 0 0 / 25%);
}
h2 { padding-right: 2.5rem; display: flex; align-items: center; gap: 0.5rem; margin: 0 0 0.5rem; font-size: 1.125rem; font-weight: 800; }
h2 svg { width: 2rem; height: 2rem; }
h3 { margin: 0 0 0.5rem; font-size: 1.125rem; }
p { margin: 0.5rem 0; }
ul { margin: 0.5rem 0; padding-left: 1.25rem; }
a { color: #0b6670; }
.warning { padding: 0.5rem 0.75rem; border-left: 4px solid #f47b2a; background: #fff0e2; }
button {
  padding: 0.5rem 1rem;
  border: 2px solid #0b6670;
  border-radius: 0.625rem;
  background: #0b6670;
  color: #ffffff;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
button:hover { border-color: #084e56; background: #084e56; }
.secondary { background: #ffffff; color: #0b6670; }
.secondary:hover { background: #e3f1f1; }
.close {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  width: 2.25rem;
  height: 2.25rem;
  padding: 0;
  border-color: transparent;
  background: transparent;
  color: #0c3a42;
  font-size: 1.5rem;
  line-height: 1;
}
.close:hover { border-color: #0b6670; background: #e3f1f1; }
:focus-visible { outline: 3px solid #0b6670; outline-offset: 2px; }
`;
