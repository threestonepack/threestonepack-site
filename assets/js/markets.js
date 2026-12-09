document.addEventListener('DOMContentLoaded', function () {
  var cardImages = document.querySelectorAll('.markets-section .market-card-image');

  function collectImageData(cardImage) {
    var imageList = [];
    var imageElements = cardImage.getElementsByTagName('img');
    var index;
    var imageElement;

    for (index = 0; index < imageElements.length; index++) {
      imageElement = imageElements[index];

      imageList.push({
        src: imageElement.getAttribute('src') || '',
        alt: imageElement.getAttribute('alt') || '',
        className: imageElement.getAttribute('class') || '',
        referrerPolicy: imageElement.getAttribute('referrerpolicy') || ''
      });
    }

    return imageList;
  }

  function preloadImages(imageList) {
    var index;
    var preloadImage;

    for (index = 1; index < imageList.length; index++) {
      preloadImage = document.createElement('img');
      preloadImage.src = imageList[index].src;
    }
  }

  function bindHoverSlider(cardImage) {
    var imageList;
    var trackElement;
    var timer = null;
    var currentIndex = 0;
    var delay = 1200;
    var index;
    var slideElement;
    var slideImage;

    imageList = collectImageData(cardImage);

    if (imageList.length <= 1) {
      return;
    }

    preloadImages(imageList);

    trackElement = document.createElement('span');
    trackElement.className = 'market-card-track';

    for (index = 0; index < imageList.length; index++) {
      slideElement = document.createElement('span');
      slideElement.className = 'market-card-slide';

      slideImage = document.createElement('img');
      slideImage.setAttribute('src', imageList[index].src);
      slideImage.setAttribute('alt', imageList[index].alt);
      slideImage.setAttribute('class', imageList[index].className);

      if (imageList[index].referrerPolicy) {
        slideImage.setAttribute('referrerpolicy', imageList[index].referrerPolicy);
      }

      slideElement.appendChild(slideImage);
      trackElement.appendChild(slideElement);
    }

    cardImage.innerHTML = '';
    cardImage.appendChild(trackElement);

    function clearPlayTimer() {
      if (timer) {
        window.clearTimeout(timer);
        timer = null;
      }
    }

    function showImage(nextIndex) {
      currentIndex = nextIndex;
      trackElement.style.transform = 'translateX(-' + (currentIndex * 100) + '%)';
    }

    function playNext() {
      if (currentIndex >= imageList.length - 1) {
        clearPlayTimer();
        return;
      }

      showImage(currentIndex + 1);

      if (currentIndex < imageList.length - 1) {
        timer = window.setTimeout(playNext, delay);
      }
    }

    cardImage.addEventListener('mouseenter', function () {
      clearPlayTimer();

      if (currentIndex < imageList.length - 1) {
        playNext();
      }
    });

    cardImage.addEventListener('mouseleave', function () {
      clearPlayTimer();
      showImage(0);
    });
  }

  Array.prototype.forEach.call(cardImages, bindHoverSlider);
});