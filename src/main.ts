import './style.css';
import { App } from './app';

const app = new App();
app.init().catch((error: unknown) => {
  console.error('Sunderfront failed to start:', error);
  const root = document.getElementById('overlay-root');
  if (root) {
    root.innerHTML = `
      <div class="overlay-backdrop">
        <section class="overlay-card compact">
          <div class="ov-eyebrow"><span class="dot"></span> STARTUP ERROR</div>
          <h1 class="ov-title" style="font-size:36px">CANNOT START</h1>
          <p class="ov-sub">Sunderfront needs a browser with WebGL2 and Canvas 2D. Try a current version of Chrome, Edge, Firefox or Samsung Internet.</p>
        </section>
      </div>`;
  }
});
