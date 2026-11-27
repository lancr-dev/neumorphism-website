(() => {
  'use strict';

  const reducedMotionQuery = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  );
  const finePointerQuery = window.matchMedia(
    '(hover: hover) and (pointer: fine)',
  );

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const prefersReducedMotion = () => reducedMotionQuery.matches;

  /* ==========================================================================
     Navigation Drawer & Desktop Sliding Indicator
     ========================================================================== */

  function initializeNavigation() {
    const header = document.querySelector('.site-header');
    const toggle = document.querySelector('[data-nav-toggle]');
    const navigation = document.getElementById('primary-navigation');
    const drawer = document.getElementById('navigation-drawer');
    const closeButton = document.querySelector('[data-nav-close]');
    const navList = navigation?.querySelector('.nav-list');

    if (header) {
      const updateHeaderHeight = () => {
        document.documentElement.style.setProperty(
          '--header-height',
          `${header.offsetHeight}px`,
        );
      };
      updateHeaderHeight();
      new ResizeObserver(updateHeaderHeight).observe(header);
    }

    // Create desktop sliding recessed capsule behind active nav link.
    let indicator = null;
    if (navList) {
      indicator = document.createElement('span');
      indicator.className = 'nav-indicator';
      indicator.setAttribute('aria-hidden', 'true');
      navList.prepend(indicator);
    }

    const desktopQuery = window.matchMedia('(min-width: 64rem)');

    function updateNavIndicator() {
      if (!navList || !indicator) return;

      if (!desktopQuery.matches) {
        indicator.classList.remove('is-visible');
        navList.removeAttribute('data-indicator-ready');
        return;
      }

      const activeLink = navList.querySelector(
        ".nav-link[aria-current='location']",
      );

      if (!activeLink) {
        indicator.classList.remove('is-visible');
        return;
      }

      const listRect = navList.getBoundingClientRect();
      const linkRect = activeLink.getBoundingClientRect();
      const left = linkRect.left - listRect.left;

      indicator.style.width = `${linkRect.width}px`;
      indicator.style.transform = `translateX(${left}px)`;
      indicator.classList.add('is-visible');
      navList.setAttribute('data-indicator-ready', '');
    }

    if (navList) {
      new ResizeObserver(updateNavIndicator).observe(navList);
    }

    if (
      !header ||
      !toggle ||
      !navigation ||
      !drawer ||
      !closeButton ||
      typeof drawer.showModal !== 'function' ||
      header.hasAttribute('data-nav-ready')
    ) {
      return { updateNavIndicator };
    }

    const firstLink = navigation.querySelector('a[href]');
    const navigationSlot = document.createComment('Desktop navigation');
    navigation.before(navigationSlot);

    let closingTimer = 0;

    function finishClose() {
      window.clearTimeout(closingTimer);
      closingTimer = 0;
      drawer.classList.remove('is-closing');
      if (drawer.open) drawer.close();
      toggle.setAttribute('aria-expanded', 'false');
      document.documentElement.classList.remove('nav-open');
    }

    function closeDrawer(immediate = false) {
      if (!drawer.open) {
        finishClose();
        return;
      }

      if (immediate || prefersReducedMotion()) {
        finishClose();
        return;
      }

      if (drawer.classList.contains('is-closing')) return;

      drawer.classList.add('is-closing');
      const onAnimationEnd = (event) => {
        if (event.target !== drawer) return;
        drawer.removeEventListener('animationend', onAnimationEnd);
        finishClose();
      };
      drawer.addEventListener('animationend', onAnimationEnd);
      closingTimer = window.setTimeout(() => {
        drawer.removeEventListener('animationend', onAnimationEnd);
        finishClose();
      }, 240);
    }

    function synchronizeLayout() {
      const focusedElement = document.activeElement;
      const focusWasInDrawer = drawer.contains(focusedElement);

      closeDrawer(true);

      if (desktopQuery.matches) {
        navigationSlot.after(navigation);
      } else {
        drawer.append(navigation);
      }

      if (
        desktopQuery.matches &&
        (focusedElement === toggle || focusWasInDrawer)
      ) {
        firstLink?.focus({ preventScroll: true });
      } else if (!desktopQuery.matches && navigation.contains(focusedElement)) {
        toggle.focus({ preventScroll: true });
      }

      window.requestAnimationFrame(updateNavIndicator);
    }

    toggle.addEventListener('click', () => {
      if (!desktopQuery.matches) {
        drawer.classList.remove('is-closing');
        drawer.showModal();
        toggle.setAttribute('aria-expanded', 'true');
        document.documentElement.classList.add('nav-open');
      }
    });

    navigation.addEventListener('click', (event) => {
      const link = event.target.closest("a[href^='#']");

      if (!link || desktopQuery.matches || event.defaultPrevented) {
        return;
      }

      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = document.getElementById(link.hash.slice(1));

      if (!target) return;

      closeDrawer(true);

      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1');

        target.addEventListener(
          'blur',
          () => target.removeAttribute('tabindex'),
          { once: true },
        );
      }

      target.focus({ preventScroll: true });
    });

    closeButton.addEventListener('click', () => closeDrawer());

    drawer.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeDrawer();
    });

    drawer.addEventListener('close', () => {
      if (drawer.open) return;
      drawer.classList.remove('is-closing');
      toggle.setAttribute('aria-expanded', 'false');
      document.documentElement.classList.remove('nav-open');
    });

    function isBackdrop(event) {
      const bounds = drawer.getBoundingClientRect();
      return (
        event.target === drawer &&
        (event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom)
      );
    }

    let pointerStartedOnBackdrop = false;
    drawer.addEventListener('pointerdown', (event) => {
      pointerStartedOnBackdrop = isBackdrop(event);
    });
    drawer.addEventListener('click', (event) => {
      if (pointerStartedOnBackdrop && isBackdrop(event)) closeDrawer();
      pointerStartedOnBackdrop = false;
    });

    desktopQuery.addEventListener('change', synchronizeLayout);

    toggle.hidden = false;
    header.setAttribute('data-nav-ready', '');

    synchronizeLayout();

    return { updateNavIndicator };
  }

  /* ==========================================================================
     Unified Scroll Choreography (Header, Progress, Section Tracking, Depth)
     ========================================================================== */

  function initializeScrollChoreography(updateNavIndicator) {
    const header = document.querySelector('.site-header');
    const navigation = document.getElementById('primary-navigation');
    const sections = Array.from(document.querySelectorAll('main > section'));
    const navLinks = navigation
      ? Array.from(navigation.querySelectorAll("a[href^='#']"))
      : [];
    const heroSection = document.getElementById('home');
    const heroComposition = document.querySelector('[data-hero-surface]');
    const principlesRail = document.querySelector('[data-principles-rail]');
    const principleSteps = Array.from(
      document.querySelectorAll('[data-principle-step]'),
    );
    const closingPanel = document.querySelector('[data-closing-panel]');
    const backToTop = document.querySelector('[data-back-to-top]');

    if (backToTop) {
      backToTop.hidden = false;
      backToTop.addEventListener('click', () => {
        window.scrollTo({
          top: 0,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
      });
    }

    let framePending = false;
    let previousSection = null;

    function updateOnScroll() {
      framePending = false;

      const scrollY = window.scrollY;
      const viewportHeight = window.innerHeight || 1;
      const docHeight = document.documentElement.scrollHeight - viewportHeight;
      const pageProgress = docHeight > 0 ? clamp(scrollY / docHeight, 0, 1) : 0;

      // 1. Sticky header elevation + reading progress bar
      document.documentElement.style.setProperty(
        '--scroll-progress',
        pageProgress.toFixed(4),
      );
      if (header) {
        header.classList.toggle('is-scrolled', scrollY > 12);
      }

      // 2. Back-to-top button visibility
      if (backToTop) {
        backToTop.classList.toggle('is-visible', scrollY > 480);
      }

      // 3. Active navigation section tracking
      if (sections.length && navLinks.length) {
        const threshold = header ? header.offsetHeight + 36 : 36;
        let currentSection = sections[0];

        for (const section of sections) {
          if (section.getBoundingClientRect().top > threshold) {
            break;
          }
          currentSection = section;
        }

        if (currentSection !== previousSection) {
          previousSection = currentSection;

          for (const link of navLinks) {
            if (currentSection.id && link.hash === `#${currentSection.id}`) {
              link.setAttribute('aria-current', 'location');
            } else {
              link.removeAttribute('aria-current');
            }
          }

          updateNavIndicator?.();
        }
      }

      const reduced = prefersReducedMotion();

      // 4. Hero subtle scroll parallax depth
      if (heroSection && heroComposition) {
        if (reduced) {
          heroComposition.style.setProperty('--hero-scroll', '0');
        } else {
          const heroRect = heroSection.getBoundingClientRect();
          const heroRatio = clamp(
            -heroRect.top / Math.max(heroRect.height, 1),
            0,
            1,
          );
          heroComposition.style.setProperty(
            '--hero-scroll',
            heroRatio.toFixed(4),
          );
        }
      }

      // 5. Principles scroll-linked progress rail & active step badges
      if (principlesRail && principleSteps.length) {
        const railRect = principlesRail.getBoundingClientRect();
        const triggerLine = viewportHeight * 0.58;
        const railProgress = clamp(
          (triggerLine - railRect.top) / Math.max(railRect.height - 48, 1),
          0,
          1,
        );

        principlesRail.style.setProperty(
          '--principles-progress',
          reduced ? '1' : railProgress.toFixed(4),
        );

        for (const step of principleSteps) {
          const stepRect = step.getBoundingClientRect();
          const isActive = reduced || stepRect.top <= triggerLine;
          step.classList.toggle('is-active', isActive);
        }
      }

      // 6. Closing panel scroll-driven elevation bloom
      if (closingPanel) {
        if (reduced) {
          closingPanel.style.setProperty('--closing-depth', '1');
        } else {
          const rect = closingPanel.getBoundingClientRect();
          const depth = clamp(
            (viewportHeight - rect.top) / (viewportHeight * 0.65),
            0.25,
            1,
          );
          closingPanel.style.setProperty('--closing-depth', depth.toFixed(3));
        }
      }
    }

    function scheduleUpdate() {
      if (framePending) return;
      framePending = true;
      window.requestAnimationFrame(updateOnScroll);
    }

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('pageshow', scheduleUpdate);
    window.addEventListener('hashchange', scheduleUpdate);

    if (navigation) {
      navigation.setAttribute('data-tracking-ready', '');
    }

    updateOnScroll();
  }

  /* ==========================================================================
     Per-Group Staggered Scroll Reveals
     ========================================================================== */

  function initializeScrollReveal() {
    const items = Array.from(document.querySelectorAll('[data-reveal]'));

    if (
      !items.length ||
      prefersReducedMotion() ||
      !('IntersectionObserver' in window)
    ) {
      return;
    }

    document.documentElement.classList.add('has-reveal');

    // Compute clean per-group stagger delays instead of global page modulo.
    const groups = document.querySelectorAll('[data-reveal-group]');
    for (const group of groups) {
      const children = Array.from(
        group.querySelectorAll(':scope > [data-reveal]'),
      );
      children.forEach((child, index) => {
        child.style.setProperty(
          '--reveal-delay',
          `${Math.min(index, 4) * 85}ms`,
        );
      });
    }

    const observer = new IntersectionObserver(
      (entries, currentObserver) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          currentObserver.unobserve(entry.target);
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
    );

    const viewportHeight = window.innerHeight || 900;
    for (const item of items) {
      const rect = item.getBoundingClientRect();
      // Reveal immediately if already scrolled past or inside viewport on load.
      if (rect.top < viewportHeight * 0.92) {
        item.classList.add('is-visible');
      } else {
        observer.observe(item);
      }
    }
  }

  /* ==========================================================================
     Hero Interactive Light & Depth Medallion
     ========================================================================== */

  function initializeHeroSurface() {
    const showcase = document.querySelector('.hero-showcase');
    const composition = document.querySelector('[data-hero-surface]');
    const orbitStage = composition?.querySelector('.surface-orbit-stage');
    const orbButton = composition?.querySelector('[data-hero-orb]');
    const sampleButtons = Array.from(
      composition?.querySelectorAll('[data-hero-depth]') || [],
    );
    const angleReadout = composition?.querySelector('[data-hero-angle]');

    if (!showcase || !composition || !orbitStage) return;

    let depthTimer = 0;

    function setDepth(depth) {
      const normalized = depth === 'inset' ? 'inset' : 'raised';
      composition.dataset.depth = normalized;
      composition.dataset.depthAnimating = 'true';

      window.clearTimeout(depthTimer);
      depthTimer = window.setTimeout(() => {
        delete composition.dataset.depthAnimating;
      }, 380);

      if (orbButton) {
        orbButton.setAttribute('aria-pressed', String(normalized === 'inset'));
      }

      for (const btn of sampleButtons) {
        btn.setAttribute(
          'aria-pressed',
          String(btn.dataset.heroDepth === normalized),
        );
      }
    }

    orbButton?.addEventListener('click', () => {
      const next = composition.dataset.depth === 'inset' ? 'raised' : 'inset';
      setDepth(next);
    });

    for (const btn of sampleButtons) {
      btn.addEventListener('click', () => {
        setDepth(btn.dataset.heroDepth);
      });
    }

    // Smooth pointer-driven orbital light angle with shortest-arc lerp.
    const DEFAULT_ANGLE = (315 * Math.PI) / 180;

    let currentAngle = DEFAULT_ANGLE;
    let targetAngle = DEFAULT_ANGLE;
    let rafId = 0;

    function renderLightAngle(rad) {
      const lx = Math.sin(rad);
      const ly = -Math.cos(rad);
      composition.style.setProperty('--hero-lx', lx.toFixed(4));
      composition.style.setProperty('--hero-ly', ly.toFixed(4));

      if (angleReadout) {
        const deg = (Math.round((rad * 180) / Math.PI) + 360) % 360;
        angleReadout.textContent = `${deg}°`;
      }
    }

    function animateLight() {
      const delta =
        ((targetAngle - currentAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

      if (Math.abs(delta) < 0.003) {
        currentAngle = targetAngle;
        renderLightAngle(currentAngle);
        rafId = 0;
        return;
      }

      currentAngle += delta * 0.14;
      renderLightAngle(currentAngle);
      rafId = window.requestAnimationFrame(animateLight);
    }

    function scheduleLight() {
      if (rafId) return;
      rafId = window.requestAnimationFrame(animateLight);
    }

    showcase.addEventListener('pointermove', (event) => {
      if (
        prefersReducedMotion() ||
        !finePointerQuery.matches ||
        event.pointerType === 'touch'
      ) {
        return;
      }

      const rect = orbitStage.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const vx = event.clientX - cx;
      const vy = event.clientY - cy;

      if (Math.hypot(vx, vy) < 8) return;

      targetAngle = (Math.atan2(vx, -vy) + Math.PI * 2) % (Math.PI * 2);
      scheduleLight();
    });

    showcase.addEventListener('pointerleave', () => {
      targetAngle = DEFAULT_ANGLE;
      scheduleLight();
    });

    renderLightAngle(DEFAULT_ANGLE);
  }

  /* ==========================================================================
     Reusable Sliding Gliders for Segmented Controls
     ========================================================================== */

  function initializeSegmentGliders() {
    const groups = Array.from(
      document.querySelectorAll('[data-segment-group]'),
    );
    const updaters = [];

    for (const group of groups) {
      const glider = group.querySelector('.segment-glider');
      const radios = Array.from(group.querySelectorAll('input[type="radio"]'));

      if (!glider || !radios.length) continue;

      const update = () => {
        const checked = radios.find((radio) => radio.checked) || radios[0];
        const option = checked.closest('.segment-option');
        if (!option) return;

        glider.style.width = `${option.offsetWidth}px`;
        glider.style.transform = `translateX(${option.offsetLeft}px)`;
      };

      for (const radio of radios) {
        radio.addEventListener('change', update);
      }

      new ResizeObserver(update).observe(group);

      // Position synchronously before enabling transition visibility.
      update();
      window.requestAnimationFrame(() => {
        update();
        group.setAttribute('data-glider-ready', '');
      });

      updaters.push(update);
    }

    return () => {
      for (const update of updaters) update();
    };
  }

  /* ==========================================================================
     Interactive Component Demos (#explore)
     ========================================================================== */

  function initializeComponentDemos() {
    // 1. Tactile action & latch buttons
    const actionBtn = document.querySelector('[data-demo-action]');
    const actionLabel = document.querySelector('[data-demo-action-label]');
    const latchBtn = document.querySelector('[data-demo-latch]');
    const latchLabel = document.querySelector('[data-demo-latch-label]');
    const buttonStatus = document.querySelector('[data-demo-button-status]');

    let actionTimer = 0;

    actionBtn?.addEventListener('click', () => {
      window.clearTimeout(actionTimer);
      actionBtn.dataset.confirmed = 'true';
      if (actionLabel) actionLabel.textContent = 'Confirmed';
      if (buttonStatus) {
        buttonStatus.textContent = 'Primary press confirmed';
      }

      actionTimer = window.setTimeout(() => {
        delete actionBtn.dataset.confirmed;
        if (actionLabel) actionLabel.textContent = 'Test press';
        if (buttonStatus) {
          const isLatched = latchBtn?.getAttribute('aria-pressed') === 'true';
          buttonStatus.textContent = isLatched
            ? 'Latched inward · Inset shadow'
            : 'Resting on the surface';
        }
      }, 1700);
    });

    latchBtn?.addEventListener('click', () => {
      const nextPressed = latchBtn.getAttribute('aria-pressed') !== 'true';
      latchBtn.setAttribute('aria-pressed', String(nextPressed));
      if (latchLabel) {
        latchLabel.textContent = nextPressed ? 'Latched inset' : 'Hold depth';
      }
      if (buttonStatus) {
        buttonStatus.textContent = nextPressed
          ? 'Latched inward · Inset shadow'
          : 'Released · Raised shadow';
      }
    });

    // 2. Live page lighting toggle
    const lightToggle = document.getElementById('demo-switch');
    const lightingStatus = document.querySelector('[data-lighting-status]');

    if (lightToggle) {
      const updateLighting = () => {
        const isSoft = lightToggle.checked;
        document.documentElement.dataset.lighting = isSoft ? 'soft' : 'crisp';
        if (lightingStatus) {
          lightingStatus.textContent = isSoft
            ? 'Page shadows: Soft diffused light'
            : 'Page shadows: Crisp high-contrast light';
        }
      };

      lightToggle.addEventListener('change', updateLighting);
      updateLighting();
    }

    // 3. Inset text field live counter, helper feedback & clear control
    const projectInput = document.getElementById('demo-project-name');
    const fieldCounter = document.querySelector('[data-field-counter]');
    const fieldClear = document.querySelector('[data-field-clear]');
    const fieldHelp = document.querySelector('[data-field-help]');
    const defaultHelpText = fieldHelp?.textContent || '';

    if (projectInput) {
      const maxLen = Number(projectInput.maxLength) || 80;

      const syncField = () => {
        const value = projectInput.value;
        const trimmed = value.trim();

        if (fieldCounter) {
          fieldCounter.textContent = `${value.length} / ${maxLen}`;
        }

        if (fieldClear) {
          fieldClear.hidden = value.length === 0;
        }

        if (fieldHelp) {
          if (trimmed) {
            const snippet =
              trimmed.length > 28 ? `${trimmed.slice(0, 28)}…` : trimmed;
            fieldHelp.textContent = `Settled in nicely: “${snippet}” — nothing is saved or sent.`;
          } else {
            fieldHelp.textContent = defaultHelpText;
          }
        }
      };

      projectInput.addEventListener('input', syncField);

      fieldClear?.addEventListener('click', () => {
        projectInput.value = '';
        syncField();
        projectInput.focus();
      });

      syncField();
    }

    // 4. Segmented control live tap-target specimen
    const sizeRadios = Array.from(
      document.querySelectorAll('input[name="demo-size"]'),
    );
    const sizeSpecimen = document.querySelector('[data-size-specimen]');
    const sizeChip = document.querySelector('[data-size-chip]');

    const SIZE_LABELS = {
      small: '40 px compact target',
      medium: '48 px standard target',
      large: '56 px generous target',
    };

    if (sizeRadios.length && sizeSpecimen && sizeChip) {
      const syncSize = () => {
        const active = sizeRadios.find((radio) => radio.checked);
        const value = active?.value || 'medium';
        sizeSpecimen.dataset.sizeSpecimen = value;
        sizeChip.textContent = SIZE_LABELS[value] || SIZE_LABELS.medium;
      };

      for (const radio of sizeRadios) {
        radio.addEventListener('change', syncSize);
      }

      syncSize();
    }
  }

  /* ==========================================================================
     Interactive Surface Playground (#playground)
     ========================================================================== */

  function initializePlayground(syncGliders) {
    const form = document.getElementById('playground-form');

    if (!form || form.hasAttribute('data-playground-ready')) {
      return;
    }

    const controls = form.querySelector('[data-playground-controls]');
    const stage = document.getElementById('playground-stage');
    const lightStage = stage?.querySelector('[data-light-stage]');
    const lightHandle = stage?.querySelector('[data-light-handle]');
    const surface = document.getElementById('playground-surface');
    const surfaceHint = surface?.querySelector('.playground-surface-hint');
    const previewLabel = document.getElementById('surface-preview-label');

    const generatedCode = document.getElementById('generated-css');
    const notice = document.querySelector('[data-playground-notice]');
    const copyButton = document.querySelector('[data-copy-css]');
    const copyLabel = copyButton?.querySelector('[data-copy-label]');
    const copyStatus = document.getElementById('copy-status');

    const shapeRadios = Array.from(
      form.querySelectorAll('input[name="surface-style"]'),
    );
    const toneRadios = Array.from(
      form.querySelectorAll('input[name="surface-tone"]'),
    );
    const presetButtons = Array.from(form.querySelectorAll('[data-preset]'));

    const rangeSettings = [
      { id: 'shadow-distance', fallback: 14, unit: 'px' },
      { id: 'shadow-blur', fallback: 20, unit: 'px' },
      { id: 'corner-radius', fallback: 32, unit: 'px' },
      { id: 'light-angle', fallback: 315, unit: '°' },
    ].map((setting) => ({
      ...setting,
      input: document.getElementById(setting.id),
      output: document.getElementById(`${setting.id}-output`),
    }));

    if (
      !controls ||
      !stage ||
      !surface ||
      !previewLabel ||
      !generatedCode ||
      !shapeRadios.length ||
      rangeSettings.some(({ input, output }) => !input || !output)
    ) {
      return;
    }

    const TONES = {
      mist: {
        name: 'Cool Mist',
        bg: '#e6eaf0',
        dark: '#c4c7cc',
        light: '#f8fbff',
        convexLight: '#eff3f9',
        convexDark: '#d5dae2',
      },
      sand: {
        name: 'Warm Sand',
        bg: '#ebe6de',
        dark: '#c9c3ba',
        light: '#fffcf7',
        convexLight: '#f4efe8',
        convexDark: '#dad4cb',
      },
      sage: {
        name: 'Soft Sage',
        bg: '#e1eae6',
        dark: '#bec8c3',
        light: '#f5fdf9',
        convexLight: '#ebf4f0',
        convexDark: '#cfd9d4',
      },
      slate: {
        name: 'Deep Slate',
        bg: '#2b313c',
        dark: '#1d2129',
        light: '#394150',
        convexLight: '#323946',
        convexDark: '#242933',
      },
    };

    const PRESETS = {
      'soft-card': {
        style: 'raised',
        distance: 14,
        blur: 20,
        radius: 32,
        angle: 315,
      },
      'pressed-well': {
        style: 'inset',
        distance: 11,
        blur: 18,
        radius: 24,
        angle: 315,
      },
      'convex-pill': {
        style: 'convex',
        distance: 16,
        blur: 28,
        radius: 80,
        angle: 315,
      },
      'concave-dial': {
        style: 'concave',
        distance: 14,
        blur: 24,
        radius: 80,
        angle: 315,
      },
    };

    const STYLE_LABELS = {
      raised: 'Flat raised surface',
      convex: 'Convex domed surface',
      concave: 'Concave dished surface',
      inset: 'Inset pressed surface',
    };

    let copyInProgress = false;
    let copyResetTimer = 0;

    function setCopyStatus(message, state = 'success') {
      if (!copyStatus) return;
      copyStatus.textContent = message;
      copyStatus.dataset.state = state;
    }

    function readRange({ input, fallback }) {
      const value = input.valueAsNumber;
      const minimum = Number(input.min);
      const maximum = Number(input.max);
      const bounded = clamp(
        Number.isFinite(value) ? value : fallback,
        minimum,
        maximum,
      );
      const normalized = Math.round(bounded);
      input.value = String(normalized);

      const pct =
        ((normalized - minimum) / Math.max(maximum - minimum, 1)) * 100;
      input.style.setProperty('--range-pct', `${pct.toFixed(2)}%`);

      return normalized;
    }

    function getSelectedStyle() {
      const active = shapeRadios.find((radio) => radio.checked);
      return active && active.value in STYLE_LABELS ? active.value : 'raised';
    }

    function getSelectedTone() {
      const active = toneRadios.find((radio) => radio.checked);
      return active && active.value in TONES ? active.value : 'mist';
    }

    function syncPresetHighlight(current) {
      for (const button of presetButtons) {
        const preset = PRESETS[button.dataset.preset];
        const matches =
          Boolean(preset) &&
          preset.style === current.style &&
          preset.distance === current.distance &&
          preset.blur === current.blur &&
          preset.radius === current.radius &&
          preset.angle === current.angle;
        button.setAttribute('aria-pressed', String(matches));
      }
    }

    function renderSurface() {
      const [distance, blur, radius, angle] = rangeSettings.map((setting) => {
        const value = readRange(setting);
        const space = setting.unit === '°' ? '' : ' ';
        setting.output.value = `${value}${space}${setting.unit}`;
        setting.input.setAttribute(
          'aria-valuetext',
          setting.unit === '°' ? `${value} degrees` : `${value} pixels`,
        );
        return value;
      });

      const style = getSelectedStyle();
      const toneKey = getSelectedTone();
      const tone = TONES[toneKey];

      // Convert compass light angle (0° top, 90° right, 315° top-left) to vector.
      const radians = (angle * Math.PI) / 180;
      const lx = Math.sin(radians);
      const ly = -Math.cos(radians);

      // Dark shadow falls opposite light source; highlight sits toward light.
      const dx = Math.round(-lx * distance) || 0;
      const dy = Math.round(-ly * distance) || 0;
      const gradAngle = (angle + 180) % 360;

      stage.dataset.tone = toneKey;
      surface.dataset.surfaceStyle = style;
      surface.style.setProperty('--preview-dx', `${dx}px`);
      surface.style.setProperty('--preview-dy', `${dy}px`);
      surface.style.setProperty('--preview-blur', `${blur}px`);
      surface.style.setProperty('--preview-radius', `${radius}px`);
      surface.style.setProperty('--preview-grad-angle', `${gradAngle}deg`);

      if (lightStage) {
        lightStage.style.setProperty('--orbit-x', lx.toFixed(4));
        lightStage.style.setProperty('--orbit-y', ly.toFixed(4));
      }

      previewLabel.textContent = `${STYLE_LABELS[style]} · ${tone.name}`;

      syncPresetHighlight({ style, distance, blur, radius, angle });

      const insetPrefix = style === 'inset' ? 'inset ' : '';
      let backgroundLine = `  background: ${tone.bg};`;

      if (style === 'convex') {
        backgroundLine = `  background: linear-gradient(${gradAngle}deg, ${tone.convexLight}, ${tone.convexDark});`;
      } else if (style === 'concave') {
        backgroundLine = `  background: linear-gradient(${gradAngle}deg, ${tone.convexDark}, ${tone.convexLight});`;
      }

      generatedCode.textContent = [
        `/* Use on a matching ${tone.bg} background (${angle}° light). */`,
        '.soft-surface {',
        backgroundLine,
        `  border-radius: ${radius}px;`,
        '  box-shadow:',
        `    ${insetPrefix}${dx}px ${dy}px ${blur}px ${tone.dark},`,
        `    ${insetPrefix}${-dx}px ${-dy}px ${blur}px ${tone.light};`,
        '}',
      ].join('\n');

      setCopyStatus('');
    }

    function applyPreset(presetKey) {
      const preset = PRESETS[presetKey];
      if (!preset) return;

      for (const radio of shapeRadios) {
        radio.checked = radio.value === preset.style;
      }

      const [distanceSetting, blurSetting, radiusSetting, angleSetting] =
        rangeSettings;
      distanceSetting.input.value = String(preset.distance);
      blurSetting.input.value = String(preset.blur);
      radiusSetting.input.value = String(preset.radius);
      angleSetting.input.value = String(preset.angle);

      delete surface.dataset.dragging;
      renderSurface();
      syncGliders?.();
    }

    for (const button of presetButtons) {
      button.addEventListener('click', () => {
        applyPreset(button.dataset.preset);
      });
    }

    // Smooth zero-lag drag flag on range sliders.
    for (const { input } of rangeSettings) {
      input.addEventListener('pointerdown', () => {
        surface.dataset.dragging = 'true';
      });
      input.addEventListener('pointerup', () => {
        delete surface.dataset.dragging;
      });
      input.addEventListener('pointercancel', () => {
        delete surface.dataset.dragging;
      });
      input.addEventListener('change', () => {
        delete surface.dataset.dragging;
      });
    }

    // Interactive press-and-hold tactile test directly on preview surface.
    function setPressed(pressed) {
      surface.classList.toggle('is-pressed', pressed);
      if (surfaceHint) {
        surfaceHint.textContent = pressed ? 'Pressed · Inset' : 'Hold to press';
      }
    }

    surface.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      setPressed(true);
    });
    surface.addEventListener('pointerup', () => setPressed(false));
    surface.addEventListener('pointercancel', () => setPressed(false));
    surface.addEventListener('pointerleave', () => setPressed(false));
    surface.addEventListener('keydown', (event) => {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        setPressed(true);
      }
    });
    surface.addEventListener('keyup', (event) => {
      if (event.key === ' ' || event.key === 'Enter') {
        setPressed(false);
      }
    });
    surface.addEventListener('blur', () => setPressed(false));

    // Draggable + keyboard-accessible orbital light source handle.
    const angleInput = rangeSettings[3].input;
    if (lightStage && lightHandle && angleInput) {
      let orbiting = false;

      const updateAngleFromPointer = (clientX, clientY) => {
        const rect = lightStage.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const deg =
          (Math.round(
            (Math.atan2(clientX - cx, -(clientY - cy)) * 180) / Math.PI,
          ) +
            360) %
          360;
        angleInput.value = String(deg);
        renderSurface();
      };

      const startOrbiting = (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        orbiting = true;
        lightStage.dataset.orbiting = 'true';
        surface.dataset.dragging = 'true';
        lightStage.setPointerCapture?.(event.pointerId);
        updateAngleFromPointer(event.clientX, event.clientY);
      };

      lightStage.addEventListener('pointerdown', (event) => {
        if (event.target.closest('#playground-surface')) return;
        startOrbiting(event);
      });

      lightStage.addEventListener('pointermove', (event) => {
        if (!orbiting) return;
        updateAngleFromPointer(event.clientX, event.clientY);
      });

      const stopOrbiting = () => {
        if (!orbiting) return;
        orbiting = false;
        delete lightStage.dataset.orbiting;
        delete surface.dataset.dragging;
      };

      lightStage.addEventListener('pointerup', stopOrbiting);
      lightStage.addEventListener('pointercancel', stopOrbiting);

      lightHandle.addEventListener('keydown', (event) => {
        const step = event.shiftKey ? 5 : 15;
        let delta = 0;

        if (event.key === 'ArrowRight' || event.key === 'ArrowUp') delta = step;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown')
          delta = -step;

        if (!delta) return;

        event.preventDefault();
        const current = Number(angleInput.value) || 0;
        angleInput.value = String((current + delta + 360) % 360);
        renderSurface();
      });
    }

    function selectCodeForManualCopy() {
      const selection = window.getSelection();

      if (!selection) {
        setCopyStatus(
          'Automatic copying is unavailable. Select the CSS and copy it manually.',
          'error',
        );
        return;
      }

      generatedCode.parentElement.focus({ preventScroll: true });

      const range = document.createRange();
      range.selectNodeContents(generatedCode);
      selection.removeAllRanges();
      selection.addRange(range);

      setCopyStatus(
        "CSS selected. Press Ctrl+C or Command+C, or use your device's Copy action.",
        'error',
      );
    }

    async function copyCss() {
      if (copyInProgress) return;

      const snapshot = generatedCode.textContent;

      if (!window.isSecureContext || !navigator.clipboard?.writeText) {
        selectCodeForManualCopy();
        return;
      }

      copyInProgress = true;
      copyButton.setAttribute('aria-disabled', 'true');
      copyButton.setAttribute('aria-busy', 'true');
      setCopyStatus('Copying CSS…');

      try {
        await navigator.clipboard.writeText(snapshot);

        window.clearTimeout(copyResetTimer);
        copyButton.dataset.copied = 'true';
        if (copyLabel) copyLabel.textContent = 'Copied';

        setCopyStatus(
          snapshot === generatedCode.textContent
            ? 'CSS copied. Paste it into your stylesheet.'
            : 'Earlier settings copied. Copy again for your current settings.',
        );

        copyResetTimer = window.setTimeout(() => {
          delete copyButton.dataset.copied;
          if (copyLabel) copyLabel.textContent = 'Copy CSS';
        }, 1800);
      } catch {
        selectCodeForManualCopy();
      } finally {
        copyInProgress = false;
        copyButton.removeAttribute('aria-disabled');
        copyButton.removeAttribute('aria-busy');
      }
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
    });

    form.addEventListener('input', renderSurface);
    form.addEventListener('change', () => {
      renderSurface();
      syncGliders?.();
    });

    form.addEventListener('reset', (event) => {
      event.preventDefault();

      for (const { input } of rangeSettings) {
        input.value = input.defaultValue;
      }
      for (const radio of shapeRadios) {
        radio.checked = radio.defaultChecked;
      }
      for (const radio of toneRadios) {
        radio.checked = radio.defaultChecked;
      }

      delete surface.dataset.dragging;
      renderSurface();
      syncGliders?.();
    });

    renderSurface();

    controls.disabled = false;

    if (notice) {
      notice.hidden = true;
    }

    form.removeAttribute('aria-describedby');

    if (copyButton && copyStatus) {
      copyButton.addEventListener('click', copyCss);
      copyButton.hidden = false;
    }

    form.setAttribute('data-playground-ready', '');
  }

  /* ==========================================================================
     Smooth Animated FAQ Accordions (<details>)
     ========================================================================== */

  function initializeAccordions() {
    const items = Array.from(document.querySelectorAll('.faq-item'));

    if (!items.length || typeof HTMLElement.prototype.animate !== 'function') {
      return;
    }

    for (const details of items) {
      const summary = details.querySelector('summary');
      const answer = details.querySelector('.faq-answer');
      if (!summary || !answer) continue;

      let animation = null;
      let isClosing = false;
      let isExpanding = false;

      const finish = (open) => {
        details.open = open;
        animation = null;
        isClosing = false;
        isExpanding = false;
        details.style.overflow = '';
      };

      const close = () => {
        isClosing = true;
        const startHeight = details.offsetHeight;
        const borderY = details.offsetHeight - details.clientHeight;
        const endHeight = summary.offsetHeight + borderY;

        animation?.cancel();
        details.style.overflow = 'hidden';

        animation = details.animate(
          { height: [`${startHeight}px`, `${endHeight}px`] },
          { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );

        animation.onfinish = () => finish(false);
        animation.oncancel = () => {
          isClosing = false;
        };
      };

      const expand = () => {
        isExpanding = true;
        const startHeight = details.offsetHeight;

        animation?.cancel();
        details.open = true;
        const endHeight = details.offsetHeight;
        details.style.overflow = 'hidden';

        animation = details.animate(
          { height: [`${startHeight}px`, `${endHeight}px`] },
          { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );

        animation.onfinish = () => finish(true);
        animation.oncancel = () => {
          isExpanding = false;
        };
      };

      summary.addEventListener('click', (event) => {
        if (prefersReducedMotion()) return;

        event.preventDefault();

        if (isClosing || !details.open) {
          expand();
        } else if (isExpanding || details.open) {
          close();
        }
      });
    }
  }

  /* ==========================================================================
     Bootstrap
     ========================================================================== */

  function initialize() {
    const { updateNavIndicator } = initializeNavigation();
    const syncGliders = initializeSegmentGliders();
    initializeScrollChoreography(updateNavIndicator);
    initializeScrollReveal();
    initializeHeroSurface();
    initializeComponentDemos();
    initializePlayground(syncGliders);
    initializeAccordions();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, {
      once: true,
    });
  } else {
    initialize();
  }
})();
