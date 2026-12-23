document.addEventListener('DOMContentLoaded', () => {
  const PAGE_WIDTH = 432;
  const PAGE_HEIGHT = 768;
  const TOTAL_PAGES = document.querySelectorAll('#book .page').length;
  const WISHES_LIMIT = 8;
  // Tempel Web App URL dari Google Apps Script di sini setelah deploy:
  const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxuwvb03uCSmeWmbw8P52xb5XVKRkZNLO-jv5OmuHgY4fqG3nHjy7As55P1Janb4ma_1g/exec';
  const BASE_PATH = detectBasePath();
  let mapsUrl = '';
  let mapsUrl2 = '';
  let coupleShort = 'Kiki & Ridwan';

  const appPath = (path) => `${BASE_PATH}${path.startsWith('/') ? path : `/${path}`}`;
  const isMobile = () => window.innerWidth <= 640;
  const mobilePerformanceMode = isMobile();
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const book = document.getElementById('book');
  const scene = document.querySelector('.scene');
  const wrapper = document.querySelector('.book-wrapper');
  const controls = document.querySelector('.controls');
  const counter = document.getElementById('page-counter');
  const previousButton = document.getElementById('btn-prev');
  const nextButton = document.getElementById('btn-next');
  const turnSound = document.getElementById('turn-sound');
  const backgroundSong = document.getElementById('background-song');
  const musicButton = document.getElementById('btn-music');
  const pageVideos = [...document.querySelectorAll('.page-video video')];
  let resumeMusicAfterVideo = false;
  let backgroundMusicAvailable = Boolean(backgroundSong.getAttribute('src'));
  let backgroundMusicStarted = false;
  let musicWanted = false;
  let musicMutedByUser = false;
  let programmaticTurn = false;
  let programmaticTurnTimer = null;
  let turnSoundStarted = false;

  const urlParams = new URLSearchParams(window.location.search);
  const requestedPage = parseInt(urlParams.get('p') || urlParams.get('page') || '0', 10);
  const startPage = Number.isInteger(requestedPage) && requestedPage >= 0 && requestedPage <= TOTAL_PAGES - 1 ? requestedPage : 0;

  const pageFlip = new St.PageFlip(book, {
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    size: 'fixed',
    showCover: true,
    usePortrait: true,
    startPage,
    mobileScrollSupport: false,
    flippingTime: prefersReducedMotion ? 120 : 700,
    useMouseEvents: true,
    swipeDistance: 30,
    clickEventForward: true,
    disableFlipByClick: true,
    drawShadow: !mobilePerformanceMode,
    maxShadowOpacity: .28,
    showPageCorners: !mobilePerformanceMode,
  });

  pageFlip.loadFromHTML(document.querySelectorAll('#book .page'));
  const pageFlipRenderGuard = installPageFlipRenderGuard();
  turnSound.volume = .65;
  backgroundSong.volume = .70;

  function installPageFlipRenderGuard() {
    const render = pageFlip.getRender();
    const diagnostics = {
      renderedFrames: 0,
      skippedIdleFrames: 0,
      mobilePerformanceMode,
      shadowEnabled: pageFlip.getSettings().drawShadow,
      pageCornersEnabled: pageFlip.getSettings().showPageCorners,
      guardInstalled: false,
      renderMethods: render ? Object.getOwnPropertyNames(Object.getPrototypeOf(render)) : [],
    };
    let drawRequested = true;
    window.__pageFlipPerformance = diagnostics;
    book.dataset.pageFlipShadow = String(diagnostics.shadowEnabled);
    book.dataset.pageFlipCorners = String(diagnostics.pageCornersEnabled);
    book.dataset.pageFlipRenderMethods = diagnostics.renderMethods.join(',');

    if (!render || typeof render.drawFrame !== 'function') {
      book.dataset.pageFlipGuard = 'unavailable';
      return { requestDraw() {}, diagnostics };
    }

    const drawFrame = render.drawFrame.bind(render);
    render.drawFrame = () => {
      const animationActive = pageFlip.getState() !== 'read';
      if (!animationActive && !drawRequested) {
        diagnostics.skippedIdleFrames += 1;
        if (diagnostics.skippedIdleFrames === 10) book.dataset.pageFlipIdleGuard = 'active';
        return;
      }

      drawRequested = false;
      diagnostics.renderedFrames += 1;
      drawFrame();
    };

    diagnostics.guardInstalled = true;
    book.dataset.pageFlipGuard = 'active';
    return {
      requestDraw() { drawRequested = true; },
      diagnostics,
    };
  }

  function detectBasePath() {
    const path = window.location.pathname;
    if (path === '/' || path === '/index.html') return '';
    return path.replace(/\/(?:index\.html)?$/, '');
  }

  function currentPageIndex() {
    return pageFlip.getCurrentPageIndex();
  }

  function lastNavigablePageIndex() {
    return isMobile() || TOTAL_PAGES % 2 === 0 ? TOTAL_PAGES - 1 : Math.max(0, TOTAL_PAGES - 2);
  }

  function updateCounter() {
    const index = currentPageIndex();
    if (isMobile() || index === 0 || index === TOTAL_PAGES - 1) {
      counter.textContent = `${index + 1} / ${TOTAL_PAGES}`;
    } else {
      const left = index + 1;
      const right = Math.min(index + 2, TOTAL_PAGES);
      counter.textContent = left === right ? `${left} / ${TOTAL_PAGES}` : `${left}–${right} / ${TOTAL_PAGES}`;
    }
    previousButton.disabled = programmaticTurn || index === 0;
    nextButton.disabled = programmaticTurn || index >= lastNavigablePageIndex();
  }

  function scaleBook() {
    const visibleWidth = isMobile() ? PAGE_WIDTH : PAGE_WIDTH * 2;
    const availableWidth = window.innerWidth - (isMobile() ? 4 : 20);
    const viewportHeight = window.visualViewport?.height || window.innerHeight;
    let availableHeight = viewportHeight - 84;

    if (isMobile()) {
      const sceneStyle = getComputedStyle(scene);
      const sceneVerticalPadding = parseFloat(sceneStyle.paddingTop) + parseFloat(sceneStyle.paddingBottom);
      const sceneGap = parseFloat(sceneStyle.rowGap) || 0;
      availableHeight = viewportHeight - sceneVerticalPadding - controls.offsetHeight - sceneGap;
    }

    const scale = Math.min(availableWidth / visibleWidth, availableHeight / PAGE_HEIGHT, isMobile() ? 1.15 : 1);
    const index = currentPageIndex();
    const coverOffset = !isMobile() && index === 0
      ? -PAGE_WIDTH / 2
      : !isMobile() && TOTAL_PAGES % 2 === 0 && index === TOTAL_PAGES - 1
        ? PAGE_WIDTH / 2
        : 0;

    wrapper.style.transform = `translateX(${coverOffset * scale}px) scale(${scale})`;
    wrapper.style.marginBottom = `${PAGE_HEIGHT * scale - PAGE_HEIGHT}px`;
  }

  function updateBookView() {
    updateCounter();
    scaleBook();
    syncPageVideos();
  }

  function syncPageVideos() {
    const index = currentPageIndex();
    const pages = [...book.querySelectorAll('.page')];
    pageVideos.forEach((video) => {
      const videoIndex = pages.indexOf(video.closest('.page'));
      const visible = videoIndex === index || (!isMobile() && index !== 0 && videoIndex === index + 1);
      if (!visible) video.pause();
    });
  }

  function restoreMusicAfterVideo() {
    if (!resumeMusicAfterVideo || pageVideos.some((video) => !video.paused)) return;
    resumeMusicAfterVideo = false;
    if (document.hidden) {
      pendingMusicResume = true;
      return;
    }
    tryResumeMusic();
  }

  function setupVideo(video) {
    const frame = video.closest('.video-frame');
    const playButton = frame.querySelector('.video-play');
    const status = frame.querySelector('.video-status');
    const videoSource = new URL(video.dataset.src, document.baseURI).href;
    const player = videojs(video, {
      controls: true,
      autoplay: false,
      preload: 'none',
      playsinline: true,
      fluid: false,
      fill: true,
      bigPlayButton: false,
      language: 'id',
      inactivityTimeout: 2000,
      controlBar: {
        pictureInPictureToggle: false,
        volumePanel: { inline: false },
      },
      html5: { nativeControlsForTouch: false },
    });
    frame.classList.add('has-videojs');
    // Block gesture starts from reaching PageFlip. Let move/end events reach
    // Video.js document handlers so dragging the seek/volume sliders finishes.
    ['pointerdown', 'mousedown', 'touchstart', 'click', 'dblclick', 'keydown'].forEach((type) => {
      frame.addEventListener(type, (event) => event.stopPropagation());
    });
    playButton.addEventListener('click', async () => {
      status.hidden = true;
      playButton.hidden = true;
      if (!player.currentSrc() || player.error()) {
        player.error(null);
        player.src({ src: videoSource, type: 'video/mp4' });
      }
      try {
        await player.play();
      } catch (_) {
        playButton.hidden = false;
        status.textContent = 'Video belum dapat diputar. Ketuk untuk mencoba lagi.';
        status.hidden = false;
        restoreMusicAfterVideo();
      }
    });
    video.addEventListener('play', () => {
      resumeMusicAfterVideo = resumeMusicAfterVideo || !backgroundSong.paused;
      pageVideos.forEach((otherVideo) => {
        if (otherVideo !== video && !otherVideo.paused) otherVideo.pause();
      });
      backgroundSong.pause();
      updateMusicButton();
      playButton.hidden = true;
      status.hidden = true;
      if (document.hidden) video.pause();
      else syncPageVideos();
    });
    video.addEventListener('pause', restoreMusicAfterVideo);
    video.addEventListener('ended', restoreMusicAfterVideo);
    player.on('error', () => {
      status.textContent = 'Video gagal dimuat. Silakan coba lagi.';
      status.hidden = false;
      playButton.hidden = false;
      player.pause();
      restoreMusicAfterVideo();
    });
  }

  function decodePageAssets(pageIndex) {
    const page = document.querySelectorAll('#book .page')[pageIndex];
    if (!page) return;
    page.querySelectorAll('img').forEach((image) => {
      if (image.decode) image.decode().catch(() => {});
    });
  }

  function prepareNearbyPages(pageIndex = currentPageIndex()) {
    decodePageAssets(pageIndex);
    decodePageAssets(pageIndex + 1);
    decodePageAssets(pageIndex - 1);
  }

  function playTurnSound() {
    turnSound.currentTime = 0;
    turnSound.play().catch(() => {});
  }

  async function loadSiteConfiguration() {
    try {
      const response = await fetch(appPath('/api/config'));
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (typeof data.mapsUrl === 'string') mapsUrl = data.mapsUrl;
      if (typeof data.mapsUrl2 === 'string') mapsUrl2 = data.mapsUrl2;
      if (typeof data.coupleShort === 'string' && data.coupleShort !== '') coupleShort = data.coupleShort;
      backgroundMusicAvailable = Boolean(data.backgroundMusicAvailable) && typeof data.audioFile === 'string' && data.audioFile !== '';
      if (backgroundMusicAvailable) {
        const nextAudioSrc = appPath(`/assets/audio/${data.audioFile}`);
        const currentAudioSrc = backgroundSong.getAttribute('src') || '';
        if (currentAudioSrc !== nextAudioSrc && !currentAudioSrc.endsWith(`/assets/audio/${data.audioFile}`)) {
          backgroundSong.src = nextAudioSrc;
        }
        musicButton.disabled = false;
        updateMusicButton();
        if (musicWanted && !musicMutedByUser) startBackgroundMusic();
      }
    } catch (_) {
      backgroundMusicAvailable = Boolean(backgroundSong.getAttribute('src'));
      if (backgroundMusicAvailable) {
        musicButton.disabled = false;
        updateMusicButton();
      }
    }
  }

  function updateMusicButton() {
    const playing = !backgroundSong.paused;
    musicButton.classList.toggle('is-playing', playing);
    musicButton.textContent = playing ? 'Ⅱ' : '♪';
    musicButton.setAttribute('aria-label', playing ? 'Jeda musik' : 'Putar musik');
    musicButton.title = playing ? 'Jeda musik' : 'Putar musik';
  }

  function startBackgroundMusic() {
    if (musicMutedByUser) return;
    musicWanted = true;
    backgroundMusicStarted = true;
    if (!backgroundMusicAvailable || !backgroundSong.paused
      || pageVideos.some((video) => !video.paused) || document.hidden) return;
    backgroundSong.play().then(updateMusicButton).catch(() => {
      pendingMusicResume = true;
    });
  }

  function animatePageTurn(direction) {
    if (programmaticTurn) return;
    const indexBeforeTurn = currentPageIndex();
    const canTurn = direction === 'previous' ? indexBeforeTurn > 0 : indexBeforeTurn < lastNavigablePageIndex();
    if (!canTurn) return;

    programmaticTurn = true;
    updateCounter();
    const settings = pageFlip.getSettings();
    prepareNearbyPages(direction === 'previous' ? indexBeforeTurn - 1 : indexBeforeTurn + 1);

    try {
      if (direction === 'previous') {
        const rect = pageFlip.getBoundsRect();
        pageFlip.getFlipController().flip({ x: rect.left + 10, y: 1 });
      } else {
        pageFlip.flipNext('top');
      }
    } catch (_) {
      if (direction === 'previous') pageFlip.turnToPrevPage();
      else pageFlip.turnToNextPage();
      completeProgrammaticTurn();
      pageFlipRenderGuard.requestDraw();
      updateBookView();
      return;
    }

    clearTimeout(programmaticTurnTimer);
    programmaticTurnTimer = window.setTimeout(() => {
      try {
        if (pageFlip.getState() !== 'read') pageFlip.getRender().finishAnimation();
        if (currentPageIndex() === indexBeforeTurn) {
          if (direction === 'previous') pageFlip.turnToPrevPage();
          else pageFlip.turnToNextPage();
        }
      } finally {
        completeProgrammaticTurn();
        pageFlipRenderGuard.requestDraw();
        updateBookView();
      }
    }, settings.flippingTime * 2 + 250);
  }

  function completeProgrammaticTurn() {
    clearTimeout(programmaticTurnTimer);
    programmaticTurnTimer = null;
    programmaticTurn = false;
  }

  previousButton.addEventListener('click', () => animatePageTurn('previous'));

  nextButton.addEventListener('click', () => {
    if (!musicMutedByUser && !backgroundMusicStarted) {
      startBackgroundMusic();
    }
    animatePageTurn('next');
  });

  musicButton.disabled = !backgroundMusicAvailable;
  if (backgroundMusicAvailable) updateMusicButton();
  backgroundSong.addEventListener('play', updateMusicButton);
  backgroundSong.addEventListener('pause', updateMusicButton);
  musicButton.addEventListener('click', () => {
    if (!backgroundMusicAvailable) return;
    if (pageVideos.some((video) => !video.paused)) {
      resumeMusicAfterVideo = false;
      pageVideos.forEach((video) => video.pause());
    }
    if (backgroundSong.paused) {
      musicMutedByUser = false;
      musicWanted = true;
      backgroundMusicStarted = true;
      backgroundSong.play().then(updateMusicButton).catch(() => showToast('Musik belum dapat diputar.'));
    } else {
      musicMutedByUser = true;
      musicWanted = false;
      pendingMusicResume = false;
      backgroundSong.pause();
      updateMusicButton();
    }
  });

  pageFlip.on('flip', ({ data: pageIndex }) => {
    pageFlipRenderGuard.requestDraw();
    prepareNearbyPages(pageIndex);
    updateBookView();
  });
  pageFlip.on('changeState', ({ data: state }) => {
    pageFlipRenderGuard.requestDraw();
    if ((state === 'user_fold' || state === 'flipping') && !turnSoundStarted) {
      turnSoundStarted = true;
      playTurnSound();
    }
    if (state === 'read') {
      turnSoundStarted = false;
      completeProgrammaticTurn();
    }
    updateBookView();
  });
  function handleViewportResize() {
    pageFlipRenderGuard.requestDraw();
    updateBookView();
  }

  window.addEventListener('resize', handleViewportResize);
  window.visualViewport?.addEventListener('resize', handleViewportResize);
  let pendingMusicResume = false;

  function tryResumeMusic() {
    if (musicMutedByUser || !musicWanted || !backgroundMusicAvailable || !backgroundMusicStarted || !backgroundSong.paused
      || pageVideos.some((video) => !video.paused) || document.hidden) return;
    backgroundSong.play().then(updateMusicButton).catch(() => {
      pendingMusicResume = true;
      updateMusicButton();
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pageVideos.forEach((video) => video.pause());
    } else {
      pageFlipRenderGuard.requestDraw();
      tryResumeMusic();
    }
  });

  window.addEventListener('focus', tryResumeMusic);
  window.addEventListener('resume', tryResumeMusic);
  window.addEventListener('pageshow', () => {
    pageFlipRenderGuard.requestDraw();
    tryResumeMusic();
  });

  document.addEventListener('pointerdown', () => {
    if (!pendingMusicResume) return;
    pendingMusicResume = false;
    tryResumeMusic();
  }, { passive: true });

  pageVideos.forEach(setupVideo);
  updateBookView();
  prepareNearbyPages();
  loadSiteConfiguration();

  function extractInvitedGuest(search) {
    const match = search.match(/(?:^|[?&])(?:to|address)=([\s\S]*)/i);
    if (match) {
      let raw = match[1];
      const nextParamIndex = raw.search(/&[a-zA-Z][a-zA-Z0-9_-]*=/);
      if (nextParamIndex !== -1) {
        raw = raw.slice(0, nextParamIndex);
      }
      const plusToSpace = raw.replace(/\+/g, ' ');
      try {
        return decodeURIComponent(plusToSpace).replace(/\s+/g, ' ').trim();
      } catch (_) {
        return plusToSpace.replace(/\s+/g, ' ').trim();
      }
    }
    const params = new URLSearchParams(search);
    return (params.get('to') || params.get('address') || '').replace(/\s+/g, ' ').trim();
  }

  const invitedGuest = extractInvitedGuest(window.location.search);
  if (invitedGuest) {
    const guestName = document.getElementById('guest-name-target');
    if (guestName) {
      guestName.textContent = invitedGuest;
      guestName.style.fontSize = invitedGuest.length > 55
        ? '15px'
        : invitedGuest.length > 32
          ? '18px'
          : invitedGuest.length > 22
            ? '20px'
            : '23px';
    }
  }

  function trackGuestVisit(guestName) {
    const endpoint = GOOGLE_SCRIPT_URL.trim();
    if (!endpoint) return;
    const visitorName = guestName || 'Tamu Undangan';
    const sessionKey = `undangan_visit_logged:${visitorName.toLowerCase()}`;
    try {
      if (window.sessionStorage.getItem(sessionKey)) return;
      window.sessionStorage.setItem(sessionKey, '1');
    } catch (_) {}

    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'visit', name: visitorName }),
      keepalive: true,
    }).catch(() => {});
  }

  trackGuestVisit(invitedGuest);

  document.addEventListener('click', (event) => {
    const igTarget = event.target.closest('.page-ig-btn');
    if (igTarget) {
      event.stopPropagation();
      tryResumeMusic();
      return;
    }

    const mapsTarget = event.target.closest('[data-map]');
    if (mapsTarget) {
      event.stopPropagation();
      const targetUrl = mapsTarget.dataset.mapUrl
        || (mapsTarget.dataset.map === 'reception2' ? (mapsUrl2 || mapsUrl) : mapsUrl);
      if (targetUrl !== '') {
        tryResumeMusic();
        window.open(targetUrl, '_blank', 'noopener,noreferrer');
      }
      else showToast('Tautan lokasi belum tersedia.');
    }

    const accountTarget = event.target.closest('[data-copy-account]');
    if (accountTarget) {
      event.stopPropagation();
      copyText(accountTarget.dataset.copyAccount, accountTarget.dataset.copyMessage);
    }
  });

  async function copyText(value, message) {
    try {
      await navigator.clipboard.writeText(value);
    } catch (_) {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
      document.body.append(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    showToast(message || 'Nomor rekening berhasil disalin.');
  }

  let toastTimer;
  function showToast(message) {
    const toast = document.getElementById('toast');
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add('show');
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
  }

  setupGallery();
  setupRsvpAndWishes();
  setupGift();

  function setupGift() {
    const modal = document.getElementById('gift-modal');
    if (!modal) return;
    const trigger = document.getElementById('btn-gift');
    const panel = modal.querySelector('.modal-panel');

    function open() {
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
      panel.scrollTop = 0;
      modal.querySelector('[data-close-gift]').focus({ preventScroll: true });
    }
    function close() {
      modal.hidden = true;
      document.body.style.overflow = '';
      trigger?.focus({ preventScroll: true });
    }
    if (trigger) {
      trigger.addEventListener('click', (event) => { event.stopPropagation(); open(); });
    }
    modal.querySelector('[data-close-gift]').addEventListener('click', close);
    modal.addEventListener('click', (event) => { if (event.target === modal) close(); });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !modal.hidden) close();
    });
  }

  function setupGallery() {
    const items = [...document.querySelectorAll('[data-gallery-index]')];
    const modal = document.getElementById('gallery-modal');
    const image = document.getElementById('lightbox-image');
    const caption = document.getElementById('lightbox-caption');
    const figure = modal.querySelector('figure');
    let activeIndex = 0;
    let renderToken = 0;
    let touchStartX = 0;

    const normalizeIndex = (index) => (index + items.length) % items.length;
    const sourceAt = (index) => appPath(`/${items[index].dataset.galleryFull}`);

    function preload(index) {
      const preloadImage = new Image();
      preloadImage.src = sourceAt(normalizeIndex(index));
    }

    async function render() {
      const index = activeIndex;
      const token = ++renderToken;
      figure.classList.add('is-loading');
      image.src = sourceAt(index);
      image.alt = `Desain galeri, bingkai ${index + 1}`;
      caption.textContent = `${index + 1} / ${items.length}`;

      try {
        if (image.decode) await image.decode();
      } catch (_) {
        if (token === renderToken) caption.textContent = 'Foto gagal dimuat. Silakan coba lagi.';
      } finally {
        if (token === renderToken) figure.classList.remove('is-loading');
      }

      preload(index - 1);
      preload(index + 1);
    }

    function open(index) {
      activeIndex = normalizeIndex(index);
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
      render();
      modal.querySelector('[data-close-gallery]').focus();
    }

    function close() {
      renderToken += 1;
      modal.hidden = true;
      figure.classList.remove('is-loading');
      document.body.style.overflow = '';
    }

    function showRelative(offset) {
      activeIndex = normalizeIndex(activeIndex + offset);
      render();
    }

    items.forEach((button, index) => {
      ['mousedown', 'touchstart', 'pointerdown'].forEach((evt) => {
        button.addEventListener(evt, (e) => e.stopPropagation(), { passive: true });
      });
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        open(index);
      });
    });

    modal.querySelector('[data-close-gallery]').addEventListener('click', close);
    modal.querySelector('[data-gallery-prev]').addEventListener('click', () => showRelative(-1));
    modal.querySelector('[data-gallery-next]').addEventListener('click', () => showRelative(1));
    modal.addEventListener('click', (event) => { if (event.target === modal) close(); });
    modal.addEventListener('touchstart', (event) => { touchStartX = event.changedTouches[0].clientX; }, { passive: true });
    modal.addEventListener('touchend', (event) => {
      const distance = event.changedTouches[0].clientX - touchStartX;
      if (Math.abs(distance) >= 45) showRelative(distance > 0 ? -1 : 1);
    }, { passive: true });

    document.addEventListener('keydown', (event) => {
      if (modal.hidden) return;
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowLeft') showRelative(-1);
      if (event.key === 'ArrowRight') showRelative(1);
    });
  }

  function setupRsvpAndWishes() {
    const modal = document.getElementById('rsvp-modal');
    if (!modal) return;
    const panel = modal.querySelector('.modal-panel');
    const trigger = document.getElementById('btn-rsvp-wishes');
    const tabRsvp = document.getElementById('tab-rsvp');
    const tabWishes = document.getElementById('tab-wishes');
    const panelRsvp = document.getElementById('panel-rsvp');
    const panelWishes = document.getElementById('panel-wishes');

    const rsvpForm = document.getElementById('rsvp-form');
    const rsvpNameInput = document.getElementById('rsvp-name');
    const guestCountField = document.getElementById('guest-count-field');
    const guestCount = document.getElementById('guest-count');
    const rsvpFormMessage = document.getElementById('rsvp-form-message');

    const wishForm = document.getElementById('wish-form');
    const wishNameInput = document.getElementById('wish-name');
    const wishMessageInput = document.getElementById('wish-message');
    const wishFormMessage = document.getElementById('wish-form-message');
    const wishesContainer = document.getElementById('wishes-container');
    const loadMoreButton = document.getElementById('btn-load-more');
    const pageWishesCard = document.querySelector('.wishes-wall-card');
    const pageWishesContainer = document.getElementById('page-wishes-container');
    const pageWishesCount = document.getElementById('page-wishes-count');
    const pageLoadMoreButton = document.getElementById('btn-page-load-more');
    const pageWriteWishButton = document.getElementById('btn-page-write-wish');
    const defaultGuestName = invitedGuest ? invitedGuest.slice(0, 100) : '';
    let wishesOffset = 0;
    let pageWishesOffset = 0;

    rsvpNameInput.value = defaultGuestName;
    wishNameInput.value = defaultGuestName;

    function resetFeedback(element) {
      element.textContent = '';
      element.classList.remove('error');
    }

    function selectTab(tabName) {
      const isWishes = tabName === 'wishes';
      tabRsvp.classList.toggle('is-active', !isWishes);
      tabWishes.classList.toggle('is-active', isWishes);
      tabRsvp.setAttribute('aria-selected', String(!isWishes));
      tabWishes.setAttribute('aria-selected', String(isWishes));
      panelRsvp.hidden = isWishes;
      panelWishes.hidden = !isWishes;
      panel.scrollTop = 0;
      if (isWishes) {
        loadWishes(false);
        (wishNameInput.value.trim() ? wishMessageInput : wishNameInput).focus({ preventScroll: true });
      } else {
        rsvpNameInput.focus({ preventScroll: true });
      }
    }

    function open(initialTab = 'rsvp') {
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
      if (!rsvpNameInput.value.trim()) rsvpNameInput.value = defaultGuestName;
      if (!wishNameInput.value.trim()) wishNameInput.value = defaultGuestName;
      resetFeedback(rsvpFormMessage);
      resetFeedback(wishFormMessage);
      selectTab(initialTab);
    }

    function close() {
      modal.hidden = true;
      document.body.style.overflow = '';
      trigger?.focus({ preventScroll: true });
    }

    if (trigger) {
      trigger.addEventListener('click', (event) => {
        event.stopPropagation();
        open('rsvp');
      });
    }
    tabRsvp.addEventListener('click', () => selectTab('rsvp'));
    tabWishes.addEventListener('click', () => selectTab('wishes'));
    modal.querySelector('[data-close-modal]').addEventListener('click', close);
    modal.addEventListener('click', (event) => { if (event.target === modal) close(); });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !modal.hidden) close();
    });

    async function postToGoogleSheet(payload, fallbackError) {
      const endpoint = GOOGLE_SCRIPT_URL.trim();
      if (!endpoint) throw new Error('URL Google Spreadsheet belum dipasang di js/app.js.');
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok || data.ok === false) throw new Error(data.error || fallbackError);
      return data;
    }

    rsvpForm.addEventListener('change', (event) => {
      if (event.target.name !== 'attendance') return;
      const attending = event.target.value === 'attending';
      guestCountField.hidden = !attending;
      guestCount.disabled = !attending;
    });

    rsvpForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      resetFeedback(rsvpFormMessage);
      if (!rsvpForm.reportValidity()) return;

      const guestName = rsvpNameInput.value.trim();
      const attendance = new FormData(rsvpForm).get('attendance');
      const payload = {
        action: 'rsvp',
        name: guestName,
        attendance,
        guestCount: attendance === 'attending' ? Number(guestCount.value) : 0,
        message: '',
      };
      const submitButton = rsvpForm.querySelector('[type="submit"]');
      submitButton.disabled = true;
      submitButton.textContent = 'Mengirim…';

      try {
        await postToGoogleSheet(payload, 'Gagal mengirim RSVP.');
        rsvpFormMessage.textContent = 'Terima kasih, konfirmasi kehadiran Anda sudah tersimpan.';
        rsvpForm.reset();
        rsvpNameInput.value = defaultGuestName;
        guestCountField.hidden = true;
        guestCount.disabled = true;
        if (!wishNameInput.value.trim()) wishNameInput.value = guestName || defaultGuestName;
      } catch (error) {
        rsvpFormMessage.textContent = error.message;
        rsvpFormMessage.classList.add('error');
      } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'Kirim RSVP';
      }
    });

    wishForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      resetFeedback(wishFormMessage);
      if (!wishForm.reportValidity()) return;

      const submitButton = wishForm.querySelector('[type="submit"]');
      submitButton.disabled = true;
      submitButton.textContent = 'Mengirim…';

      try {
        await postToGoogleSheet({
          action: 'wish',
          name: wishNameInput.value.trim(),
          message: wishMessageInput.value.trim(),
        }, 'Gagal mengirim ucapan.');
        wishFormMessage.textContent = 'Terima kasih, doa dan ucapan Anda sudah tersimpan.';
        wishForm.reset();
        wishNameInput.value = defaultGuestName;
        loadWishes(false);
        loadPageWishes(false);
      } catch (error) {
        wishFormMessage.textContent = error.message;
        wishFormMessage.classList.add('error');
      } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'Kirim Ucapan';
      }
    });

    if (pageWishesCard) {
      ['pointerdown', 'mousedown', 'click', 'dblclick'].forEach((type) => {
        pageWishesCard.addEventListener(type, (event) => event.stopPropagation());
      });
      ['touchstart', 'touchmove', 'wheel'].forEach((type) => {
        pageWishesCard.addEventListener(type, (event) => event.stopPropagation(), { passive: true });
      });
    }

    if (pageWriteWishButton) {
      pageWriteWishButton.addEventListener('click', (event) => {
        event.stopPropagation();
        open('wishes');
      });
    }

    loadMoreButton.addEventListener('click', () => {
      wishesOffset += WISHES_LIMIT;
      loadWishes(true);
    });

    if (pageLoadMoreButton) {
      pageLoadMoreButton.addEventListener('click', () => {
        pageWishesOffset += WISHES_LIMIT;
        loadPageWishes(true);
      });
    }

    async function fetchWishes(offset) {
      const endpoint = GOOGLE_SCRIPT_URL.trim();
      if (!endpoint) return null;
      const separator = endpoint.includes('?') ? '&' : '?';
      const response = await fetch(`${endpoint}${separator}action=wishes&limit=${WISHES_LIMIT}&offset=${offset}`);
      const data = await response.json();
      if (!response.ok || data.ok === false) throw new Error();
      return data;
    }

    async function renderWishesInto({ container, baseClass, loadMoreBtn, countEl, offset, append }) {
      if (!container) return;
      if (!GOOGLE_SCRIPT_URL.trim()) {
        container.textContent = 'Ucapan belum terhubung ke Google Spreadsheet.';
        container.className = `${baseClass} empty-state`;
        if (loadMoreBtn) loadMoreBtn.hidden = true;
        return;
      }
      try {
        const data = await fetchWishes(offset);
        container.className = baseClass;
        if (!append) container.replaceChildren();
        if (!data.data.length && !append) {
          const empty = document.createElement('p');
          empty.className = 'empty-state';
          empty.textContent = 'Belum ada ucapan. Jadilah yang pertama.';
          container.append(empty);
        } else {
          data.data.forEach((wish) => container.append(createWishElement(wish)));
        }
        if (countEl) {
          countEl.textContent = data.total > 0
            ? `${data.total} doa & ucapan untuk Kiki & Ridwan`
            : 'Ucapan hangat untuk Kiki & Ridwan';
        }
        if (loadMoreBtn) {
          loadMoreBtn.hidden = offset + data.data.length >= data.total;
        }
      } catch (_) {
        if (!append) {
          container.textContent = 'Ucapan belum dapat dimuat.';
          container.className = `${baseClass} empty-state`;
        }
        if (loadMoreBtn) loadMoreBtn.hidden = true;
      }
    }

    function loadWishes(append) {
      if (!append) wishesOffset = 0;
      return renderWishesInto({
        container: wishesContainer,
        baseClass: 'wishes-list',
        loadMoreBtn: loadMoreButton,
        offset: wishesOffset,
        append,
      });
    }

    function loadPageWishes(append) {
      if (!append) pageWishesOffset = 0;
      return renderWishesInto({
        container: pageWishesContainer,
        baseClass: 'wishes-wall-list',
        loadMoreBtn: pageLoadMoreButton,
        countEl: pageWishesCount,
        offset: pageWishesOffset,
        append,
      });
    }

    loadPageWishes(false);

    function createWishElement(wish) {
      const article = document.createElement('article');
      article.className = 'wish-item';
      const name = document.createElement('strong');
      const message = document.createElement('p');
      const date = document.createElement('time');
      name.textContent = wish.name;
      message.textContent = wish.message;
      const rawDate = String(wish.created_at || '');
      const parsedDate = rawDate.includes('T')
        ? new Date(rawDate)
        : new Date(`${rawDate.replace(' ', 'T')}Z`);
      if (!Number.isNaN(parsedDate.getTime())) {
        date.dateTime = parsedDate.toISOString();
        date.textContent = parsedDate.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
      }
      article.append(name, message, date);
      return article;
    }
  }
});
