import { MAP_HEIGHT, MAP_WIDTH } from '../game/map';

export class Camera {
  x = MAP_WIDTH / 2;
  y = MAP_HEIGHT / 2;
  zoom = 0.85;
  minZoom = 0.36;
  maxZoom = 1.32;
  viewW = 1280;
  viewH = 720;
  // Screen space covered by the DOM HUD (top bar / bottom deck). The camera
  // centers and clamps inside the playable strip between them so the map edge
  // never hides behind the deck.
  insetTop = 0;
  insetBottom = 0;

  setViewport(w: number, h: number): void {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    this.clamp();
  }

  setInsets(top: number, bottom: number): void {
    this.insetTop = Math.max(0, top);
    this.insetBottom = Math.max(0, bottom);
    this.clamp();
  }

  private get usableH(): number {
    return Math.max(120, this.viewH - this.insetTop - this.insetBottom);
  }

  get offsetX(): number {
    return this.viewW / 2 - this.x * this.zoom;
  }

  get offsetY(): number {
    return this.insetTop + this.usableH / 2 - this.y * this.zoom;
  }

  clamp(): void {
    this.zoom = Math.min(this.maxZoom, Math.max(this.minZoom, this.zoom));
    const halfW = this.viewW / (2 * this.zoom);
    const halfH = this.usableH / (2 * this.zoom);
    if (halfW * 2 >= MAP_WIDTH) this.x = MAP_WIDTH / 2;
    else this.x = Math.min(MAP_WIDTH - halfW, Math.max(halfW, this.x));
    if (halfH * 2 >= MAP_HEIGHT) this.y = MAP_HEIGHT / 2;
    else this.y = Math.min(MAP_HEIGHT - halfH, Math.max(halfH, this.y));
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: (sx - this.offsetX) / this.zoom,
      y: (sy - this.offsetY) / this.zoom,
    };
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return {
      x: wx * this.zoom + this.offsetX,
      y: wy * this.zoom + this.offsetY,
    };
  }

  centerOn(wx: number, wy: number): void {
    this.x = wx;
    this.y = wy;
    this.clamp();
  }

  panByScreen(dx: number, dy: number): void {
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
    this.clamp();
  }

  panByWorld(dx: number, dy: number): void {
    this.x += dx;
    this.y += dy;
    this.clamp();
  }

  zoomAt(screenX: number, screenY: number, nextZoom: number): void {
    const before = this.screenToWorld(screenX, screenY);
    this.zoom = Math.min(this.maxZoom, Math.max(this.minZoom, nextZoom));
    const after = this.screenToWorld(screenX, screenY);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }
}
