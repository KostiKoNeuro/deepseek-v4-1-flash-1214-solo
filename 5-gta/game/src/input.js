// ============================================================================
// Keyboard & mouse input
// ============================================================================
export class Input {
  constructor(domElement) {
    this.dom = domElement;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.pointerLocked = false;
    this.mouseDown = false;
    this.anyInputAt = 0;
    this.enabled = true;
    this._keyHandlers = [];

    window.addEventListener('keydown', (e) => {
      // don't hijack browser shortcuts except game keys
      if (e.repeat) { if (this._captureCodes.has(e.code)) e.preventDefault(); return; }
      if (this._captureCodes.has(e.code)) e.preventDefault();
      this.keys.add(e.code);
      this.pressed.add(e.code);
      this.anyInputAt = performance.now();
      for (const [code, fn] of this._keyHandlers) if (code === e.code) fn(e);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseDown = false; });

    document.addEventListener('mousemove', (e) => {
      if (this.pointerLocked) {
        this.mouseDX += e.movementX || 0;
        this.mouseDY += e.movementY || 0;
      } else if (this.mouseDown) {
        this.mouseDX += e.movementX || 0;
        this.mouseDY += e.movementY || 0;
      }
    });
    document.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.mouseDown = true;
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.dom;
    });
    this._captureCodes = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'KeyF', 'KeyQ', 'KeyR', 'KeyH']);
  }

  onKey(code, fn) { this._keyHandlers.push([code, fn]); }

  isDown(code) { return this.keys.has(code); }
  wasPressed(code) { return this.pressed.has(code); }
  axis(negCodes, posCodes) {
    let v = 0;
    for (const c of negCodes) if (this.keys.has(c)) v -= 1;
    for (const c of posCodes) if (this.keys.has(c)) v += 1;
    return v;
  }
  endFrame() {
    this.pressed.clear();
    this.mouseDX = 0; this.mouseDY = 0;
  }
  requestPointerLock() {
    try {
      if (!this.pointerLocked && this.dom && this.dom.requestPointerLock) {
        const p = this.dom.requestPointerLock();
        if (p && p.catch) p.catch(() => {});
      }
    } catch (e) { /* ignore */ }
  }
  exitPointerLock() {
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* ignore */ }
  }
  releaseAll() { this.keys.clear(); this.pressed.clear(); this.mouseDown = false; }
}
