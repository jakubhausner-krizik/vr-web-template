/*
 * Ovládání pro Meta Quest 3 bez ovladačů (sledování rukou).
 * NEUPRAVOVAT – připravil učitel. Použití je popsané v .github/copilot-instructions.md.
 *
 *  class="clickable"  -> událost "click"     (podívej se + štípni prsty; na PC klik myší)
 *  grabbable          -> události "uchopeno" / "pusteno" (chycení rukou, jen v brýlích)
 *  dotyk              -> událost "dotyk"     (dotek ukazováčkem; na PC se simuluje klikem)
 */

// Zaměřovač uprostřed pohledu zezelená, když míří na .clickable objekt.
AFRAME.registerComponent('zamerovac', {
  schema: {
    barva: { default: '#ffffff' },
    barvaNajeti: { default: '#4caf50' }
  },
  init: function () {
    var ring = this.el;
    var data = this.data;
    var kamera = ring.parentEl;
    ring.object3D.renderOrder = 999;
    kamera.addEventListener('mouseenter', function () {
      ring.setAttribute('material', 'color', data.barvaNajeti);
    });
    kamera.addEventListener('mouseleave', function () {
      ring.setAttribute('material', 'color', data.barva);
    });
  }
});

// Přeposílá chycení/puštění z ruky na chycený objekt jako "uchopeno" / "pusteno".
AFRAME.registerSystem('uchopeni', {
  init: function () {
    this.el.addEventListener('grabstarted', function (evt) {
      if (!evt.target.hasAttribute('hand-tracking-grab-controls')) { return; }
      evt.detail.grabbedEl.emit('uchopeno', { ruka: evt.target });
    });
    this.el.addEventListener('grabended', function (evt) {
      if (!evt.target.hasAttribute('hand-tracking-grab-controls')) { return; }
      evt.detail.grabbedEl.emit('pusteno', { ruka: evt.target });
    });
  }
});

// Vyvolá událost "dotyk", když se objektu dotkne špička ukazováčku.
AFRAME.registerComponent('dotyk', {
  schema: {
    okraj: { default: 0.01 } // tolerance v metrech
  },
  init: function () {
    var el = this.el;
    this.box = new THREE.Box3();
    this.bod = new THREE.Vector3();
    this.dotykano = false;
    this.ruce = el.sceneEl.querySelectorAll('[hand-tracking-grab-controls]');
    // Na PC (mimo VR) jde dotyk vyzkoušet kliknutím.
    el.classList.add('clickable');
    el.addEventListener('click', function () {
      if (!el.sceneEl.is('vr-mode')) { el.emit('dotyk'); }
    });
  },
  tick: function () {
    if (!this.el.sceneEl.is('vr-mode')) { return; }
    var dotyka = false;
    this.box.setFromObject(this.el.object3D).expandByScalar(this.data.okraj);
    for (var i = 0; i < this.ruce.length; i++) {
      var ruka = this.ruce[i];
      var ovladani = ruka.components['hand-tracking-controls'];
      if (!ovladani || !ovladani.hasPoses) { continue; }
      this.bod.copy(ovladani.indexTipPosition);
      ruka.object3D.localToWorld(this.bod);
      if (this.box.containsPoint(this.bod)) { dotyka = true; break; }
    }
    if (dotyka && !this.dotykano) { this.el.emit('dotyk'); }
    this.dotykano = dotyka;
  }
});
