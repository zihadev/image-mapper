/* ═══════════════════════════════════════════════════════════════
   IMAGE MAPPER — Application Logic
   Upload image, click to place hotspots, describe & link them,
   then generate ready-to-paste Shoper code.
   ═══════════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  /* ── State ──────────────────────────────────────────────────── */
  const state = {
    imageDataURL: null,     // base64 data URL of the uploaded image
    imageName: '',
    imageNaturalW: 0,
    imageNaturalH: 0,
    points: [],             // { id, xPct, yPct, label, description, url }
    activePointId: null,
    zoom: 1,
    nextId: 1,
  };

  /* ── DOM refs ───────────────────────────────────────────────── */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const dom = {
    uploadZone:     $('#upload-zone'),
    fileInput:      $('#file-input'),
    imageCanvas:    $('#image-canvas'),
    imageWrapper:   $('#image-wrapper'),
    baseImage:      $('#base-image'),
    canvasToolbar:  $('#canvas-toolbar'),
    imageDimensions: $('#image-dimensions'),
    zoomLevel:      $('#zoom-level'),

    pointsList:     $('#points-list'),
    pointsCount:    $('#points-count'),
    btnGenerateCode: $('#btn-generate-code'),
    btnClearAll:    $('#btn-clear-all'),
    btnChangeImage: $('#btn-change-image'),
    btnZoomIn:      $('#btn-zoom-in'),
    btnZoomOut:     $('#btn-zoom-out'),
    btnZoomReset:   $('#btn-zoom-reset'),
    btnExportJSON:  $('#btn-export-json'),
    btnImportJSON:  $('#btn-import-json'),
    jsonImportInput: $('#json-import-input'),

    codeModal:      $('#code-modal'),
    btnCloseModal:  $('#btn-close-modal'),
    btnCopyCode:    $('#btn-copy-code'),
    codeAll:        $('#code-all code'),
    codeHTML:       $('#code-html code'),
    codeCSS:        $('#code-css code'),
    codeJS:         $('#code-js code'),
    toastContainer: $('#toast-container'),

    // SVE
    btnGenerateSVE: $('#btn-generate-sve'),
    sveModal:       $('#sve-modal'),
    btnCloseSveModal: $('#btn-close-sve-modal'),
    btnCopySve:     $('#btn-copy-sve'),
    btnDownloadSve: $('#btn-download-sve'),
    sveSchema:      $('#sve-schema code'),
    sveTwig:        $('#sve-twig code'),
    sveJs:          $('#sve-js code'),
    sveTranslations: $('#sve-translations code'),
    svePoints:      $('#sve-points code'),
  };

  /* ═══════════════════════════════════════════════════════════════
     IMAGE UPLOAD
     ═══════════════════════════════════════════════════════════════ */

  function handleImageFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      showToast('Wybierz plik graficzny (PNG, JPG, WEBP, SVG)', 'error');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      showToast('Plik za duży — max 20 MB', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      state.imageDataURL = e.target.result;
      state.imageName = file.name;

      const img = new Image();
      img.onload = () => {
        state.imageNaturalW = img.naturalWidth;
        state.imageNaturalH = img.naturalHeight;
        dom.baseImage.src = state.imageDataURL;
        showCanvas();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function showCanvas() {
    dom.uploadZone.classList.add('hidden');
    dom.imageCanvas.classList.remove('hidden');
    dom.canvasToolbar.classList.remove('hidden');
    dom.imageDimensions.textContent = `${state.imageNaturalW} × ${state.imageNaturalH}`;
    setZoom(1);
    renderHotspots();
    updateUI();
  }

  /* Upload zone events */
  dom.uploadZone.addEventListener('click', () => dom.fileInput.click());
  dom.fileInput.addEventListener('change', (e) => {
    if (e.target.files[0]) handleImageFile(e.target.files[0]);
  });

  dom.uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dom.uploadZone.classList.add('dragover');
  });
  dom.uploadZone.addEventListener('dragleave', () => {
    dom.uploadZone.classList.remove('dragover');
  });
  dom.uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dom.uploadZone.classList.remove('dragover');
    if (e.dataTransfer.files[0]) handleImageFile(e.dataTransfer.files[0]);
  });

  dom.btnChangeImage.addEventListener('click', () => {
    dom.fileInput.value = '';
    dom.fileInput.click();
  });

  /* ═══════════════════════════════════════════════════════════════
     ZOOM
     ═══════════════════════════════════════════════════════════════ */

  function setZoom(z) {
    state.zoom = Math.max(0.25, Math.min(4, z));
    dom.imageWrapper.style.transform = `scale(${state.zoom})`;
    dom.zoomLevel.textContent = `${Math.round(state.zoom * 100)}%`;
  }

  dom.btnZoomIn.addEventListener('click', () => setZoom(state.zoom + 0.15));
  dom.btnZoomOut.addEventListener('click', () => setZoom(state.zoom - 0.15));
  dom.btnZoomReset.addEventListener('click', () => setZoom(1));

  dom.imageCanvas.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      setZoom(state.zoom + (e.deltaY < 0 ? 0.1 : -0.1));
    }
  }, { passive: false });

  /* ═══════════════════════════════════════════════════════════════
     CLICKING TO ADD POINTS
     ═══════════════════════════════════════════════════════════════ */

  dom.baseImage.addEventListener('click', (e) => {
    const rect = dom.baseImage.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;

    const point = {
      id: state.nextId++,
      xPct: Math.round(xPct * 100) / 100,
      yPct: Math.round(yPct * 100) / 100,
      label: '',
      description: '',
      url: '',
    };

    state.points.push(point);
    state.activePointId = point.id;
    renderHotspots();
    renderPointsList();
    updateUI();
    showToast(`Punkt #${point.id} dodany`, 'success');

    // Auto-focus the label field for the new point
    requestAnimationFrame(() => {
      const labelInput = document.querySelector(`.point-card[data-id="${point.id}"] input[data-field="label"]`);
      if (labelInput) {
        labelInput.focus();
        // Scroll the card into view
        labelInput.closest('.point-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  });

  /* ═══════════════════════════════════════════════════════════════
     RENDER HOTSPOTS ON CANVAS
     ═══════════════════════════════════════════════════════════════ */

  function renderHotspots() {
    // Remove old hotspots
    dom.imageWrapper.querySelectorAll('.hotspot-marker').forEach(el => el.remove());

    state.points.forEach((pt, idx) => {
      const marker = document.createElement('div');
      marker.className = 'hotspot-marker' + (pt.id === state.activePointId ? ' active' : '');
      marker.dataset.id = pt.id;
      marker.style.left = pt.xPct + '%';
      marker.style.top = pt.yPct + '%';

      marker.innerHTML = `
        <div class="hotspot-dot">${idx + 1}</div>
        <span class="hotspot-pulse"></span>
        <div class="hotspot-label">${escapeHTML(pt.label || `Punkt #${pt.id}`)}</div>
      `;

      marker.addEventListener('click', (e) => {
        e.stopPropagation();
        state.activePointId = pt.id;
        renderHotspots();
        renderPointsList();
      });

      // Enable drag to reposition
      enableDrag(marker, pt);

      dom.imageWrapper.appendChild(marker);
    });
  }

  /* ── Drag hotspot to reposition ────────────────────────────── */
  function enableDrag(marker, point) {
    let isDragging = false;
    let startX, startY;

    marker.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      isDragging = false;
      startX = e.clientX;
      startY = e.clientY;

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!isDragging && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) {
          isDragging = true;
        }
        if (isDragging) {
          ev.preventDefault();
          const rect = dom.baseImage.getBoundingClientRect();
          const xPct = ((ev.clientX - rect.left) / rect.width) * 100;
          const yPct = ((ev.clientY - rect.top) / rect.height) * 100;
          point.xPct = Math.max(0, Math.min(100, Math.round(xPct * 100) / 100));
          point.yPct = Math.max(0, Math.min(100, Math.round(yPct * 100) / 100));
          marker.style.left = point.xPct + '%';
          marker.style.top = point.yPct + '%';
        }
      };

      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        if (isDragging) {
          renderPointsList();
          showToast(`Punkt #${point.id} przesunięty`, 'info');
        }
      };

      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
  }

  /* ═══════════════════════════════════════════════════════════════
     RENDER POINTS LIST (sidebar)
     ═══════════════════════════════════════════════════════════════ */

  function renderPointsList() {
    if (state.points.length === 0) {
      dom.pointsList.innerHTML = `
        <div class="empty-state">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.4">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
          </svg>
          <p>Brak punktów</p>
          <p class="text-muted">Wgraj obraz i klikaj, aby dodawać</p>
        </div>`;
      return;
    }

    dom.pointsList.innerHTML = state.points.map((pt, idx) => `
      <div class="point-card ${pt.id === state.activePointId ? 'active' : ''}" data-id="${pt.id}">
        <div class="point-card-header">
          <div style="display:flex;align-items:center;gap:8px; width: 100%;">
            <span class="point-card-number">${idx + 1}</span>
            <div class="point-card-coords-container">
              <div class="coord-group">
                <span class="coord-label">X (poz):</span>
                <span class="coord-val">${pt.xPct.toFixed(1)}%</span>
                <button class="btn-copy-coord" data-copy-val="${pt.xPct.toFixed(1)}%" title="Kopiuj X">📋</button>
              </div>
              <div class="coord-group">
                <span class="coord-label">Y (pion):</span>
                <span class="coord-val">${pt.yPct.toFixed(1)}%</span>
                <button class="btn-copy-coord" data-copy-val="${pt.yPct.toFixed(1)}%" title="Kopiuj Y">📋</button>
              </div>
              <button class="btn-copy-coord both" data-copy-val="${pt.xPct.toFixed(1)}%, ${pt.yPct.toFixed(1)}%" title="Kopiuj X i Y">📋 XY</button>
            </div>
          </div>
          <div class="point-card-actions">
            <button class="btn-icon btn-delete-point" data-id="${pt.id}" title="Usuń punkt">&times;</button>
          </div>
        </div>
        <div class="point-field">
          <label>Nazwa / Etykieta <button class="btn-copy-field" data-copy-id="${pt.id}" data-copy-field="label" title="Kopiuj">📋</button></label>
          <input type="text" data-id="${pt.id}" data-field="label" value="${escapeAttr(pt.label)}" placeholder="np. Klocki hamulcowe" />
        </div>
        <div class="point-field">
          <label>Opis <button class="btn-copy-field" data-copy-id="${pt.id}" data-copy-field="description" title="Kopiuj">📋</button></label>
          <textarea data-id="${pt.id}" data-field="description" placeholder="Dodatkowy opis...">${escapeHTML(pt.description)}</textarea>
        </div>
        <div class="point-field">
          <label>Adres URL <button class="btn-copy-field" data-copy-id="${pt.id}" data-copy-field="url" title="Kopiuj">📋</button></label>
          <input type="text" data-id="${pt.id}" data-field="url" value="${escapeAttr(pt.url)}" placeholder="https://sklep.pl/kategoria/..." />
        </div>
      </div>
    `).join('');

    // Bind events
    dom.pointsList.querySelectorAll('.point-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn-delete-point') || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        const id = parseInt(card.dataset.id);
        state.activePointId = id;
        renderHotspots();
        renderPointsList();
      });
    });

    dom.pointsList.querySelectorAll('.btn-delete-point').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = parseInt(btn.dataset.id);
        state.points = state.points.filter(p => p.id !== id);
        if (state.activePointId === id) state.activePointId = null;
        renderHotspots();
        renderPointsList();
        updateUI();
        showToast('Punkt usunięty', 'info');
      });
    });

    dom.pointsList.querySelectorAll('input, textarea').forEach(input => {
      input.addEventListener('input', (e) => {
        const id = parseInt(e.target.dataset.id);
        const field = e.target.dataset.field;
        const pt = state.points.find(p => p.id === id);
        if (pt) {
          pt[field] = e.target.value;
          // Update the hotspot label in real-time
          if (field === 'label') {
            const marker = dom.imageWrapper.querySelector(`.hotspot-marker[data-id="${id}"] .hotspot-label`);
            if (marker) marker.textContent = pt.label || `Punkt #${pt.id}`;
          }
        }
      });

      // Don't propagate clicks to the card
      input.addEventListener('click', e => e.stopPropagation());
    });

    // Copy coordinate buttons
    dom.pointsList.querySelectorAll('.btn-copy-coord').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = btn.dataset.copyVal;
        navigator.clipboard.writeText(val).then(() => {
          showToast(`Skopiowano: ${val}`, 'success');
        });
      });
    });

    // Copy field buttons (📋)
    dom.pointsList.querySelectorAll('.btn-copy-field').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = parseInt(btn.dataset.copyId);
        const field = btn.dataset.copyField;
        const pt = state.points.find(p => p.id === id);
        if (pt && pt[field]) {
          navigator.clipboard.writeText(pt[field]).then(() => {
            showToast(`Skopiowano ${field === 'label' ? 'etykietę' : field === 'url' ? 'URL' : 'opis'}`, 'success');
          });
        } else {
          showToast('Pole jest puste', 'info');
        }
      });
    });
  }

  /* ═══════════════════════════════════════════════════════════════
     UI UPDATES
     ═══════════════════════════════════════════════════════════════ */

  function updateUI() {
    dom.pointsCount.textContent = state.points.length;
    dom.btnGenerateCode.disabled = state.points.length === 0;
    dom.btnGenerateSVE.disabled = state.points.length === 0;
  }

  /* ═══════════════════════════════════════════════════════════════
     CLEAR ALL
     ═══════════════════════════════════════════════════════════════ */

  dom.btnClearAll.addEventListener('click', () => {
    if (state.points.length === 0) return;
    if (!confirm('Usunąć wszystkie punkty? Tej operacji nie można cofnąć.')) return;
    state.points = [];
    state.activePointId = null;
    renderHotspots();
    renderPointsList();
    updateUI();
    showToast('Wszystkie punkty usunięte', 'info');
  });

  /* ═══════════════════════════════════════════════════════════════
     CODE GENERATION (Shoper-ready)
     ═══════════════════════════════════════════════════════════════ */

  dom.btnGenerateCode.addEventListener('click', generateCode);

  function generateCode() {
    if (state.points.length === 0) return;

    // ── HTML ──
    const hotspotsHTML = state.points.map((pt, idx) => {
      const tooltip = pt.label ? ` data-tooltip="${escapeAttr(pt.label)}"` : '';
      const desc = pt.description ? ` data-description="${escapeAttr(pt.description)}"` : '';
      const href = pt.url || '#';
      return `  <a href="${escapeAttr(href)}" class="map-hotspot" style="top: ${pt.yPct.toFixed(2)}%; left: ${pt.xPct.toFixed(2)}%;"${tooltip}${desc}>\n     <span class="hotspot-pulse"></span>\n  </a>`;
    }).join('\n\n');

    const htmlCode = `<div class="shoper-interactive-map">\n  <img src="/TUTAJ_LINK_DO_OBRAZKA" alt="Nawigacja po sklepie" class="map-base-img" />\n\n${hotspotsHTML}\n</div>`;

    // ── CSS ──
    const cssCode = `/* ═══ Interaktywna mapa — style ═══ */

.shoper-interactive-map {
  position: relative;
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  overflow: hidden;
}

.map-base-img {
  width: 100%;
  height: auto;
  display: block;
}

.map-hotspot {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  background-color: #ffffff;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  cursor: pointer;
  z-index: 5;
  text-decoration: none;
  box-shadow: 0 2px 8px rgba(0,0,0,0.3);
  transition: transform 0.2s ease-in-out;
}

.map-hotspot:hover {
  transform: translate(-50%, -50%) scale(1.2);
}

.hotspot-pulse {
  position: absolute;
  width: 100%;
  height: 100%;
  background-color: #ffffff;
  border-radius: 50%;
  z-index: -1;
  animation: hotspot-pulsate 1.5s ease-out infinite;
}

@keyframes hotspot-pulsate {
  0%   { transform: scale(1);   opacity: 1; }
  100% { transform: scale(2.5); opacity: 0; }
}

/* Tooltip */
.hotspot-tooltip {
  position: absolute;
  bottom: 120%;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(0, 0, 0, 0.85);
  color: #fff;
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 13px;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease-in-out;
  z-index: 200;
  box-shadow: 0 4px 12px rgba(0,0,0,0.3);
}`;

    // ── JS ──
    const jsCode = `document.addEventListener('DOMContentLoaded', () => {
  const hotspots = document.querySelectorAll('.map-hotspot');

  hotspots.forEach(hotspot => {
    const tooltipText = hotspot.getAttribute('data-tooltip');
    if (tooltipText) {
      const tooltip = document.createElement('div');
      tooltip.classList.add('hotspot-tooltip');
      tooltip.textContent = tooltipText;
      hotspot.appendChild(tooltip);

      // Desktop
      hotspot.addEventListener('mouseenter', () => tooltip.style.opacity = '1');
      hotspot.addEventListener('mouseleave', () => tooltip.style.opacity = '0');

      // Mobile: first tap shows tooltip, second navigates
      let tapped = false;
      hotspot.addEventListener('touchstart', (e) => {
        if (!tapped) {
          e.preventDefault();
          // Hide all other tooltips
          document.querySelectorAll('.hotspot-tooltip').forEach(t => t.style.opacity = '0');
          tooltip.style.opacity = '1';
          tapped = true;
          setTimeout(() => { tapped = false; }, 3000);
        }
      }, { passive: false });
    }

    // Google Analytics 4 tracking (optional)
    hotspot.addEventListener('click', () => {
      if (typeof dataLayer !== 'undefined') {
        dataLayer.push({
          event: 'hotspot_click',
          category: 'Interactive Map',
          action: 'Click',
          label: hotspot.getAttribute('data-tooltip') || 'Unknown'
        });
      }
    });
  });
});`;

    dom.codeAll.textContent = `<!-- HTML -->\n${htmlCode}\n\n/* CSS */\n${cssCode}\n\n// JavaScript\n${jsCode}`;
    dom.codeHTML.textContent = htmlCode;
    dom.codeCSS.textContent = cssCode;
    dom.codeJS.textContent = jsCode;

    // Reset tabs
    dom.codeModal.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    dom.codeModal.querySelectorAll('.code-block').forEach(b => b.classList.remove('active'));
    dom.codeModal.querySelector('.tab').classList.add('active');
    dom.codeModal.querySelector('.code-block').classList.add('active');

    dom.codeModal.classList.remove('hidden');
  }

  /* ── Modal tabs (Shoper) ────────────────────────────────────── */
  dom.codeModal.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      dom.codeModal.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      dom.codeModal.querySelectorAll('.code-block').forEach(b => b.classList.remove('active'));
      tab.classList.add('active');
      $(`#code-${tab.dataset.tab}`).classList.add('active');
    });
  });

  dom.btnCloseModal.addEventListener('click', () => dom.codeModal.classList.add('hidden'));
  dom.codeModal.addEventListener('click', (e) => {
    if (e.target === dom.codeModal) dom.codeModal.classList.add('hidden');
  });

  /* ── Copy active tab ───────────────────────────────────────── */
  dom.btnCopyCode.addEventListener('click', () => {
    const activeBlock = dom.codeModal.querySelector('.code-block.active code');
    if (activeBlock) {
      navigator.clipboard.writeText(activeBlock.textContent).then(() => {
        showToast('Skopiowano do schowka!', 'success');
      });
    }
  });

  /* ═══════════════════════════════════════════════════════════════
     EXPORT / IMPORT (JSON)
     ═══════════════════════════════════════════════════════════════ */

  dom.btnExportJSON.addEventListener('click', () => {
    const data = {
      version: 1,
      imageName: state.imageName,
      imageNaturalW: state.imageNaturalW,
      imageNaturalH: state.imageNaturalH,
      imageDataURL: state.imageDataURL,
      points: state.points,
      nextId: state.nextId,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `image-mapper-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Projekt wyeksportowany', 'success');
  });

  dom.btnImportJSON.addEventListener('click', () => dom.jsonImportInput.click());

  dom.jsonImportInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (!data.points || !Array.isArray(data.points)) throw new Error('Invalid format');

        state.imageName = data.imageName || '';
        state.imageNaturalW = data.imageNaturalW || 0;
        state.imageNaturalH = data.imageNaturalH || 0;
        state.imageDataURL = data.imageDataURL || null;
        state.points = data.points;
        state.nextId = data.nextId || (data.points.length + 1);
        state.activePointId = null;

        if (state.imageDataURL) {
          dom.baseImage.src = state.imageDataURL;
          showCanvas();
        }

        renderHotspots();
        renderPointsList();
        updateUI();
        showToast(`Projekt zaimportowany (${state.points.length} punktów)`, 'success');
      } catch (err) {
        showToast('Błąd importu: nieprawidłowy format pliku', 'error');
        console.error(err);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  /* ═══════════════════════════════════════════════════════════════
     TOAST NOTIFICATIONS
     ═══════════════════════════════════════════════════════════════ */

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.animation = 'toast-out 0.3s ease forwards';
      toast.addEventListener('animationend', () => toast.remove());
    }, 2800);
  }

  /* ═══════════════════════════════════════════════════════════════
     UTILS
     ═══════════════════════════════════════════════════════════════ */

  function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function escapeAttr(str) {
    return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* ═══════════════════════════════════════════════════════════════
     SVE CODE GENERATION (Shoper Visual Editor module)
     ═══════════════════════════════════════════════════════════════ */

  dom.btnGenerateSVE.addEventListener('click', generateSVECode);

  function generateSVECode() {
    if (state.points.length === 0) return;

    // ── schema.json ──
    const schema = [
      {
        label: "Image",
        state: "unfolded",
        elements: [
          {
            type: "imageUpload",
            name: "mapImage",
            label: "Map background image",
            isRequired: true,
            supportsTranslations: true,
            options: {
              requireImageSize: true,
              allowedExtensions: ["webp", "svg", "jpg", "png", "gif", "jpeg"]
            }
          },
          {
            type: "text",
            name: "mapAlt",
            label: "Image alt text",
            supportsTranslations: true,
            isRequired: false
          },
          {
            type: "text",
            name: "targetCategoryId",
            label: "Target Category ID"
          }
        ]
      },
      {
        label: "Hotspots",
        state: "unfolded",
        elements: [
          {
            name: "hotspots",
            type: "repeater",
            label: "Hotspot list",
            supportsTranslations: true,
            options: {
              defaultGroupLabel: "Hotspot",
              minActiveGroups: 1,
              maxActiveGroups: 30,
              elements: [
                {
                  name: "label",
                  type: "text",
                  label: "Tooltip label",
                  defaultValue: ""
                },
                {
                  name: "description",
                  type: "textarea",
                  label: "Description"
                },
                {
                  name: "link",
                  type: "text",
                  label: "Link URL"
                },
                {
                  name: "position",
                  type: "pointPicker",
                  label: "Hotspot position",
                  isRequired: true,
                  defaultValue: { x: 50, y: 50, unit: "%" }
                }
              ]
            }
          }
        ]
      },
      {
        label: "Styling",
        state: "folded",
        elements: [
          {
            type: "colorPicker",
            name: "hotspotColor",
            label: "Hotspot color",
            defaultValue: "#ffffff"
          },
          {
            type: "number",
            name: "hotspotSize",
            label: "Hotspot size (px)",
            defaultValue: 30,
            validators: [
              { type: "int" },
              { type: "greaterEqThan", options: { min: 2 } },
              { type: "lessEqThan", options: { max: 80 } }
            ],
          },
          {
            type: "checkbox",
            name: "enablePulse",
            label: "Enable pulse animation",
            defaultValue: 1
          }
        ]
      }
    ];

    // Schemat SVE jest czysty — bez defaultValue z mappera
    const schemaFinal = JSON.parse(JSON.stringify(schema));

    // ── Twig (pole "Twig" w Shoperze) ──
    // CSS jest osadzony w <style> bo Shoper nie ma osobnego pola na CSS
    const twigCode = `{# Interactive Map Module - Generated by Image Mapper #}
{% set currentCatId = (category_id ?: category.id ?: activeCategory.id) ~ '' %}
{% set targetCatId = moduleConfig.targetCategoryId ~ '' %}
{% if not moduleConfig.targetCategoryId or currentCatId == targetCatId or not (category_id ?: category.id ?: activeCategory.id) %}
{% if moduleConfig.mapImage %}
<style>
  .interactive-map {
    position: relative;
    width: 100%;
    max-width: 1200px;
    margin: 0 auto;
    overflow: hidden;
  }
  .interactive-map__image {
    width: 100%;
    height: auto;
    display: block;
  }
  .interactive-map__hotspot {
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    cursor: pointer;
    z-index: 5;
    text-decoration: none;
    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    transition: transform 0.2s ease-in-out;
  }
  .interactive-map__hotspot:hover {
    transform: translate(-50%, -50%) scale(1.2);
  }
  .interactive-map__pulse {
    position: absolute;
    width: 100%;
    height: 100%;
    border-radius: 50%;
    z-index: -1;
    animation: interactive-map-pulse 1.5s ease-out infinite;
  }
  @keyframes interactive-map-pulse {
    0%   { transform: scale(1);   opacity: 1; }
    100% { transform: scale(2.5); opacity: 0; }
  }
  .interactive-map__tooltip {
    position: absolute;
    bottom: calc(100% + 10px);
    left: 50%;
    transform: translateX(-50%);
    background: rgba(0, 0, 0, 0.85);
    color: #fff;
    padding: 6px 12px;
    border-radius: 6px;
    font-size: 13px;
    white-space: nowrap;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.2s ease-in-out;
    z-index: 200;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
  }
</style>

<div class="interactive-map">
  <img
    src="{{ moduleConfig.mapImage.paths.original }}"
    {% if moduleConfig.mapAlt %}alt="{{ moduleConfig.mapAlt }}"{% endif %}
    class="interactive-map__image"
    loading="lazy"
    decoding="async"
  />

  {% for hotspot in moduleConfig.hotspots %}
    {% if hotspot.active %}
      {% set pos = hotspot.values.position %}
      {% set hsLabel = hotspot.values.label %}
      {% set hsLink = hotspot.values.link %}
      {% set hsDesc = hotspot.values.description %}

      {% if hsLink %}
        <a
          href="{{ hsLink }}"
          class="interactive-map__hotspot"
          style="left: {{ pos.x }}{{ pos.unit }}; top: {{ pos.y }}{{ pos.unit }}; width: {{ moduleConfig.hotspotSize|default(30) }}px; height: {{ moduleConfig.hotspotSize|default(30) }}px; background-color: {{ moduleConfig.hotspotColor|default('#ffffff') }};"
          {% if hsLabel %}data-tooltip="{{ hsLabel }}"{% endif %}
          {% if hsDesc %}data-description="{{ hsDesc }}"{% endif %}
        >
          {% if moduleConfig.enablePulse %}
            <span class="interactive-map__pulse" style="background-color: {{ moduleConfig.hotspotColor|default('#ffffff') }};"></span>
          {% endif %}
        </a>
      {% else %}
        <div
          class="interactive-map__hotspot"
          style="left: {{ pos.x }}{{ pos.unit }}; top: {{ pos.y }}{{ pos.unit }}; width: {{ moduleConfig.hotspotSize|default(30) }}px; height: {{ moduleConfig.hotspotSize|default(30) }}px; background-color: {{ moduleConfig.hotspotColor|default('#ffffff') }};"
          {% if hsLabel %}data-tooltip="{{ hsLabel }}"{% endif %}
          {% if hsDesc %}data-description="{{ hsDesc }}"{% endif %}
        >
          {% if moduleConfig.enablePulse %}
            <span class="interactive-map__pulse" style="background-color: {{ moduleConfig.hotspotColor|default('#ffffff') }};"></span>
          {% endif %}
        </div>
      {% endif %}
    {% endif %}
  {% endfor %}
</div>
{% endif %}
{% endif %}`;

    // ── JS (pole "JS" w Shoperze) ──
    // Osobny kod JS — wklejasz do pola JS w formularzu modułu
    const jsCode = `// Interactive Map — tooltips & mobile support
document.querySelectorAll('.interactive-map__hotspot[data-tooltip]').forEach(function(el) {
  var tip = document.createElement('div');
  tip.className = 'interactive-map__tooltip';
  tip.textContent = el.getAttribute('data-tooltip');
  el.appendChild(tip);

  // Desktop: hover
  el.addEventListener('mouseenter', function() { tip.style.opacity = '1'; });
  el.addEventListener('mouseleave', function() { tip.style.opacity = '0'; });

  // Mobile: first tap = show tooltip, second tap = navigate
  var tapped = false;
  el.addEventListener('touchstart', function(e) {
    if (!tapped) {
      e.preventDefault();
      document.querySelectorAll('.interactive-map__tooltip').forEach(function(t) { t.style.opacity = '0'; });
      tip.style.opacity = '1';
      tapped = true;
      setTimeout(function() { tapped = false; }, 3000);
    }
  }, { passive: false });
});`;

    // ── Tłumaczenia JSON (pole "Tłumaczenia JSON" w Shoperze) ──
    // Format: module = nazwy modułu, schema = tylko label/defaultGroupLabel
    const translations = {
      module: {
        pl_PL: {
          "Interactive Map": "Interaktywna mapa"
        },
        en_US: {
          "Interactive Map": "Interactive Map"
        }
      },
      schema: {
        pl_PL: {
          "Image": "Obraz",
          "Map background image": "Obraz tla mapy",
          "Image alt text": "Tekst alternatywny obrazu",
          "Hotspots": "Punkty interaktywne",
          "Hotspot list": "Lista punktow",
          "Hotspot": "Punkt",
          "Tooltip label": "Etykieta tooltipa",
          "Description": "Opis",
          "Link URL": "Adres URL",
          "Hotspot position": "Pozycja punktu",
          "Styling": "Stylowanie",
          "Hotspot color": "Kolor punktu",
          "Hotspot size (px)": "Rozmiar punktu (px)",
          "Enable pulse animation": "Wlacz animacje pulsowania",
          "Target Category ID": "Pokaz tylko dla kategorii (ID)"
        },
        en_US: {
          "Image": "Image",
          "Map background image": "Map background image",
          "Image alt text": "Image alt text",
          "Hotspots": "Hotspots",
          "Hotspot list": "Hotspot list",
          "Hotspot": "Hotspot",
          "Tooltip label": "Tooltip label",
          "Description": "Description",
          "Link URL": "Link URL",
          "Hotspot position": "Hotspot position",
          "Styling": "Styling",
          "Hotspot color": "Hotspot color",
          "Hotspot size (px)": "Hotspot size (px)",
          "Enable pulse animation": "Enable pulse animation",
          "Target Category ID": "Show only for category (ID)"
        }
      }
    };

    // ── Set code in modal ──
    dom.sveTwig.textContent = twigCode;
    dom.sveJs.textContent = jsCode;
    dom.sveSchema.textContent = JSON.stringify(schemaFinal, null, 2);
    dom.sveTranslations.textContent = JSON.stringify(translations, null, 2);

    // ── Punkty (zakładka pomocnicza do kopiowania) ──
    const pointsText = state.points.map((pt, i) => {
      const lines = [`═══ Punkt ${i + 1} ═══`];
      lines.push(`Pozycja:  x = ${pt.xPct.toFixed(1)}%  |  y = ${pt.yPct.toFixed(1)}%`);
      if (pt.label)       lines.push(`Etykieta: ${pt.label}`);
      if (pt.description) lines.push(`Opis:     ${pt.description}`);
      if (pt.url)         lines.push(`URL:      ${pt.url}`);
      return lines.join('\n');
    }).join('\n\n');

    dom.svePoints.textContent = pointsText || '(brak punktów)';

    // Reset tabs
    dom.sveModal.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    dom.sveModal.querySelectorAll('.code-block').forEach(b => b.classList.remove('active'));
    dom.sveModal.querySelector('.tab').classList.add('active');
    dom.sveModal.querySelector('.code-block').classList.add('active');

    dom.sveModal.classList.remove('hidden');
    showToast('Kod SVE wygenerowany — 4 zakładki do wklejenia!', 'success');
  }

  /* ── SVE Modal tabs ────────────────────────────────────────── */
  dom.sveModal.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      dom.sveModal.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      dom.sveModal.querySelectorAll('.code-block').forEach(b => b.classList.remove('active'));
      tab.classList.add('active');
      $(`#sve-${tab.dataset.sveTab}`).classList.add('active');
    });
  });

  dom.btnCloseSveModal.addEventListener('click', () => dom.sveModal.classList.add('hidden'));
  dom.sveModal.addEventListener('click', (e) => {
    if (e.target === dom.sveModal) dom.sveModal.classList.add('hidden');
  });

  dom.btnCopySve.addEventListener('click', () => {
    const activeBlock = dom.sveModal.querySelector('.code-block.active code');
    if (activeBlock) {
      navigator.clipboard.writeText(activeBlock.textContent).then(() => {
        showToast('Skopiowano do schowka!', 'success');
      });
    }
  });

  dom.btnDownloadSve.addEventListener('click', () => {
    const files = [
      { name: 'twig-template.twig', content: dom.sveTwig.textContent },
      { name: 'js-code.js', content: dom.sveJs.textContent },
      { name: 'konfiguracja.json', content: dom.sveSchema.textContent },
      { name: 'tlumaczenia.json', content: dom.sveTranslations.textContent },
      { name: 'punkty.txt', content: dom.svePoints.textContent },
    ];
    files.forEach(f => {
      const blob = new Blob([f.content], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = f.name;
      a.click();
      URL.revokeObjectURL(url);
    });
    showToast('Pobrano 5 plików modułu SVE', 'success');
  });

  /* ── Keyboard shortcuts ────────────────────────────────────── */
  document.addEventListener('keydown', (e) => {
    // Escape to close modals
    if (e.key === 'Escape') {
      if (!dom.codeModal.classList.contains('hidden')) dom.codeModal.classList.add('hidden');
      if (!dom.sveModal.classList.contains('hidden')) dom.sveModal.classList.add('hidden');
    }
    // Delete active point with Delete key (only when not in an input)
    if (e.key === 'Delete' && state.activePointId && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      state.points = state.points.filter(p => p.id !== state.activePointId);
      state.activePointId = null;
      renderHotspots();
      renderPointsList();
      updateUI();
      showToast('Punkt usunięty', 'info');
    }
  });

})();
