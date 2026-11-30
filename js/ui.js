/**
 * LPU Map - Main UI Controller
 * Manages panels, sidebar navigation, theme switcher, satellite layer toggle, search auto-suggest, and category filtering.
 */

class UIController {
  constructor() {
    this.currentActivePanel = null;
    this.currentTheme = localStorage.getItem("lpu_theme") || "light";
    this.currentLayerMode = "satellite";
    this.isHandlingPopState = false;
  }

  init() {
    this.applyTheme(this.currentTheme);
    this.bindSidebarEvents();
    this.bindMobileNavEvents();
    this.bindSearchAndFilters();
    this.bindFloatingMapControls();

    // Ensure base root history state is set so back button never exits to browser home page
    if (!history.state || history.state.type !== "map") {
      try {
        history.replaceState({ type: "map", depth: 0 }, "");
      } catch (err) {}
    }

    // Centralized Hierarchical Browser / Phone Back Button Handler across ALL slides
    window.addEventListener("popstate", (e) => {
      this.isHandlingPopState = true;
      const state = e.state || { type: "map", depth: 0 };

      // 1. Hide route preview and reset stops if moving away from route/directions
      if (state.type !== "route" && state.type !== "directions") {
        if (window.Directions) {
          if (typeof window.Directions.resetStops === "function") {
            window.Directions.resetStops();
          }
          window.Directions.hideRoutePreview();
          if (window.CampusMap) window.CampusMap.clearRoute();
        }
      } else if (state.type !== "route") {
        if (window.Directions) {
          window.Directions.hideRoutePreview();
          if (window.CampusMap) window.CampusMap.clearRoute();
        }
      }

      // 2. Close search suggestions if open
      const suggestionsPanel = document.getElementById("search-suggestions");
      if (suggestionsPanel) suggestionsPanel.classList.remove("active");

      // 3. Dispatch to target state cleanly
      switch (state.type) {
        case "details":
          if (state.loc || state.locId) {
            const allLocs = typeof getAllCampusLocations === "function" ? getAllCampusLocations() : (window.CAMPUS_LOCATIONS || []);
            const loc = state.loc || allLocs.find(l => l.id === state.locId);
            if (loc) this.showLocationDetails(loc, true);
          } else if (state.group || state.groupId) {
            const allGroups = (typeof CAMPUS_GROUPS !== "undefined" && Array.isArray(CAMPUS_GROUPS)) ? CAMPUS_GROUPS : [];
            const group = state.group || allGroups.find(g => g.id === state.groupId);
            if (group) this.showGroupDetails(group, true);
          }
          break;

        case "directions":
          this.openLeftPanel("directions-panel", null, true);
          document.querySelectorAll(".mobile-nav-item").forEach(btn => {
            btn.classList.toggle("active", btn.dataset.view === "directions");
          });
          document.querySelectorAll(".nav-item-btn").forEach(btn => {
            btn.classList.toggle("active", btn.dataset.view === "directions");
          });
          break;

        case "route":
          if (window.Directions && state.dest) {
            window.Directions.showDirections(state.origin || "Your location", state.dest, true);
          }
          break;

        case "karts":
          this.openLeftPanel("karts-panel", null, true);
          document.querySelectorAll(".mobile-nav-item").forEach(btn => {
            btn.classList.toggle("active", btn.dataset.view === "karts");
          });
          document.querySelectorAll(".nav-item-btn").forEach(btn => {
            btn.classList.toggle("active", btn.dataset.view === "karts");
          });
          if (window.KartTracker) {
            window.KartTracker.renderKartsOnMap();
          }
          break;

        case "alerts":
          this.openLeftPanel("alerts-panel", null, true);
          if (window.AdminBlocks) window.AdminBlocks.renderAlertsPanelContent();
          document.querySelectorAll(".nav-item-btn").forEach(btn => {
            btn.classList.toggle("active", btn.dataset.view === "alerts");
          });
          break;

        case "settings":
          this.openLeftPanel("settings-panel", null, true);
          document.querySelectorAll(".nav-item-btn").forEach(btn => {
            btn.classList.toggle("active", btn.dataset.view === "settings");
          });
          break;

        case "filters":
          this.openLeftPanel("search-filter-panel", null, true);
          break;

        case "map":
        default:
          this.closeLeftPanels();
          document.querySelectorAll(".mobile-nav-item").forEach(btn => {
            btn.classList.toggle("active", btn.dataset.view === "map");
          });
          document.querySelectorAll(".nav-item-btn").forEach(btn => {
            btn.classList.toggle("active", btn.dataset.view === "map" || btn.dataset.view === "home");
          });
          break;
      }

      this.isHandlingPopState = false;
    });

    const layerBtn = document.getElementById("ctrl-layer-toggle");
    if (layerBtn) layerBtn.classList.add("active");
  }

  setNavState(type, data = {}, forceReplace = false) {
    const isRoot = type === "map";
    // Depth: root=0. Route from details or directions=2. Top-level panel=1.
    let depth = 1;
    if (isRoot) {
      depth = 0;
    } else if (type === "route") {
      const prevType = history.state?.type;
      depth = (prevType === "details" || prevType === "directions") ? 2 : 1;
    }

    const newState = { type, depth, ...data };

    try {
      // Sibling replacement rule:
      // If currently at depth 1 and opening another depth 1 item (e.g. from Location A directly to Location B, or Karts to Settings),
      // we replaceState so pressing Back immediately redirects to Map / Home without looping!
      const isSibling = history.state && history.state.depth === depth && depth > 0;
      if (forceReplace || isSibling) {
        history.replaceState(newState, "");
      } else {
        history.pushState(newState, "");
      }
    } catch (err) {
      console.warn("[LPUNavix] History navigation state error:", err);
    }
  }

  closePanelWithHistory() {
    if (this.currentActivePanel === "directions-panel" || (window.Directions && window.Directions.currentStops && window.Directions.currentStops.length > 0)) {
      if (window.Directions && typeof window.Directions.resetStops === "function") {
        window.Directions.resetStops();
      }
    }
    if (history.state && history.state.depth > 0) {
      try {
        history.back();
        return;
      } catch (err) {}
    }
    this.closeLeftPanels();
    if (window.Directions) {
      if (typeof window.Directions.resetStops === "function") {
        window.Directions.resetStops();
      }
      window.Directions.hideRoutePreview();
      if (window.CampusMap) window.CampusMap.clearRoute();
    }
  }

  /* ==========================================================================
     Sidebar & Mobile Navigation
     ========================================================================== */
  bindSidebarEvents() {
    const navButtons = document.querySelectorAll(".nav-item-btn");
    navButtons.forEach(btn => {
      btn.addEventListener("click", () => {
        const view = btn.dataset.view;
        if (view === "home" || view === "map") {
          if (window.CampusMap && typeof window.CampusMap.resetToInitialView === "function") {
            window.CampusMap.resetToInitialView();
          }
        }
        this.switchView(view);
      });
    });

    // Sidebar logo / brand area
    const sidebarBrand = document.querySelector(".sidebar-brand");
    if (sidebarBrand) {
      sidebarBrand.addEventListener("click", (e) => {
        e.preventDefault();
        this.handleLogoClick();
      });
    }

    // Theme toggle button in sidebar
    const themeBtn = document.getElementById("theme-toggle-btn");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        this.toggleTheme();
      });
    }

    // Panel close buttons (Universal close with history synchronization)
    const panelCloseBtns = document.querySelectorAll(".side-panel-drawer .panel-close-btn");
    panelCloseBtns.forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.closePanelWithHistory();
      });
    });
  }

  bindMobileNavEvents() {
    const mobileNavItems = document.querySelectorAll(".mobile-nav-item");
    mobileNavItems.forEach(btn => {
      btn.addEventListener("click", () => {
        const view = btn.dataset.view;
        if (view === "map") {
          if (window.CampusMap && typeof window.CampusMap.resetToInitialView === "function") {
            window.CampusMap.resetToInitialView();
          }
        }
        this.switchView(view);
      });
    });

    // Mobile top header logo / branding area
    const mobileBrand = document.querySelector(".mobile-brand-pill");
    if (mobileBrand) {
      mobileBrand.addEventListener("click", (e) => {
        e.preventDefault();
        this.handleLogoClick();
      });
    }
  }

  handleLogoClick() {
    const now = Date.now();
    if (this._lastLogoClick && now - this._lastLogoClick < 300) return;
    this._lastLogoClick = now;

    if (window.CampusMap && typeof window.CampusMap.resetToInitialView === "function") {
      window.CampusMap.resetToInitialView();
    }
    this.switchView("map");
  }

  toggleTheme() {
    const newTheme = this.currentTheme === "light" ? "dark" : "light";
    this.applyTheme(newTheme);
  }

  toggleMobileMenu() {
    // Open settings / overview drawer on mobile
    this.switchView("settings");
  }

  toggleLayersCard(forceState = null) {
    const card = document.getElementById("map-layer-toggle-card");
    if (!card) return;
    if (forceState !== null) {
      card.classList.toggle("collapsed", !forceState);
    } else {
      card.classList.toggle("collapsed");
    }
  }

  /* ==========================================================================
     Path Visibility Filters (Roads & Footpaths)
     ========================================================================== */
  onPathToggle(type, checked) {
    if (window.CampusMap) {
      window.CampusMap.setLayerVisibility(type, checked);
    }
    this.updatePresetButtonsState();
  }

  setPathPreset(mode) {
    const roadsChk = document.getElementById("toggle-roads-chk");
    const footpathsChk = document.getElementById("toggle-footpaths-chk");
    const boundaryChk = document.getElementById("toggle-boundary-chk");
    const isAll = mode === "all";

    if (roadsChk) roadsChk.checked = isAll;
    if (footpathsChk) footpathsChk.checked = isAll;
    if (boundaryChk) boundaryChk.checked = isAll;

    if (window.CampusMap) {
      window.CampusMap.setAllLayersVisibility(isAll);
    }

    this.updatePresetButtonsState();
  }

  updatePresetButtonsState() {
    const roadsChk = document.getElementById("toggle-roads-chk");
    const footpathsChk = document.getElementById("toggle-footpaths-chk");
    const boundaryChk = document.getElementById("toggle-boundary-chk");
    const presetAll = document.getElementById("preset-all");
    const presetNone = document.getElementById("preset-none");

    const r = roadsChk ? roadsChk.checked : true;
    const f = footpathsChk ? footpathsChk.checked : true;
    const b = boundaryChk ? boundaryChk.checked : true;

    if (presetAll) presetAll.classList.toggle("active", r && f && b);
    if (presetNone) presetNone.classList.toggle("active", !r && !f && !b);
  }

  /* ==========================================================================
     Navigation & Panel Switching
     ========================================================================== */
  switchView(viewName, customOrigin = null, customDest = null) {
    // Update sidebar buttons active state
    document.querySelectorAll(".nav-item-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });

    // Update mobile bottom nav buttons active state
    document.querySelectorAll(".mobile-nav-item").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });

    if (viewName === "assistant") {
      this.toggleAssistant(true);
      return;
    }

    if (viewName === "home" || viewName === "map") {
      if (history.state && history.state.depth > 0) {
        try {
          history.go(-history.state.depth);
          return;
        } catch (err) {}
      }
      this.closeLeftPanels();
      if (window.Directions) {
        if (typeof window.Directions.resetStops === "function") {
          window.Directions.resetStops();
        }
        window.Directions.hideRoutePreview();
        if (window.CampusMap) window.CampusMap.clearRoute();
      }
      if (window.CampusMap) {
        window.CampusMap.renderLocationMarkers("all");
      }
      return;
    }

    if (viewName !== "directions") {
      if (window.Directions) {
        if (typeof window.Directions.resetStops === "function") {
          window.Directions.resetStops();
        }
        window.Directions.hideRoutePreview();
        if (window.CampusMap) window.CampusMap.clearRoute();
      }
    }

    if (viewName === "directions") {
      const originInput = document.getElementById("direction-origin-input");
      const destInput = document.getElementById("direction-dest-input");
      const o = customOrigin || (originInput && originInput.value ? originInput.value : "Your location");

      if (customDest && customDest.trim() !== "") {
        if (originInput) originInput.value = o;
        if (destInput) destInput.value = customDest;
        this.closeLeftPanels(true);
        if (window.Directions) {
          if (typeof window.Directions.resetStops === "function") {
            window.Directions.resetStops();
          }
          window.Directions.showDirections(o, customDest);
        }
      } else {
        if (originInput) originInput.value = o;
        const currentDest = (customDest !== undefined) ? customDest : (destInput ? destInput.value : "");
        this.openLeftPanel("directions-panel");
        if (window.CampusMap && (!currentDest || currentDest.trim() === "")) {
          window.CampusMap.clearRoute();
        }
        if (window.Directions) {
          window.Directions.hideRoutePreview();
          window.Directions.updateDestinationState(currentDest);
        }
      }
    } else if (viewName === "karts") {
      this.openLeftPanel("karts-panel");
      if (window.KartTracker) {
        window.KartTracker.renderKartsOnMap();
      }
    } else if (viewName === "alerts") {
      this.openLeftPanel("alerts-panel");
      if (window.Directions) {
        window.Directions.showDetourRerouting();
      }
    } else if (viewName === "settings") {
      this.openLeftPanel("settings-panel");
    }
  }

  openLeftPanel(panelId, data = null, skipHistory = false) {
    this.closeLeftPanels(true);
    const panel = document.getElementById(panelId);
    if (panel) {
      panel.classList.add("active");
      this.currentActivePanel = panelId;

      if (!skipHistory) {
        let type = "map";
        if (panelId === "directions-panel") type = "directions";
        else if (panelId === "karts-panel") type = "karts";
        else if (panelId === "alerts-panel") type = "alerts";
        else if (panelId === "settings-panel") type = "settings";
        else if (panelId === "search-filter-panel") type = "filters";
        else if (panelId === "details-panel") type = "details";

        this.setNavState(type, data || {});
      }
    }
  }

  closeLeftPanels(isOpeningAnother = false) {
    document.querySelectorAll(".side-panel-drawer").forEach(p => p.classList.remove("active"));
    this.currentActivePanel = null;
    if (window.CampusMap) {
      window.CampusMap.clearRevealedLocations();
    }
  }

  closeAllPanels() {
    this.closeLeftPanels();
  }

  /* ==========================================================================
     Active Navigation ETA Floating Bar
     ========================================================================== */
  startActiveNavigation(destinationName = "Block 25 (CSE)", duration = "5 min", distance = "350 m", mode = "walking", routePath = null, routeData = null) {
    // 1. Hide Google Maps route preview sheet & topbar so active navigation is fully visible
    if (window.Directions && typeof window.Directions.hideRoutePreview === "function") {
      window.Directions.hideRoutePreview();
    }
    document.body.classList.remove("gmaps-route-active");
    document.body.classList.add("navigation-active");

    const etaBar = document.getElementById("mobile-nav-eta-bar");
    if (etaBar) {
      const durationVal = document.getElementById("eta-duration-val");
      const distanceVal = document.getElementById("eta-distance-val");
      const targetVal = document.getElementById("eta-target-time");

      const modeIcon = (mode === "kart" || mode === "drive") ? "🛺" : "🚶";
      if (durationVal) durationVal.textContent = `${modeIcon} ${duration}`;
      if (distanceVal) distanceVal.textContent = `${distance} remaining`;
      if (targetVal) targetVal.textContent = `Navigating to ${destinationName}`;

      etaBar.classList.add("active");
    }

    // Close drawers so the map is fully visible
    document.querySelectorAll(".side-panel-drawer").forEach(p => p.classList.remove("active"));
    this.currentActivePanel = null;

    // Draw dark highlighted route on map like normal Google Maps
    if (window.CampusMap) {
      const activePath = routePath || (routeData && routeData.activeRoute ? routeData.activeRoute.path : null);
      if (activePath && activePath.length >= 2) {
        window.CampusMap.drawRoute(activePath, false, null, {
          mode: mode || "walking",
          originName: "Your Current Location",
          destName: destinationName,
          duration: duration,
          distance: distance,
          isNavigating: true, // Highlights in dark like in normal Google Maps
          roadPath: (routeData && routeData.activeRoute && routeData.activeRoute.roadPath) ? routeData.activeRoute.roadPath : activePath,
          connectors: (routeData && routeData.activeRoute) ? routeData.activeRoute.connectors : null,
          junctions: (routeData && routeData.activeRoute) ? routeData.activeRoute.junctions : null,
          waypoints: (routeData && routeData.activeRoute) ? routeData.activeRoute.waypoints : null
        });
        const startPt = activePath[0];
        window.CampusMap.flyToLocation(startPt[0], startPt[1], 18);
      } else if (window.Directions) {
        window.Directions.showDirections("Your Current Location", destinationName);
      }
    }
  }

  endActiveNavigation() {
    document.body.classList.remove("navigation-active");
    const etaBar = document.getElementById("mobile-nav-eta-bar");
    if (etaBar) etaBar.classList.remove("active");
    if (window.CampusMap) {
      window.CampusMap.clearRoutes();
    }
    if (window.Directions && window.Directions.currentDestination) {
      window.Directions.showDirections(window.Directions.currentOrigin || "Your location", window.Directions.currentDestination);
    }
  }

  /* ==========================================================================
     Theme Switcher (Light / Dark)
     ========================================================================== */
  applyTheme(theme) {
    this.currentTheme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("lpu_theme", theme);

    if (window.CampusMap) {
      if (this.currentLayerMode !== "satellite") {
        window.CampusMap.setBaseLayer("street");
      }
    }
  }

  /* ==========================================================================
     Search & Category Filter Chips
     ========================================================================== */
  bindSearchAndFilters() {
    const searchInput = document.getElementById("global-search-input");
    const suggestionsPanel = document.getElementById("search-suggestions");
    const clearBtn = document.getElementById("search-clear-btn");

    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        const val = e.target.value.trim().toLowerCase();
        if (clearBtn) clearBtn.classList.toggle("visible", val.length > 0);

        if (val.length > 0) {
          this.renderSearchSuggestions(val);
        } else {
          if (suggestionsPanel) suggestionsPanel.classList.remove("active");
        }
      });

      if (clearBtn) {
        clearBtn.addEventListener("click", () => {
          searchInput.value = "";
          clearBtn.classList.remove("visible");
          if (suggestionsPanel) suggestionsPanel.classList.remove("active");
        });
      }
    }

    // Category filter chips
    const filterChips = document.querySelectorAll(".chip-btn");
    filterChips.forEach(chip => {
      chip.addEventListener("click", (e) => {
        filterChips.forEach(c => c.classList.remove("active"));
        const btn = e.currentTarget;
        btn.classList.add("active");
        const category = btn.dataset.category || "all";

        if (window.CampusMap) {
          window.CampusMap.renderLocationMarkers(category);
        }
      });
    });
  }

  renderSearchSuggestions(query) {
    const panel = document.getElementById("search-suggestions");
    if (!panel) return;

    const q = query.toLowerCase();

    // 1. Search in CAMPUS_GROUPS (Departments, Food Courts, Complexes)
    const matchingGroups = Array.isArray(CAMPUS_GROUPS) ? CAMPUS_GROUPS.filter(g =>
      g.name.toLowerCase().includes(q) ||
      (Array.isArray(g.tags) && g.tags.some(t => t.toLowerCase().includes(q))) ||
      (g.desc && g.desc.toLowerCase().includes(q))
    ) : [];

    // 2. Search in individual CAMPUS_LOCATIONS (Blocks, Labs, Shops, Personnel)
    const allLocations = getAllCampusLocations();
    const matchingLocations = allLocations.filter(loc =>
      loc.name.toLowerCase().includes(q) ||
      (loc.uid && String(loc.uid).toLowerCase().includes(q)) ||
      (loc.responsibility && loc.responsibility.toLowerCase().includes(q)) ||
      (loc.role && loc.role.toLowerCase().includes(q)) ||
      (loc.designation && loc.designation.toLowerCase().includes(q)) ||
      (loc.department_or_subject && loc.department_or_subject.toLowerCase().includes(q)) ||
      (loc.location_notation && loc.location_notation.toLowerCase().includes(q)) ||
      (loc.room && loc.room.toLowerCase() === q) ||
      (loc.block && (q === `block ${loc.block}` || q === `b${loc.block}`)) ||
      (loc.groupName && loc.groupName.toLowerCase().includes(q)) ||
      (Array.isArray(loc.facilities) && loc.facilities.some(f => f.toLowerCase().includes(q))) ||
      (Array.isArray(loc.tags) && loc.tags.some(t => t.toLowerCase().includes(q))) ||
      (loc.desc && loc.desc.toLowerCase().includes(q))
    );

    if (matchingGroups.length === 0 && matchingLocations.length === 0) {
      panel.innerHTML = `<div style="padding:14px;text-align:center;color:var(--text-muted);font-size:13px;">No campus location or department found for "<strong>${query}</strong>"</div>`;
      panel.classList.add("active");
      return;
    }

    let html = "";

    // Render Department / Food Court Groups first
    if (matchingGroups.length > 0) {
      html += `<div style="padding:6px 14px 2px;font-size:10px;font-weight:800;letter-spacing:0.05em;color:var(--text-muted);text-transform:uppercase;">Departments & Zones</div>`;
      matchingGroups.forEach(g => {
        const memberCount = (g.blocks && g.blocks.length) || (g.shops && g.shops.length) || 0;
        const subLabel = g.blocks ? `Includes ${g.blocks.length} Blocks (${g.blocks.join(', ').replace(/block-/g, 'B')})` : (g.shops ? `Includes ${g.shops.length} Outlets` : "Campus Zone");

        html += `
          <div class="suggestion-item" onclick="window.UIController.selectGroupSearchResult('${g.id}')">
            <div class="suggestion-icon" style="background:#eff6ff;color:#2563eb;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
            </div>
            <div class="suggestion-info">
              <span class="suggestion-title">${g.name}</span>
              <span class="suggestion-sub" style="color:var(--color-primary);font-weight:600;">${subLabel}</span>
            </div>
            <span class="suggestion-type" style="background:#dbeafe;color:#1e40af;">Zone</span>
          </div>
        `;
      });
    }

    // Render Individual Locations (Blocks, Shops, Labs, Personnel)
    if (matchingLocations.length > 0) {
      if (matchingGroups.length > 0) {
        html += `<div style="padding:10px 14px 2px;font-size:10px;font-weight:800;letter-spacing:0.05em;color:var(--text-muted);text-transform:uppercase;border-top:1px solid var(--border-subtle);">Locations & Personnel</div>`;
      }
      matchingLocations.forEach(loc => {
        const isPerson = Boolean(loc.uid);
        const subText = isPerson
          ? `${loc.designation || loc.role || "Faculty"} • ${loc.floor || ""}`
          : (loc.groupName ? `${loc.floor || ""} • ${loc.groupName}` : (loc.floor || ""));

        const typeBadge = isPerson
          ? (loc.role || loc.responsibility || "Faculty")
          : (loc.type || "Location");

        const iconHtml = isPerson
          ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>`
          : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`;

        html += `
          <div class="suggestion-item" onclick="window.UIController.selectSearchResult('${loc.id}')">
            <div class="suggestion-icon" ${isPerson ? 'style="background:#fef3c7;color:#d97706;"' : ''}>
              ${iconHtml}
            </div>
            <div class="suggestion-info">
              <span class="suggestion-title">${loc.name}</span>
              <span class="suggestion-sub">${subText}</span>
            </div>
            <span class="suggestion-type" ${isPerson ? 'style="background:#fef3c7;color:#92400e;"' : ''}>${typeBadge}</span>
          </div>
        `;
      });
    }

    panel.innerHTML = html;
    panel.classList.add("active");
  }

  selectSearchResult(locationId) {
    const loc = getAllCampusLocations().find(l => l.id === locationId);
    if (!loc) return;

    const panel = document.getElementById("search-suggestions");
    if (panel) panel.classList.remove("active");

    const searchInput = document.getElementById("global-search-input");
    if (searchInput) searchInput.value = loc.name;

    this.showLocationDetails(loc);
    if (window.CampusMap) {
      window.CampusMap.revealLocation(locationId);
    }
  }

  selectGroupSearchResult(groupId) {
    const group = CAMPUS_GROUPS.find(g => g.id === groupId);
    if (!group) return;

    const panel = document.getElementById("search-suggestions");
    if (panel) panel.classList.remove("active");

    const searchInput = document.getElementById("global-search-input");
    if (searchInput) searchInput.value = group.name;

    this.showGroupDetails(group);
  }

  getGroupMembers(group) {
    if (!group) return [];
    const allLocations = (typeof getAllCampusLocations === "function") ? getAllCampusLocations() : (window.CAMPUS_LOCATIONS || []);
    const memberIds = [
      ...(Array.isArray(group.blocks) ? group.blocks : []),
      ...(Array.isArray(group.shops) ? group.shops : []),
      ...(Array.isArray(group.locations) ? group.locations : []),
      ...(Array.isArray(group.members) ? group.members : [])
    ];

    const resolved = [];
    const seenIds = new Set();

    for (const mid of memberIds) {
      if (!mid) continue;
      // 1. Exact ID
      let loc = allLocations.find(l => l.id === mid);
      // 2. Prefix / normalized ID (e.g., 'block-1-fashion-design' -> 'block-1')
      if (!loc) {
        loc = allLocations.find(l => l.groupId === group.id && (mid.startsWith(l.id) || l.id.startsWith(mid)));
      }
      if (!loc) {
        const simplified = String(mid).replace(/-[a-z0-9]+$/i, '');
        loc = allLocations.find(l => l.id === simplified);
      }
      if (loc && !seenIds.has(loc.id)) {
        seenIds.add(loc.id);
        resolved.push(loc);
      }
    }

    // If no member arrays were defined or matched, check for locations with matching groupId (excluding individual staff)
    if (memberIds.length === 0) {
      allLocations.filter(l => l.groupId === group.id && !l.uid).forEach(loc => {
        if (!seenIds.has(loc.id)) {
          seenIds.add(loc.id);
          resolved.push(loc);
        }
      });
    }

    return resolved;
  }

  /* ==========================================================================
     Group / Department Details Modal (Panel 5)
     ========================================================================== */
  showGroupDetails(group, skipHistory = false) {
    const detailsPanel = document.getElementById("details-panel");
    if (!detailsPanel || !group) return;

    // Clear individual location state
    this.currentLocationData = null;
    this.currentGroupData = group;

    // Clear any previous individual location marker selection and revealed markers from map
    if (window.CampusMap && typeof window.CampusMap.clearRevealedLocations === "function") {
      window.CampusMap.clearRevealedLocations();
    }

    // Derive count and list from group's actual member data in campus dataset
    const childLocations = this.getGroupMembers(group);
    const memberCount = childLocations.length;
    const memberLabel = memberCount === 1 ? "Location" : "Locations";

    // --- 1. Minimized Card Population ---
    const minTitle = document.getElementById("loc-min-title");
    if (minTitle) minTitle.textContent = group.name;

    const minSub = document.getElementById("loc-min-subtitle");
    if (minSub) minSub.textContent = `${group.type || "Campus Group"} • ${memberCount} ${memberLabel}`;

    const minFacilities = document.getElementById("loc-min-facilities-summary");
    if (minFacilities) {
      if (memberCount > 0) {
        minFacilities.textContent = `Includes ${childLocations.slice(0, 3).map(l => l.name).join(", ")}${memberCount > 3 ? `, +${memberCount - 3} more` : ""}`;
      } else {
        minFacilities.textContent = group.desc || "No member locations found";
      }
    }

    // --- 2. Expanded Card Population ---
    const expSubtitle = detailsPanel.querySelector(".loc-exp-subtitle");
    if (expSubtitle) expSubtitle.textContent = `${group.type || "Campus Group"} • Campus Information`;

    const heroImg = document.getElementById("detail-hero-img");
    if (heroImg) heroImg.src = group.image || "https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=600";

    const titleEl = document.getElementById("detail-title");
    if (titleEl) titleEl.textContent = group.name;

    const floorEl = document.getElementById("detail-floor");
    if (floorEl) floorEl.textContent = `${group.type || "Campus Zone"} • ${memberCount} ${memberLabel}`;

    // Hide facilities chips section and clear stale chips from previous location
    const facSection = document.getElementById("loc-facilities-section");
    if (facSection) facSection.style.display = "none";
    const chipsContainer = document.getElementById("detail-facilities-chips");
    if (chipsContainer) chipsContainer.innerHTML = "";

    // Clear stale personnel block
    const personnelBlock = document.getElementById("detail-personnel-block");
    if (personnelBlock) {
      personnelBlock.innerHTML = "";
      personnelBlock.style.display = "none";
    }

    // Meta rows
    const hoursEl = document.getElementById("detail-hours");
    if (hoursEl) hoursEl.textContent = "Open on Campus Schedule";

    const phoneEl = document.getElementById("detail-phone");
    if (phoneEl) phoneEl.textContent = "University Helpdesk";

    // Description
    const descEl = document.getElementById("detail-desc");
    if (descEl) {
      if (group.desc) {
        descEl.textContent = group.desc;
        descEl.style.display = "block";
      } else {
        descEl.style.display = "none";
        descEl.textContent = "";
      }
    }

    // Group members list / empty state
    const membersEl = document.getElementById("detail-group-members");
    if (membersEl) {
      membersEl.style.display = "block";
      if (memberCount > 0) {
        membersEl.innerHTML = `
          <div class="loc-group-members-header">Locations in this Zone (${memberCount}):</div>
          <div class="loc-group-members-list">
            ${childLocations.map(loc => `
              <div class="loc-group-member-item" onclick="window.UIController.selectSearchResult('${loc.id}')">
                <div>
                  <div class="loc-group-member-name">${loc.name}</div>
                  <div class="loc-group-member-sub">${loc.floor || loc.type || ""}</div>
                </div>
                <button class="preset-pill-btn" style="font-size:10px;" type="button">View</button>
              </div>
            `).join("")}
          </div>
        `;
      } else {
        membersEl.innerHTML = `
          <div class="loc-group-members-header">Locations in this Zone (0):</div>
          <div class="loc-group-empty-state">No locations found in this ${group.type ? group.type.toLowerCase() : "zone"}.</div>
        `;
      }
    }

    // --- 3. Wire Interactive Action Buttons ---
    const handleDirections = (e) => {
      if (e) e.preventDefault();
      this.closeLocationDetails();
      const originVal = document.getElementById("direction-origin-input")?.value || "Your Current Location";
      if (window.Directions && typeof window.Directions.showDirections === "function") {
        if (typeof window.Directions.resetStops === "function") {
          window.Directions.resetStops();
        }
        window.Directions.showDirections(originVal, group.name);
      } else {
        this.switchView("directions", originVal, group.name);
      }
    };

    const handleShare = (e) => {
      if (e) e.preventDefault();
      this.openShareModal(group);
    };

    const handleAddToRoute = (e) => {
      if (e) e.preventDefault();
      if (window.Directions && typeof window.Directions.openDirectionsWithStop === "function") {
        window.Directions.openDirectionsWithStop("Your location", group.name, "");
      }
    };

    const minDirBtn = document.getElementById("loc-min-directions-btn");
    const expDirBtn = document.getElementById("detail-get-directions-btn");
    if (minDirBtn) minDirBtn.onclick = handleDirections;
    if (expDirBtn) expDirBtn.onclick = handleDirections;

    const minShareBtn = document.getElementById("loc-min-share-btn");
    const expShareBtn = document.getElementById("detail-share-btn");
    if (minShareBtn) minShareBtn.onclick = handleShare;
    if (expShareBtn) expShareBtn.onclick = handleShare;

    const addToRouteBtn = document.getElementById("detail-add-route-btn");
    if (addToRouteBtn) addToRouteBtn.onclick = handleAddToRoute;

    const expandBtn = document.getElementById("loc-min-expand-btn");
    const clickExpand = document.getElementById("loc-min-click-expand");
    if (expandBtn) expandBtn.onclick = () => this.expandLocationDetails();
    if (clickExpand) clickExpand.onclick = () => this.expandLocationDetails();

    const closeBtn = document.getElementById("loc-exp-close-btn");
    if (closeBtn) closeBtn.onclick = () => this.closeLocationDetails();

    // Attach gestures to drag handle
    this.setupSlideGestures(detailsPanel);

    // --- 4. Apply Initial State ---
    detailsPanel.style.opacity = "1";
    detailsPanel.style.pointerEvents = "auto";
    detailsPanel.classList.add("active");
    this.currentActivePanel = "details-panel";

    this.expandLocationDetails();

    if (!skipHistory) {
      this.setNavState("details", { group: group, groupId: group.id });
    }

    if (!skipHistory && window.CampusMap && group.centerCoords) {
      window.CampusMap.flyToLocation(group.centerCoords[0], group.centerCoords[1], 16.5);
    }
  }

  /* ==========================================================================
     Location Details Slide (Two-State Minimized & Expanded)
     ========================================================================== */
  showLocationDetails(loc, skipHistory = false, initialMode = "minimized") {
    if (!loc) return;
    this.currentLocationData = loc;
    this.currentGroupData = null;
    const detailsPanel = document.getElementById("details-panel");
    if (!detailsPanel) return;

    // Reset group-specific elements if they were visible
    const groupMembersSection = document.getElementById("detail-group-members");
    if (groupMembersSection) {
      groupMembersSection.style.display = "none";
      groupMembersSection.innerHTML = "";
    }
    const facilitiesSection = document.getElementById("loc-facilities-section");
    if (facilitiesSection) {
      facilitiesSection.style.display = "block";
    }

    const expSubtitle = detailsPanel.querySelector(".loc-exp-subtitle");
    if (expSubtitle) expSubtitle.textContent = "Campus Information";

    // --- 1. Minimized View Population ---
    const minTitle = document.getElementById("loc-min-title");
    if (minTitle) minTitle.textContent = loc.name;

    const minSub = document.getElementById("loc-min-subtitle");
    if (minSub) minSub.textContent = "Campus Information";

    const minFacilities = document.getElementById("loc-min-facilities-summary");
    if (minFacilities) {
      if (Array.isArray(loc.facilities) && loc.facilities.length > 0) {
        minFacilities.textContent = loc.facilities.slice(0, 3).join(" • ");
      } else {
        minFacilities.textContent = loc.desc || "Classrooms • Computer Labs • Faculty Cabins";
      }
    }

    // --- 2. Expanded View Population ---
    const heroImg = document.getElementById("detail-hero-img");
    if (heroImg) {
      heroImg.src = loc.image || "https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3?w=600&auto=format&fit=crop&q=80";
    }

    const titleEl = document.getElementById("detail-title");
    if (titleEl) titleEl.textContent = loc.name;

    const floorEl = document.getElementById("detail-floor");
    if (floorEl) {
      const parentBadge = loc.groupName ? ` • Part of ${loc.groupName}` : "";
      floorEl.textContent = `${loc.floor || "Multi-storey Block"}${parentBadge}`;
    }

    // Facilities Chips
    const chipsContainer = document.getElementById("detail-facilities-chips");
    if (chipsContainer) {
      const facs = (Array.isArray(loc.facilities) && loc.facilities.length > 0)
        ? loc.facilities
        : ["Classrooms", "Computer Labs", "Faculty Cabins"];
      chipsContainer.innerHTML = facs.map(f => `<span class="loc-facility-chip">${f}</span>`).join("");
    }

    // Personnel info block if available
    const personnelBlock = document.getElementById("detail-personnel-block");
    if (personnelBlock) {
      if (loc.uid) {
        personnelBlock.innerHTML = `
          <div style="margin-top:12px;padding:12px;background:var(--bg-pill,#f1f5f9);border-radius:12px;display:flex;flex-direction:column;gap:6px;font-size:12px;">
            <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);font-weight:600;">UID:</span><span style="font-weight:700;color:var(--text-primary);">${loc.uid}</span></div>
            <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);font-weight:600;">Designation:</span><span style="font-weight:700;color:var(--text-primary);">${loc.designation || "Faculty"}</span></div>
            <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);font-weight:600;">Role:</span><span style="font-weight:700;color:var(--color-primary);">${loc.role || loc.responsibility || "Faculty"}</span></div>
            ${loc.department_or_subject ? `<div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);font-weight:600;">Department:</span><span style="font-weight:700;color:var(--text-primary);">${loc.department_or_subject}</span></div>` : ""}
            <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);font-weight:600;">Block:</span><span style="font-weight:700;color:var(--text-primary);">Block ${loc.block}</span></div>
            <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);font-weight:600;">Room:</span><span style="font-weight:700;color:var(--text-primary);">${loc.room}</span></div>
            ${loc.seating ? `<div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);font-weight:600;">Cabin:</span><span style="font-weight:700;color:var(--text-primary);">Cabin ${loc.seating}</span></div>` : ""}
            <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);font-weight:600;">Location Code:</span><span style="font-weight:700;color:var(--text-primary);">${loc.location_notation || `${loc.block}-${loc.room}`}</span></div>
          </div>
        `;
        personnelBlock.style.display = "block";
      } else {
        personnelBlock.innerHTML = "";
        personnelBlock.style.display = "none";
      }
    }

    const descEl = document.getElementById("detail-desc");
    if (descEl) {
      if (loc.desc) {
        descEl.textContent = loc.desc;
        descEl.style.display = "block";
      } else {
        descEl.textContent = "";
        descEl.style.display = "none";
      }
    }

    const hoursEl = document.getElementById("detail-hours");
    if (hoursEl) hoursEl.textContent = loc.hours || "8:00 AM – 5:30 PM";

    const phoneEl = document.getElementById("detail-phone");
    if (phoneEl) phoneEl.textContent = loc.phone || "N/A";

    // --- 3. Wire Interactive Action Buttons ---
    const handleDirections = (e) => {
      if (e) e.preventDefault();
      this.closeLocationDetails();
      if (window.Directions && typeof window.Directions.showDirections === "function") {
        if (typeof window.Directions.resetStops === "function") {
          window.Directions.resetStops();
        }
        window.Directions.showDirections("Your location", loc.name);
      } else {
        this.switchView("directions", "Your location", loc.name);
      }
    };

    const handleShare = (e) => {
      if (e) e.preventDefault();
      this.openShareModal(loc);
    };

    const handleAddToRoute = (e) => {
      if (e) e.preventDefault();
      if (window.Directions && typeof window.Directions.openDirectionsWithStop === "function") {
        window.Directions.openDirectionsWithStop("Your location", loc.name, "");
      }
    };

    // Directions buttons (both minimized and expanded)
    const minDirBtn = document.getElementById("loc-min-directions-btn");
    const expDirBtn = document.getElementById("detail-get-directions-btn");
    if (minDirBtn) minDirBtn.onclick = handleDirections;
    if (expDirBtn) expDirBtn.onclick = handleDirections;

    // Share buttons (both minimized and expanded)
    const minShareBtn = document.getElementById("loc-min-share-btn");
    const expShareBtn = document.getElementById("detail-share-btn");
    if (minShareBtn) minShareBtn.onclick = handleShare;
    if (expShareBtn) expShareBtn.onclick = handleShare;

    // Add to Route button (expanded card)
    const addToRouteBtn = document.getElementById("detail-add-route-btn");
    if (addToRouteBtn) addToRouteBtn.onclick = handleAddToRoute;

    // Expand button (minimized card)
    const expandBtn = document.getElementById("loc-min-expand-btn");
    const clickExpand = document.getElementById("loc-min-click-expand");
    if (expandBtn) expandBtn.onclick = () => this.expandLocationDetails();
    if (clickExpand) clickExpand.onclick = () => this.expandLocationDetails();

    // Close button (expanded card)
    const closeBtn = document.getElementById("loc-exp-close-btn");
    if (closeBtn) closeBtn.onclick = () => this.closeLocationDetails();

    // Attach gestures to drag handle
    this.setupSlideGestures(detailsPanel);

    // --- 4. Apply Initial State ---
    detailsPanel.style.opacity = "1";
    detailsPanel.style.pointerEvents = "auto";
    detailsPanel.classList.add("active");
    this.currentActivePanel = "details-panel";

    if (initialMode === "expanded") {
      this.expandLocationDetails();
    } else {
      this.minimizeLocationDetails();
    }

    // Set navigation history state
    if (!skipHistory) {
      this.setNavState("details", { loc: loc, locId: loc.id });
    }

    // Highlight and center on Map
    if (window.CampusMap) {
      window.CampusMap.selectedLocationId = loc.id;
      if (typeof window.CampusMap.renderLocationMarkers === "function") {
        window.CampusMap.renderLocationMarkers(window.CampusMap.currentFilterCategory || "all");
      }
      if (loc.lat && loc.lng && typeof window.CampusMap.flyToLocation === "function") {
        window.CampusMap.flyToLocation(loc.lat, loc.lng, 17.5);
      }
    }
  }

  getSlideCollapsedOffset(panel) {
    if (!panel) panel = document.getElementById("details-panel");
    if (!panel) return 360;
    const h = panel.offsetHeight || Math.round(window.innerHeight * 0.82);
    // Minimized visible height is ~175px (handle ~24px + minimized card ~150px)
    return Math.max(160, h - 175);
  }

  minimizeLocationDetails() {
    const detailsPanel = document.getElementById("details-panel");
    if (!detailsPanel) return;
    const minCard = document.getElementById("loc-slide-minimized-card");
    const expCard = document.getElementById("loc-slide-expanded-card");

    detailsPanel.classList.remove("expanded");
    detailsPanel.classList.add("minimized");
    detailsPanel.setAttribute("data-state", "minimized");
    detailsPanel.style.opacity = "1";
    detailsPanel.style.pointerEvents = "auto";

    if (window.innerWidth <= 768) {
      const offset = this.getSlideCollapsedOffset(detailsPanel);
      detailsPanel.style.transition = "transform 0.38s cubic-bezier(0.22, 1, 0.36, 1)";
      detailsPanel.style.transform = `translateY(${offset}px)`;
      if (minCard) {
        minCard.style.transition = "opacity 0.25s ease, transform 0.25s ease";
        minCard.style.opacity = "1";
        minCard.style.transform = "translateY(0)";
        minCard.style.pointerEvents = "auto";
        minCard.style.display = "block";
      }
      if (expCard) {
        expCard.style.transition = "opacity 0.25s ease, transform 0.25s ease";
        expCard.style.opacity = "0";
        expCard.style.transform = "translateY(14px)";
        expCard.style.pointerEvents = "none";
      }
    } else {
      detailsPanel.style.transform = "translateY(0)";
      if (minCard) {
        minCard.style.display = "block";
        minCard.style.opacity = "1";
        minCard.style.pointerEvents = "auto";
      }
      if (expCard) {
        expCard.style.display = "none";
        expCard.style.opacity = "0";
        expCard.style.pointerEvents = "none";
      }
    }
  }

  expandLocationDetails() {
    const detailsPanel = document.getElementById("details-panel");
    if (!detailsPanel) return;
    const minCard = document.getElementById("loc-slide-minimized-card");
    const expCard = document.getElementById("loc-slide-expanded-card");

    detailsPanel.classList.remove("minimized");
    detailsPanel.classList.add("expanded");
    detailsPanel.setAttribute("data-state", "expanded");
    detailsPanel.style.opacity = "1";
    detailsPanel.style.pointerEvents = "auto";

    if (window.innerWidth <= 768) {
      detailsPanel.style.transition = "transform 0.38s cubic-bezier(0.22, 1, 0.36, 1)";
      detailsPanel.style.transform = "translateY(0px)";
      if (minCard) {
        minCard.style.transition = "opacity 0.25s ease, transform 0.25s ease";
        minCard.style.opacity = "0";
        minCard.style.transform = "translateY(-14px)";
        minCard.style.pointerEvents = "none";
      }
      if (expCard) {
        expCard.style.transition = "opacity 0.28s ease, transform 0.28s ease";
        expCard.style.opacity = "1";
        expCard.style.transform = "translateY(0)";
        expCard.style.pointerEvents = "auto";
        expCard.style.display = "block";
      }
    } else {
      detailsPanel.style.transform = "translateY(0)";
      if (minCard) {
        minCard.style.display = "none";
        minCard.style.opacity = "0";
        minCard.style.pointerEvents = "none";
      }
      if (expCard) {
        expCard.style.display = "block";
        expCard.style.opacity = "1";
        expCard.style.pointerEvents = "auto";
      }
    }
  }

  closeLocationDetails() {
    this.currentLocationData = null;
    this.currentGroupData = null;
    const groupMembersSection = document.getElementById("detail-group-members");
    if (groupMembersSection) {
      groupMembersSection.style.display = "none";
      groupMembersSection.innerHTML = "";
    }
    const descEl = document.getElementById("detail-desc");
    if (descEl) {
      descEl.textContent = "";
      descEl.style.display = "none";
    }
    const detailsPanel = document.getElementById("details-panel");
    if (detailsPanel) {
      detailsPanel.style.transition = "transform 0.32s cubic-bezier(0.32, 0, 0.67, 0)";
      if (window.innerWidth <= 768) {
        detailsPanel.style.transform = "translateY(105%)";
      } else {
        detailsPanel.style.transform = "translateY(30px)";
        detailsPanel.style.opacity = "0";
      }

      setTimeout(() => {
        detailsPanel.classList.remove("active", "minimized", "expanded");
        detailsPanel.removeAttribute("data-state");
        detailsPanel.style.transform = "";
        detailsPanel.style.transition = "";
        detailsPanel.style.opacity = "";
      }, 320);
    }
    if (window.CampusMap && typeof window.CampusMap.clearRevealedLocations === "function") {
      window.CampusMap.clearRevealedLocations();
    }
    this.currentActivePanel = null;
  }

  setupSlideGestures(panel) {
    if (!panel || panel._gesturesBound) return;
    panel._gesturesBound = true;

    const handle = document.getElementById("loc-slide-drag-handle");
    const minCard = document.getElementById("loc-slide-minimized-card");
    const expCard = document.getElementById("loc-slide-expanded-card");

    // Click on drag handle toggles expanded / minimized
    if (handle) {
      handle.addEventListener("click", () => {
        if (panel._dragDistance && Math.abs(panel._dragDistance) > 10) return;
        const isExp = panel.classList.contains("expanded") || panel.getAttribute("data-state") === "expanded";
        if (isExp) {
          this.minimizeLocationDetails();
        } else {
          this.expandLocationDetails();
        }
      });
    }

    let startY = 0;
    let currentY = 0;
    let isDragging = false;
    let touchStartTime = 0;
    let startTranslateY = 0;
    let collapsedOffset = 360;

    const onTouchStart = (e) => {
      if (window.innerWidth > 768) return;
      if (!e.touches || !e.touches[0]) return;

      const target = e.target;
      if (target.closest("button") || target.closest("a") || target.closest(".share-option-btn") || target.closest(".loc-facility-chip")) {
        return;
      }

      const isExp = panel.classList.contains("expanded") || panel.getAttribute("data-state") === "expanded";

      if (isExp && expCard && expCard.contains(target)) {
        if (expCard.scrollTop > 2 && !target.closest(".loc-exp-header-row") && !target.closest("#loc-hero-banner")) {
          return;
        }
      }

      startY = e.touches[0].clientY;
      currentY = startY;
      touchStartTime = Date.now();
      panel._dragDistance = 0;
      collapsedOffset = this.getSlideCollapsedOffset(panel);
      startTranslateY = isExp ? 0 : collapsedOffset;

      isDragging = true;
    };

    const onTouchMove = (e) => {
      if (!isDragging || !e.touches || !e.touches[0]) return;
      currentY = e.touches[0].clientY;
      const deltaY = currentY - startY;
      panel._dragDistance = deltaY;

      const isExp = panel.classList.contains("expanded") || panel.getAttribute("data-state") === "expanded";

      if (isExp && expCard && deltaY < 0 && !e.target.closest("#loc-slide-drag-handle")) {
        return;
      }

      let newTranslateY = startTranslateY + deltaY;

      if (newTranslateY < 0) {
        newTranslateY = deltaY * 0.28;
      }

      panel.style.transition = "none";
      panel.style.transform = `translateY(${Math.round(newTranslateY)}px)`;

      const progress = Math.min(1, Math.max(0, 1 - (newTranslateY / collapsedOffset)));
      if (minCard) {
        minCard.style.transition = "none";
        minCard.style.opacity = Math.max(0, 1 - progress * 2.2);
        minCard.style.transform = `translateY(${progress * -14}px)`;
        minCard.style.pointerEvents = progress > 0.5 ? "none" : "auto";
      }
      if (expCard) {
        expCard.style.transition = "none";
        expCard.style.opacity = Math.min(1, Math.max(0, (progress - 0.2) * 1.25));
        expCard.style.transform = `translateY(${(1 - progress) * 16}px)`;
        expCard.style.pointerEvents = progress > 0.5 ? "auto" : "none";
      }

      if (Math.abs(deltaY) > 8 && e.cancelable) {
        e.preventDefault();
      }
    };

    const onTouchEnd = () => {
      if (!isDragging) return;
      isDragging = false;

      const deltaY = currentY - startY;
      const timeElapsed = Math.max(1, Date.now() - touchStartTime);
      const velocityY = deltaY / timeElapsed;

      const isExp = panel.classList.contains("expanded") || panel.getAttribute("data-state") === "expanded";

      if (!isExp) {
        if (deltaY < -35 || velocityY < -0.3) {
          this.expandLocationDetails();
        } else if (deltaY > 80 || velocityY > 0.4) {
          this.closeLocationDetails();
        } else {
          this.minimizeLocationDetails();
        }
      } else {
        if (deltaY > 60 || velocityY > 0.3) {
          if (deltaY > collapsedOffset * 0.85) {
            this.closeLocationDetails();
          } else {
            this.minimizeLocationDetails();
          }
        } else {
          this.expandLocationDetails();
        }
      }
    };

    panel.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
  }

  openShareModal(loc) {
    if (!loc) loc = this.currentLocationData || this.currentGroupData;
    if (!loc) return;
    const overlay = document.getElementById("share-modal-overlay");
    if (!overlay) return;

    const shareId = loc.id || loc.name;
    const baseUrl = window.location.origin + window.location.pathname;
    const shareUrl = `${baseUrl}?loc=${encodeURIComponent(shareId)}`;
    const shareText = `Explore ${loc.name} on LPUNavix - Interactive Campus Navigation:`;

    const nameEl = document.getElementById("share-modal-loc-name");
    if (nameEl) nameEl.textContent = loc.name;

    const linkInput = document.getElementById("share-modal-link-input");
    if (linkInput) linkInput.value = shareUrl;

    const copyBtn = document.getElementById("share-modal-copy-btn");
    const copyText = document.getElementById("share-copy-text");
    if (copyBtn && copyText) {
      copyText.textContent = "Copy";
      copyBtn.onclick = () => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareUrl).then(() => {
            copyText.textContent = "Copied! ✓";
            setTimeout(() => { copyText.textContent = "Copy"; }, 2500);
          }).catch(() => {
            linkInput.select();
            document.execCommand("copy");
            copyText.textContent = "Copied! ✓";
            setTimeout(() => { copyText.textContent = "Copy"; }, 2500);
          });
        } else {
          linkInput.select();
          document.execCommand("copy");
          copyText.textContent = "Copied! ✓";
          setTimeout(() => { copyText.textContent = "Copy"; }, 2500);
        }
      };
    }

    const waBtn = document.getElementById("share-opt-whatsapp");
    if (waBtn) {
      waBtn.onclick = () => {
        window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`, '_blank');
      };
    }

    const tgBtn = document.getElementById("share-opt-telegram");
    if (tgBtn) {
      tgBtn.onclick = () => {
        window.open(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`, '_blank');
      };
    }

    const twBtn = document.getElementById("share-opt-twitter");
    if (twBtn) {
      twBtn.onclick = () => {
        window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`, '_blank');
      };
    }

    const mailBtn = document.getElementById("share-opt-email");
    if (mailBtn) {
      mailBtn.onclick = () => {
        window.location.href = `mailto:?subject=${encodeURIComponent(loc.name + ' - LPUNavix')}&body=${encodeURIComponent(shareText + '\n\n' + shareUrl)}`;
      };
    }

    // Close buttons & backdrop click
    const closeBtn = document.getElementById("share-modal-close-btn");
    if (closeBtn) closeBtn.onclick = () => this.closeShareModal();

    const backdrop = document.getElementById("share-modal-backdrop");
    if (backdrop) backdrop.onclick = () => this.closeShareModal();

    overlay.style.display = "flex";
  }

  closeShareModal() {
    const overlay = document.getElementById("share-modal-overlay");
    if (overlay) overlay.style.display = "none";
  }

  triggerShowOnMap(locationId, originName = null, stops = []) {
    let destName = locationId;

    if (locationId) {
      const allLocs = (typeof getAllCampusLocations === "function") ? getAllCampusLocations() : (window.CAMPUS_LOCATIONS || []);
      const matchedLoc = allLocs.find(l => 
        (l.id && l.id.toLowerCase() === String(locationId).toLowerCase()) ||
        (l.name && l.name.toLowerCase() === String(locationId).toLowerCase())
      );
      if (matchedLoc) {
        destName = matchedLoc.name;
      } else if (typeof CAMPUS_GROUPS !== "undefined" && Array.isArray(CAMPUS_GROUPS)) {
        const matchedGroup = CAMPUS_GROUPS.find(g => 
          (g.id && g.id.toLowerCase() === String(locationId).toLowerCase()) ||
          (g.name && g.name.toLowerCase() === String(locationId).toLowerCase())
        );
        if (matchedGroup) {
          destName = matchedGroup.name;
        }
      }
    }

    if (!destName) {
      destName = "Block 25 (CSE)";
    }

    // 1. Hide assistant panel if open so the user can see the route clearly
    this.toggleAssistant(false);

    // 2. Determine origin (use provided origin if specified; only use GPS/current location if origin is absent)
    let origin = originName;
    const isGpsOrigin = !origin || origin === "Your location" || origin === "Your Location" || origin === "Your Current Location";

    if (isGpsOrigin) {
      origin = "Your Current Location";
      if (window.CampusMap && !window.CampusMap.currentUserCoords && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition((pos) => {
          if (window.CampusMap) {
            window.CampusMap.currentUserCoords = [pos.coords.latitude, pos.coords.longitude];
          }
        }, () => {}, { enableHighAccuracy: true, timeout: 4000 });
      }
    }

    // 3. Set intermediate stops if provided
    if (window.Directions) {
      if (Array.isArray(stops) && stops.length > 0) {
        window.Directions.currentStops = [...stops];
        if (typeof window.Directions.renderStopInputs === "function") {
          window.Directions.renderStopInputs();
        }
      } else {
        if (typeof window.Directions.resetStops === "function") {
          window.Directions.resetStops();
        } else {
          window.Directions.currentStops = [];
        }
      }
      window.Directions.showDirections(origin, destName);
    } else {
      this.switchView("directions", origin, destName);
    }
  }

  /* ==========================================================================
     Floating Map Action Controls (Zoom +, Zoom -, Satellite Toggle, Recenter)
     ========================================================================== */
  bindFloatingMapControls() {
    const compassBtn = document.getElementById("ctrl-compass");
    const zoomInBtn = document.getElementById("ctrl-zoom-in");
    const zoomOutBtn = document.getElementById("ctrl-zoom-out");
    const recenterBtn = document.getElementById("ctrl-recenter");
    const layerBtn = document.getElementById("ctrl-layer-toggle");
    const floatLayerBtn = document.getElementById("ctrl-floating-layers");

    // 1. Compass Button (resets orientation to North, does NOT recenter/locateUser)
    if (compassBtn) {
      compassBtn.addEventListener("click", () => {
        if (window.CampusMap && typeof window.CampusMap.resetOrientation === "function") {
          window.CampusMap.resetOrientation();
        }
      });
    }

    // 2. Zoom In (+)
    if (zoomInBtn) {
      zoomInBtn.addEventListener("click", () => {
        if (window.CampusMap) window.CampusMap.zoomIn();
      });
    }

    // 3. Zoom Out (−)
    if (zoomOutBtn) {
      zoomOutBtn.addEventListener("click", () => {
        if (window.CampusMap) window.CampusMap.zoomOut();
      });
    }

    // 4. My Location / Recenter
    if (recenterBtn) {
      recenterBtn.addEventListener("click", () => {
        if (window.CampusMap) {
          if (typeof window.CampusMap.locateUser === "function") {
            window.CampusMap.locateUser();
          } else {
            window.CampusMap.recenterCampus();
          }
        }
      });
    }

    // Desktop/floating layer toggle button (if present)
    const toggleMapBaseLayer = () => {
      if (!window.CampusMap) return;
      if (this.currentLayerMode === "street") {
        window.CampusMap.setBaseLayer("satellite");
        this.currentLayerMode = "satellite";
        if (layerBtn) layerBtn.classList.add("active");
        if (floatLayerBtn) floatLayerBtn.classList.add("active");
      } else {
        window.CampusMap.setBaseLayer("street");
        this.currentLayerMode = "street";
        if (layerBtn) layerBtn.classList.remove("active");
        if (floatLayerBtn) floatLayerBtn.classList.remove("active");
      }
    };

    if (layerBtn) layerBtn.addEventListener("click", toggleMapBaseLayer);
    if (floatLayerBtn) floatLayerBtn.addEventListener("click", toggleMapBaseLayer);

    // Sync initial button active state with default satellite layer
    if (this.currentLayerMode === "satellite") {
      if (layerBtn) layerBtn.classList.add("active");
      if (floatLayerBtn) floatLayerBtn.classList.add("active");
    }

    // 5. AI Chatbot Assistant Floating Button
    const assistantFab = document.getElementById("ctrl-assistant-fab");
    if (assistantFab) {
      assistantFab.addEventListener("click", () => {
        this.toggleAssistant();
      });
    }

    // Init filter panel interactions
    this.initFilterPanel();
  }

  toggleAssistant(forceState = null) {
    if (window.assistant && window.assistant.panel) {
      const isHidden = window.assistant.panel.classList.contains("assistant-panel--hidden");
      const shouldShow = forceState !== null ? forceState : isHidden;
      window.assistant.panel.classList.toggle("assistant-panel--hidden", !shouldShow);
      if (shouldShow) {
        const input = window.assistant.panel.querySelector(".assistant-input");
        if (input) setTimeout(() => input.focus(), 150);
      }
    }
  }

  /* ==========================================================================
     Search Filter Panel
     ========================================================================== */
  initFilterPanel() {
    // Single-select chip groups (click toggles active within its own group)
    document.querySelectorAll(".filter-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        const group = chip.closest(".filter-chip-group");
        if (group) {
          group.querySelectorAll(".filter-chip").forEach(c => c.classList.remove("active"));
        }
        chip.classList.add("active");
      });
    });

    // Close button
    const filterPanel = document.getElementById("search-filter-panel");
    if (filterPanel) {
      const closeBtn = filterPanel.querySelector(".panel-close-btn");
      if (closeBtn) {
        closeBtn.addEventListener("click", () => this.closePanelWithHistory());
      }
    }

    // Reset button
    const resetBtn = document.getElementById("filter-reset-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        // Reset every group's first chip to active
        document.querySelectorAll(".filter-chip-group").forEach(group => {
          group.querySelectorAll(".filter-chip").forEach((c, i) => c.classList.toggle("active", i === 0));
        });
        const openNow = document.getElementById("filter-open-now");
        const hasLoc  = document.getElementById("filter-has-location");
        if (openNow) openNow.checked = false;
        if (hasLoc)  hasLoc.checked  = true;
        this._showFilterBadge(false);
      });
    }
  }

  applySearchFilters() {
    // Read active selections
    const category = document.querySelector("#filter-category-group .filter-chip.active")?.dataset.value || "all";
    const type      = document.querySelector("#filter-type-group .filter-chip.active")?.dataset.value || "all";
    const distance  = document.querySelector("#filter-distance-group .filter-chip.active")?.dataset.value || "far";
    const openNow   = document.getElementById("filter-open-now")?.checked || false;

    // Highlight the filter button if any filter is non-default
    const isFiltered = category !== "all" || type !== "all" || distance !== "far" || openNow;
    this._showFilterBadge(isFiltered);

    // Sync category chips row with filter panel selection (if a known category was chosen)
    if (["all","academics","hostels","food","parking","others"].includes(category)) {
      document.querySelectorAll(".category-chips-row .chip-btn").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.category === category);
      });
      // Trigger the existing chip click to fire any search handler, or apply directly to map
      const matchingChip = document.querySelector(`.category-chips-row .chip-btn[data-category="${category}"]`);
      if (matchingChip) {
        matchingChip.click();
      } else if (window.CampusMap && typeof window.CampusMap.renderLocationMarkers === "function") {
        window.CampusMap.renderLocationMarkers(category);
      }
    }

    // Close the panel with history synchronization
    this.closePanelWithHistory();
  }

  _showFilterBadge(show) {
    const btn = document.getElementById("search-filter-btn");
    if (!btn) return;
    btn.classList.toggle("has-active-filter", show);
  }
}

// Global UI Controller instance
window.UIController = new UIController();
