/*
 * Ovládání pro Meta Quest 3 bez ovladačů (sledování rukou).
 * NEUPRAVOVAT – připravil učitel. Použití je popsané v .github/copilot-instructions.md.
 *
 *  class="clickable"  -> událost "click"     (namiř paprskem z ruky + štípni prsty; na PC klik myší na objekt)
 *  grabbable          -> události "uchopeno" / "pusteno" (chycení rukou, jen v brýlích)
 *  dotyk              -> událost "dotyk"     (dotek ukazováčkem; na PC se simuluje klikem)
 */

// Je hráč v brýlích (VR i AR)? Na PC a ve 2D prohlížeči Questu vrací false.
function veBrylich(scena) {
  return !!(scena.xrSession && scena.renderer && scena.renderer.xr.isPresenting);
}

// Kurzor myši: na PC i ve 2D prohlížeči Questu míří tam, kam ukazuje myš / paprsek ruky
// (ne do středu pohledu). V brýlích se vypne, tam se míří paprsky z rukou (paprsek-ruky).
AFRAME.registerComponent('kurzor-mysi', {
  schema: {
    objekty: { default: '.clickable' },
    dosah: { default: 20 }
  },
  init: function () {
    this.zapnuto = false;
    this.zapni();
  },
  zapni: function () {
    this.el.setAttribute('raycaster', { objects: this.data.objekty, far: this.data.dosah, enabled: true });
    this.el.setAttribute('cursor', { rayOrigin: 'mouse', fuse: false });
    this.zapnuto = true;
  },
  vypni: function () {
    this.el.removeAttribute('cursor');
    this.el.setAttribute('raycaster', 'enabled', false);
    this.zapnuto = false;
  },
  tick: function () {
    // Kontrola každý snímek – nezáleží na pořadí událostí enter-vr / exit-vr.
    var vr = veBrylich(this.el.sceneEl);
    if (vr && this.zapnuto) { this.vypni(); }
    if (!vr && !this.zapnuto) { this.zapni(); }
  }
});

// Paprsek z ruky (v brýlích). Míří stejně jako systémový paprsek Questu;
// štípnutí prstů té ruky vyvolá "click" na .clickable objektu, na který paprsek míří.
// Na cíli vznikají i "mouseenter" / "mouseleave" jako u kurzoru na PC.
AFRAME.registerComponent('paprsek-ruky', {
  dependencies: ['hand-tracking-grab-controls'],
  schema: {
    objekty: { default: '.clickable' },
    dosah: { default: 20 },
    barva: { default: '#ffffff' },
    barvaNajeti: { default: '#4caf50' }
  },
  init: function () {
    var self = this;
    var data = this.data;
    this.ruka = this.el.getAttribute('hand-tracking-grab-controls').hand;
    this.cil = null;
    this.stisknuto = null;

    // Paprsek je samostatná entita uvnitř ruky; její polohu nastavujeme každý snímek.
    this.paprsek = document.createElement('a-entity');
    this.paprsek.setAttribute('raycaster', {
      objects: data.objekty, far: data.dosah, enabled: false,
      showLine: false, lineColor: data.barva, lineOpacity: 0.7
    });
    this.el.appendChild(this.paprsek);

    // Tečka v místě, kam paprsek míří.
    this.tecka = document.createElement('a-sphere');
    this.tecka.setAttribute('radius', 0.012);
    this.tecka.setAttribute('material', { shader: 'flat', color: data.barvaNajeti, depthTest: false });
    this.tecka.object3D.visible = false;
    this.tecka.object3D.renderOrder = 999;
    this.el.sceneEl.appendChild(this.tecka);

    this.el.addEventListener('pinchstarted', function () {
      // Ruka je u objektu, který jde chytit – štípnutí ho chytí, neklikáme.
      var chyceni = self.el.components['hand-tracking-grab-controls'];
      if (chyceni && chyceni.collidedEl) { return; }
      self.stisknuto = self.cil;
      if (self.cil) { self.cil.emit('mousedown', { cursorEl: self.el }); }
    });
    this.el.addEventListener('pinchended', function () {
      var stisknuto = self.stisknuto;
      self.stisknuto = null;
      if (!stisknuto) { return; }
      stisknuto.emit('mouseup', { cursorEl: self.el });
      if (stisknuto === self.cil) { stisknuto.emit('click', { cursorEl: self.el }); }
    });
  },
  tick: function () {
    var paprsek = this.paprsek;
    var raycaster = paprsek.components.raycaster;
    if (!raycaster) { return; }
    var poza = this.najdiPozu();
    if (!poza) {
      if (raycaster.data.enabled) {
        paprsek.setAttribute('raycaster', { enabled: false, showLine: false });
      }
      this.nastavCil(null);
      return;
    }
    if (!raycaster.data.enabled) {
      paprsek.setAttribute('raycaster', { enabled: true, showLine: true });
    }
    // Póza je v souřadnicích hráče (#hrac), stejně jako ruka – stačí ji zkopírovat.
    paprsek.object3D.position.copy(poza.transform.position);
    paprsek.object3D.quaternion.copy(poza.transform.orientation);

    var zasah = raycaster.intersections[0];
    this.nastavCil(zasah ? zasah.object.el : null);
    if (zasah) { this.tecka.object3D.position.copy(zasah.point); }
    this.tecka.object3D.visible = !!zasah;
  },
  najdiPozu: function () {
    var scena = this.el.sceneEl;
    var snimek = scena.frame;
    var session = scena.xrSession;
    if (!snimek || !session || !veBrylich(scena)) { return null; }
    var prostor = scena.renderer.xr.getReferenceSpace();
    var zdroje = session.inputSources;
    for (var i = 0; i < zdroje.length; i++) {
      if (zdroje[i].hand && zdroje[i].handedness === this.ruka) {
        return snimek.getPose(zdroje[i].targetRaySpace, prostor);
      }
    }
    return null;
  },
  nastavCil: function (novy) {
    if (novy === this.cil) { return; }
    if (this.cil) { this.cil.emit('mouseleave', { cursorEl: this.el }); }
    this.cil = novy;
    if (novy) { novy.emit('mouseenter', { cursorEl: this.el }); }
    var barva = novy ? this.data.barvaNajeti : this.data.barva;
    this.paprsek.setAttribute('raycaster', 'lineColor', barva);
    if (!novy) { this.tecka.object3D.visible = false; }
  },
  remove: function () {
    this.nastavCil(null);
    this.el.removeChild(this.paprsek);
    this.tecka.parentNode.removeChild(this.tecka);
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
      if (!veBrylich(el.sceneEl)) { el.emit('dotyk'); }
    });
  },
  tick: function () {
    if (!veBrylich(this.el.sceneEl)) { return; }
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
