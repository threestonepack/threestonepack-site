document.addEventListener('DOMContentLoaded', function () {
  var mainImage = document.getElementById('productDetailMainImage');
  var thumbs = document.querySelectorAll('.product-detail-thumb');
  var similarProductsTrack = document.getElementById('similarProductsTrack');

  if (mainImage && thumbs.length) {
    Array.prototype.forEach.call(thumbs, function (thumb) {
      thumb.addEventListener('click', function () {
        var targetImage = thumb.getAttribute('data-image');
        var index;

        if (!targetImage) {
          return;
        }

        mainImage.setAttribute('src', targetImage);

        for (index = 0; index < thumbs.length; index++) {
          thumbs[index].classList.remove('is-active');
        }

        thumb.classList.add('is-active');
      });
    });
  }

  var mainImageWrap = document.getElementById('productDetailMainImageWrap');
  if (mainImageWrap && mainImage) {
    var zoomScale = 2.5;

    mainImageWrap.addEventListener('mouseenter', function () {
      mainImageWrap.classList.add('is-zooming');
      mainImage.style.transform = 'scale(' + zoomScale + ')';
    });

    mainImageWrap.addEventListener('mousemove', function (event) {
      var rect = mainImageWrap.getBoundingClientRect();
      var x = ((event.clientX - rect.left) / rect.width) * 100;
      var y = ((event.clientY - rect.top) / rect.height) * 100;
      mainImage.style.transformOrigin = x + '% ' + y + '%';
    });

    mainImageWrap.addEventListener('mouseleave', function () {
      mainImageWrap.classList.remove('is-zooming');
      mainImage.style.transform = '';
      mainImage.style.transformOrigin = '';
    });
  }


  function bindLoopSlider(trackElement, options) {
    var viewportElement;
    var sliderRoot;
    var prevButton;
    var nextButton;
    var originalSlides;
    var currentIndex = 0;
    var visibleCount = 1;
    var slideWidth = 0;
    var autoTimer = null;
    var resizeTimer = null;
    var isAnimating = false;
    var autoplayDelay = options && options.autoplayDelay ? options.autoplayDelay : 3200;

    if (!trackElement) {
      return;
    }

    viewportElement = trackElement.parentNode;
    sliderRoot = viewportElement ? viewportElement.parentNode : null;
    prevButton = sliderRoot ? sliderRoot.querySelector('.product-detail-carousel-nav.is-prev[data-target="#' + trackElement.id + '"]') : null;
    nextButton = sliderRoot ? sliderRoot.querySelector('.product-detail-carousel-nav.is-next[data-target="#' + trackElement.id + '"]') : null;
    originalSlides = Array.prototype.slice.call(trackElement.children);

    if (!viewportElement || originalSlides.length <= 1) {
      return;
    }

    trackElement.classList.add('is-infinite-slider');

    function getVisibleCount() {
      var desktopCount = options && options.desktopVisible ? options.desktopVisible : 3;

      if (window.innerWidth < 576) {
        return 1;
      }

      if (window.innerWidth < 992) {
        return 2;
      }

      return Math.min(desktopCount, originalSlides.length);
    }

    function setTransition(enabled) {
      trackElement.style.transition = enabled ? 'transform .75s ease' : 'none';
    }

    function renderTrack() {
      var fragment = document.createDocumentFragment();
      var prependCount = Math.min(visibleCount, originalSlides.length);
      var appendCount = Math.min(visibleCount, originalSlides.length);
      var index;
      var cloneNode;

      trackElement.innerHTML = '';

      for (index = originalSlides.length - prependCount; index < originalSlides.length; index++) {
        cloneNode = originalSlides[index].cloneNode(true);
        cloneNode.setAttribute('data-clone', 'true');
        fragment.appendChild(cloneNode);
      }

      for (index = 0; index < originalSlides.length; index++) {
        fragment.appendChild(originalSlides[index].cloneNode(true));
      }

      for (index = 0; index < appendCount; index++) {
        cloneNode = originalSlides[index].cloneNode(true);
        cloneNode.setAttribute('data-clone', 'true');
        fragment.appendChild(cloneNode);
      }

      trackElement.appendChild(fragment);
      currentIndex = visibleCount;
    }

    function updateSlideMetrics() {
      var slides = trackElement.children;
      var index;

      visibleCount = getVisibleCount();
      slideWidth = viewportElement.clientWidth / visibleCount;

      for (index = 0; index < slides.length; index++) {
        slides[index].style.width = slideWidth + 'px';
        slides[index].style.flex = '0 0 ' + slideWidth + 'px';
      }

      setTransition(false);
      trackElement.style.transform = 'translateX(-' + (currentIndex * slideWidth) + 'px)';
    }

    function goTo(index, animated) {
      currentIndex = index;
      isAnimating = animated;
      setTransition(animated);
      trackElement.style.transform = 'translateX(-' + (currentIndex * slideWidth) + 'px)';

      if (!animated) {
        isAnimating = false;
      }
    }

    function moveNext() {
      if (isAnimating) {
        return;
      }

      goTo(currentIndex + 1, true);
    }

    function movePrev() {
      if (isAnimating) {
        return;
      }

      goTo(currentIndex - 1, true);
    }

    function startAutoPlay() {
      if (options && options.autoplay === false) {
        return;
      }

      stopAutoPlay();
      autoTimer = window.setInterval(moveNext, autoplayDelay);
    }

    function stopAutoPlay() {
      if (autoTimer) {
        window.clearInterval(autoTimer);
        autoTimer = null;
      }
    }

    function rebuildSlider() {
      visibleCount = getVisibleCount();
      renderTrack();
      updateSlideMetrics();
    }

    if (prevButton) {
      prevButton.addEventListener('click', function () {
        stopAutoPlay();
        movePrev();
        startAutoPlay();
      });
    }

    if (nextButton) {
      nextButton.addEventListener('click', function () {
        stopAutoPlay();
        moveNext();
        startAutoPlay();
      });
    }

    sliderRoot.addEventListener('mouseenter', stopAutoPlay);
    sliderRoot.addEventListener('mouseleave', startAutoPlay);

    trackElement.addEventListener('transitionend', function () {
      isAnimating = false;

      if (currentIndex >= originalSlides.length + visibleCount) {
        goTo(visibleCount, false);
        return;
      }

      if (currentIndex < visibleCount) {
        goTo(originalSlides.length + visibleCount - 1, false);
      }
    });

    window.addEventListener('resize', function () {
      if (resizeTimer) {
        window.clearTimeout(resizeTimer);
      }

      resizeTimer = window.setTimeout(function () {
        rebuildSlider();
      }, 160);
    });

    rebuildSlider();
    startAutoPlay();
  }

  bindLoopSlider(similarProductsTrack, {
    desktopVisible: 3,
    autoplayDelay: 3400
  });
});