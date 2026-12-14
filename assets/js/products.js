(() => {
  const imageContainers = document.querySelectorAll('.products-category-section .market-card-image');

  imageContainers.forEach((container) => {
    const images = Array.from(container.querySelectorAll('img'));
    if (images.length <= 1) {
      return;
    }

    const track = document.createElement('span');
    track.className = 'market-card-image-track';

    images.forEach((image, index) => {
      const slide = document.createElement('span');
      slide.className = 'market-card-image-slide';

      image.remove();
      image.loading = index === 0 ? 'eager' : 'lazy';
      slide.appendChild(image);
      track.appendChild(slide);
    });

    container.appendChild(track);

    let currentIndex = 0;
    let timer = null;

    const setSlide = (index) => {
      currentIndex = index;
      track.style.transform = `translateX(-${index * 100}%)`;
    };

    const start = () => {
      if (timer !== null) {
        return;
      }

      timer = window.setInterval(() => {
        const nextIndex = (currentIndex + 1) % images.length;
        setSlide(nextIndex);
      }, 1100);
    };

    const stop = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }

      setSlide(0);
    };

    container.addEventListener('mouseenter', start);
    container.addEventListener('mouseleave', stop);
    container.addEventListener('focusin', start);
    container.addEventListener('focusout', stop);
  });
})();
