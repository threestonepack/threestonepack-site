(function () {
  function setupFacilities(section) {
    var tabs = section.querySelectorAll('[data-facility-tab]');
    var images = section.querySelectorAll('[data-facility-image]');
    var track = section.querySelector('[data-facility-track]');
    var timerId = null;
    var activeIndex = 0;
    var delay = 4200;

    if (!track || !tabs.length || tabs.length !== images.length) {
      return;
    }

    function setActive(index) {
      if (index < 0) {
        index = tabs.length - 1;
      }

      if (index >= tabs.length) {
        index = 0;
      }

      activeIndex = index;

      for (var itemIndex = 0; itemIndex < tabs.length; itemIndex += 1) {
        var isActive = itemIndex === index;
        tabs[itemIndex].classList.toggle('is-active', isActive);
        tabs[itemIndex].setAttribute('aria-selected', isActive ? 'true' : 'false');
      }

      track.style.transform = 'translate3d(' + (-index * 100) + '%, 0, 0)';
    }

    function startAutoPlay() {
      stopAutoPlay();
      timerId = window.setInterval(function () {
        setActive(activeIndex + 1);
      }, delay);
    }

    function stopAutoPlay() {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    }

    for (var index = 0; index < tabs.length; index += 1) {
      (function (tabIndex) {
        tabs[tabIndex].addEventListener('click', function () {
          setActive(tabIndex);
          startAutoPlay();
        });
      })(index);
    }

    section.addEventListener('mouseenter', stopAutoPlay);
    section.addEventListener('mouseleave', startAutoPlay);
    section.addEventListener('focusin', stopAutoPlay);
    section.addEventListener('focusout', startAutoPlay);

    setActive(activeIndex);
    startAutoPlay();
  }

  function setupPartnerMarquee(container) {
    var track = container.querySelector('.about-partners-track');
    if (!track) {
      return;
    }

    var originalItems = Array.prototype.slice.call(track.children);
    if (!originalItems.length) {
      return;
    }

    for (var index = 0; index < originalItems.length; index += 1) {
      track.appendChild(originalItems[index].cloneNode(true));
    }

    var singleSetWidth = 0;
    var offset = 0;
    var lastTime = null;
    var speed = 42;

    function calculateWidth() {
      var styles = window.getComputedStyle(track);
      var gap = parseFloat(styles.columnGap || styles.gap || 0) || 0;

      singleSetWidth = 0;
      for (var itemIndex = 0; itemIndex < originalItems.length; itemIndex += 1) {
        singleSetWidth += originalItems[itemIndex].offsetWidth;
      }
      singleSetWidth += (originalItems.length - 1) * gap;
    }

    function step(timestamp) {
      if (lastTime === null) {
        lastTime = timestamp;
      }

      var delta = timestamp - lastTime;
      lastTime = timestamp;
      offset += speed * (delta / 1000);

      if (singleSetWidth > 0 && offset >= singleSetWidth) {
        offset -= singleSetWidth;
      }

      track.style.transform = 'translate3d(' + (-offset) + 'px, 0, 0)';
      window.requestAnimationFrame(step);
    }

    calculateWidth();
    window.addEventListener('resize', calculateWidth);
    window.requestAnimationFrame(step);
  }

  function setupCertificates(section) {
    var viewport = section.querySelector('[data-certificates-viewport]');
    var track = section.querySelector('[data-certificates-track]');
    var prevButton = section.querySelector('[data-certificates-prev]');
    var nextButton = section.querySelector('[data-certificates-next]');
    var originalSlides = track ? Array.prototype.slice.call(track.children) : null;
    var currentIndex = 0;
    var cloneCount = 0;
    var timerId = null;
    var delay = 3600;
    var transitionDuration = 'transform .5s ease';

    if (!viewport || !track || !originalSlides || !originalSlides.length || !prevButton || !nextButton) {
      return;
    }

    function getGap() {
      var styles = window.getComputedStyle(track);
      return parseFloat(styles.columnGap || styles.gap || 0) || 0;
    }

    function getVisibleCount() {
      if (window.innerWidth <= 575.98) {
        return 1;
      }

      if (window.innerWidth <= 991.98) {
        return 2;
      }

      if (window.innerWidth <= 1199.98) {
        return 3;
      }

      return 4;
    }

    function getSlides() {
      return track.children;
    }

    function getStepWidth() {
      var gap = getGap();
      var slides = getSlides();

      if (!slides.length) {
        return 0;
      }

      return slides[0].offsetWidth + gap;
    }

    function getRealIndex() {
      var realIndex = currentIndex - cloneCount;
      var length = originalSlides.length;

      while (realIndex < 0) {
        realIndex += length;
      }

      while (realIndex >= length) {
        realIndex -= length;
      }

      return realIndex;
    }

    function setTrackPosition(index, animate) {
      var distance = getStepWidth() * index;

      track.style.transition = animate ? transitionDuration : 'none';
      track.style.transform = 'translate3d(' + (-distance) + 'px, 0, 0)';

      if (!animate) {
        track.offsetHeight;
        track.style.transition = transitionDuration;
      }
    }

    function updateControls() {
      var disableControls = originalSlides.length <= getVisibleCount();
      prevButton.disabled = disableControls;
      nextButton.disabled = disableControls;
    }

    function rebuildTrack() {
      var fragment = document.createDocumentFragment();
      var visibleCount = getVisibleCount();
      var realIndex = getRealIndex();
      var prependIndex = 0;
      var appendIndex = 0;

      cloneCount = Math.min(visibleCount, originalSlides.length);

      track.innerHTML = '';

      for (prependIndex = originalSlides.length - cloneCount; prependIndex < originalSlides.length; prependIndex += 1) {
        fragment.appendChild(originalSlides[prependIndex].cloneNode(true));
      }

      for (appendIndex = 0; appendIndex < originalSlides.length; appendIndex += 1) {
        fragment.appendChild(originalSlides[appendIndex]);
      }

      for (appendIndex = 0; appendIndex < cloneCount; appendIndex += 1) {
        fragment.appendChild(originalSlides[appendIndex].cloneNode(true));
      }

      track.appendChild(fragment);
      currentIndex = realIndex + cloneCount;
      setTrackPosition(currentIndex, false);
      updateControls();
    }

    function normalizeIndex() {
      var minIndex = cloneCount;
      var maxIndex = originalSlides.length + cloneCount - 1;

      if (currentIndex < minIndex) {
        currentIndex += originalSlides.length;
        setTrackPosition(currentIndex, false);
      } else if (currentIndex > maxIndex) {
        currentIndex -= originalSlides.length;
        setTrackPosition(currentIndex, false);
      }
    }

    function update() {
      if (!getSlides().length) {
        return;
      }

      setTrackPosition(currentIndex, true);
      updateControls();
    }

    function goTo(index) {
      currentIndex = index;
      update();
    }

    function stopAutoPlay() {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    }

    function startAutoPlay() {
      stopAutoPlay();
      timerId = window.setInterval(function () {
        goTo(currentIndex + 1);
      }, delay);
    }

    prevButton.addEventListener('click', function () {
      goTo(currentIndex - 1);
      startAutoPlay();
    });

    nextButton.addEventListener('click', function () {
      goTo(currentIndex + 1);
      startAutoPlay();
    });

    track.addEventListener('transitionend', function () {
      normalizeIndex();
    });

    section.addEventListener('mouseenter', stopAutoPlay);
    section.addEventListener('mouseleave', startAutoPlay);
    section.addEventListener('focusin', stopAutoPlay);
    section.addEventListener('focusout', startAutoPlay);
    window.addEventListener('resize', rebuildTrack);

    rebuildTrack();
    startAutoPlay();
  }

  function initFacilities() {
    var sections = document.querySelectorAll('[data-about-facilities]');
    if (!sections.length) {
      return;
    }

    for (var index = 0; index < sections.length; index += 1) {
      setupFacilities(sections[index]);
    }
  }

  function initAboutPartners() {
    var containers = document.querySelectorAll('[data-about-partners]');
    if (!containers.length) {
      return;
    }

    for (var index = 0; index < containers.length; index += 1) {
      setupPartnerMarquee(containers[index]);
    }
  }

  function initCertificates() {
    var sections = document.querySelectorAll('[data-about-certificates]');
    if (!sections.length) {
      return;
    }

    for (var index = 0; index < sections.length; index += 1) {
      setupCertificates(sections[index]);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initFacilities();
      initAboutPartners();
      initCertificates();
    });
  } else {
    initFacilities();
    initAboutPartners();
    initCertificates();
  }
})();
