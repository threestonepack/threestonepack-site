(function () {
    var navbar = document.getElementById('mainNavbar');
    function onScroll() {
        if (window.scrollY > 60) {
            navbar.classList.add('nav-scrolled');
        } else {
            navbar.classList.remove('nav-scrolled');
        }
    }
    document.querySelector('.search-trigger').addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        document.querySelector('.header-search-box').classList.toggle('show');
    });
    // window.addEventListener('scroll', onScroll, { passive: true });
    // onScroll();
})();

(function () {
    var isDesktop = function () { return window.innerWidth >= 992; };

    // 顶级菜单：桌面端 hover 展开/收起，移动端点击切换
    document.querySelectorAll('.navbar-nav > .nav-item.dropdown').forEach(function (item) {
        var toggle = item.querySelector(':scope > .dropdown-toggle');
        var menu = item.querySelector(':scope > .dropdown-menu');

        if (!toggle || !menu) {
            return;
        }

        // 桌面端：鼠标悬停展开
        item.addEventListener('mouseenter', function () {
            if (!isDesktop()) {
                return;
            }
            item.classList.add('show');
            toggle.classList.add('show');
            toggle.setAttribute('aria-expanded', 'true');
            menu.classList.add('show');
        });

        // 桌面端：鼠标离开收起
        item.addEventListener('mouseleave', function () {
            if (!isDesktop()) {
                return;
            }
            item.classList.remove('show');
            toggle.classList.remove('show');
            toggle.setAttribute('aria-expanded', 'false');
            menu.classList.remove('show');

            // 同时关闭该顶级菜单内已展开的子菜单
            item.querySelectorAll('.dropdown-submenu.show').forEach(function (sub) {
                sub.classList.remove('show');
            });
        });

        // 移动端：点击单独的 chevron 按钮才切换菜单;链接文本保持原生跳转
        var mobileToggleBtn = item.querySelector(':scope > .nav-mobile-toggle');
        if (mobileToggleBtn) {
            mobileToggleBtn.addEventListener('click', function (e) {
                if (isDesktop()) { return; }
                e.preventDefault();
                e.stopPropagation();

                var isOpen = item.classList.contains('show');

                // 关闭所有其他展开的顶级菜单
                document.querySelectorAll('.navbar-nav > .nav-item.dropdown.show').forEach(function (otherItem) {
                    if (otherItem !== item) {
                        otherItem.classList.remove('show');
                        var otherToggle = otherItem.querySelector(':scope > .dropdown-toggle');
                        var otherMenu = otherItem.querySelector(':scope > .dropdown-menu');
                        var otherBtn = otherItem.querySelector(':scope > .nav-mobile-toggle');
                        if (otherToggle) otherToggle.classList.remove('show');
                        if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
                        if (otherMenu) otherMenu.classList.remove('show');
                    }
                });

                if (isOpen) {
                    item.classList.remove('show');
                    toggle.classList.remove('show');
                    mobileToggleBtn.setAttribute('aria-expanded', 'false');
                    menu.classList.remove('show');
                } else {
                    item.classList.add('show');
                    toggle.classList.add('show');
                    mobileToggleBtn.setAttribute('aria-expanded', 'true');
                    menu.classList.add('show');
                }
            });
        }
    });

    // 桌面端：鼠标悬停展开子菜单
    document.querySelectorAll('.dropdown-submenu').forEach(function (el) {
        var toggle = el.querySelector(':scope > .dropdown-toggle');
        var menu = el.querySelector(':scope > .dropdown-menu');

        el.addEventListener('mouseenter', function () {
            if (!isDesktop()) {
                return;
            }

            this.classList.add('show');
            if (toggle) {
                toggle.classList.add('show');
                toggle.setAttribute('aria-expanded', 'true');
            }
            if (menu) {
                menu.classList.add('show');
            }
        });

        el.addEventListener('mouseleave', function () {
            if (!isDesktop()) {
                return;
            }

            this.classList.remove('show');
            if (toggle) {
                toggle.classList.remove('show');
                toggle.setAttribute('aria-expanded', 'false');
            }
            if (menu) {
                menu.classList.remove('show');
            }
        });

        // 移动端：点击独立的 chevron 按钮展开/收起子菜单;链接文本保持原生跳转
        var submenuBtn = el.querySelector(':scope > .dropdown-submenu-toggle');
        if (submenuBtn && menu) {
            submenuBtn.addEventListener('click', function (e) {
                if (isDesktop()) { return; }
                e.preventDefault();
                e.stopPropagation();

                var isOpen = el.classList.contains('show');

                // 互斥：展开前先关闭同级其他已展开的子菜单
                if (!isOpen) {
                    var parentMenu = el.parentElement;
                    if (parentMenu) {
                        parentMenu.querySelectorAll(':scope > .dropdown-submenu.show').forEach(function (other) {
                            if (other === el) return;
                            other.classList.remove('show');
                            var otherToggle = other.querySelector(':scope > .dropdown-toggle');
                            var otherBtn = other.querySelector(':scope > .dropdown-submenu-toggle');
                            var otherMenu = other.querySelector(':scope > .dropdown-menu');
                            if (otherToggle) otherToggle.classList.remove('show');
                            if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
                            if (otherMenu) otherMenu.classList.remove('show');
                        });
                    }
                }

                el.classList.toggle('show', !isOpen);
                if (toggle) toggle.classList.toggle('show', !isOpen);
                submenuBtn.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
                menu.classList.toggle('show', !isOpen);
            });
        }
    });
})();document.addEventListener('DOMContentLoaded', function () {

    function collectImageData(container, groupName) {
        var imageList = [];
        var imageElements = container.getElementsByTagName('img');
        var index;
        var imageElement;

        for (index = 0; index < imageElements.length; index++) {
            imageElement = imageElements[index];

            if (groupName && imageElement.getAttribute('data-group') !== groupName) {
                continue;
            }

            imageList.push({
                src: imageElement.getAttribute('src') || '',
                alt: imageElement.getAttribute('alt') || '',
                title: imageElement.getAttribute('title') || '',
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

    function createSlideElement(imageData) {
        var slideElement = document.createElement('span');
        var slideImage = document.createElement('img');

        slideElement.className = 'market-card-slide';
        slideImage.setAttribute('src', imageData.src);
        slideImage.setAttribute('alt', imageData.alt);
        slideImage.setAttribute('class', imageData.className);

        if (imageData.title) {
            slideImage.setAttribute('title', imageData.title);
        }

        if (imageData.referrerPolicy) {
            slideImage.setAttribute('referrerpolicy', imageData.referrerPolicy);
        }

        slideElement.appendChild(slideImage);
        return slideElement;
    }

    /* ============================================================
       证书/合作伙伴卡:无缝匀速滚动(marquee)
       两组相同内容首尾相接,滚满一组宽度即归零,视觉无缝;
       小于768px自动滚动,桌面端保持静止
       ============================================================ */
    function bindMarqueeSlider(card) {
        var imageList = collectImageData(card);

        if (!imageList.length) {
            return;
        }

        var speed = 50; /* 滚动速度:像素/秒,调这里 */
        var trackElement = document.createElement('span');
        var groupA;
        var groupB;
        var offset = 0;
        var paused = true;   /* 默认静止,仅移动端自动滚动 */
        var lastTime = null;

        trackElement.className = 'cp-marquee-track';

        function shouldAutoPlay() {
            return window.innerWidth < 768;
        }

        function syncPauseState() {
            paused = !shouldAutoPlay();
        }

        function buildGroup() {
            var group = document.createElement('span');
            var index;

            group.className = 'cp-marquee-group';

            for (index = 0; index < imageList.length; index++) {
                group.appendChild(createSlideElement(imageList[index]).firstChild);
            }

            return group;
        }

        groupA = buildGroup();
        groupB = buildGroup();
        trackElement.appendChild(groupA);
        trackElement.appendChild(groupB);

        card.innerHTML = '';
        card.appendChild(trackElement);

        /* 内容不足一屏时补拷贝,保证滚动过程中不露白 */
        function ensureFill() {
            var guard = 0;
            var index;

            while (groupA.offsetWidth > 0 && groupA.offsetWidth < card.offsetWidth && guard < 10) {
                for (index = 0; index < imageList.length; index++) {
                    groupA.appendChild(createSlideElement(imageList[index]).firstChild);
                    groupB.appendChild(createSlideElement(imageList[index]).firstChild);
                }
                guard++;
            }
        }

        function tick(now) {
            var half;
            var dt;

            if (lastTime === null) {
                lastTime = now;
            }

            dt = (now - lastTime) / 1000;
            lastTime = now;

            /* 切走标签页再回来时 dt 会很大,丢弃这一帧避免跳跃 */
            if (dt > 0.5) {
                dt = 0;
            }

            if (!paused) {
                offset += speed * dt;
                half = groupA.offsetWidth;

                if (half > 0 && offset >= half) {
                    offset -= half;
                }

                trackElement.style.transform = 'translateX(-' + offset + 'px)';
            }
            else {
                trackElement.style.transform = 'translateX(0)';
            }

            window.requestAnimationFrame(tick);
        }

        syncPauseState();
        ensureFill();
        window.addEventListener('load', ensureFill); /* 图片加载完成后宽度才准确 */
        window.addEventListener('resize', function () {
            if (shouldAutoPlay()) {
                paused = false;
            } else {
                paused = true;
            }
        });
        window.requestAnimationFrame(tick);
    }

    /* ============================================================
       Markets 卡:悬停时播放,播到最后一张停住,移开复位
       (只有 1 张图时不切换)
       ============================================================ */
    function bindHoverSlider(cardImage) {
        var imageList = collectImageData(cardImage);
        var trackElement;
        var timer = null;
        var currentIndex = 0;
        var delay = 1200;
        var index;

        if (imageList.length <= 1) {
            return;
        }

        preloadImages(imageList);

        trackElement = document.createElement('span');
        trackElement.className = 'market-card-track';

        for (index = 0; index < imageList.length; index++) {
            trackElement.appendChild(createSlideElement(imageList[index]));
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

    Array.prototype.forEach.call(
        document.querySelectorAll('.markets-section .market-card-image'),
        bindHoverSlider
    );

    Array.prototype.forEach.call(
        document.querySelectorAll('.story-cp-slider'),
        bindMarqueeSlider
    );

    var faqToggle = document.getElementById('productFaqToggle');
  var faqPanel = document.getElementById('productFaqPanel');
  var faqClose = document.getElementById('productFaqClose');

  if (faqToggle && faqPanel) {
    faqToggle.addEventListener('click', function () {
      var isHidden = faqPanel.hasAttribute('hidden');
      if (isHidden) {
        faqPanel.removeAttribute('hidden');
        faqToggle.setAttribute('aria-expanded', 'true');
      } else {
        faqPanel.setAttribute('hidden', '');
        faqToggle.setAttribute('aria-expanded', 'false');
      }
    });

    if (faqClose) {
      faqClose.addEventListener('click', function () {
        faqPanel.setAttribute('hidden', '');
        faqToggle.setAttribute('aria-expanded', 'false');
      });
    }

    var faqQuestions = faqPanel.querySelectorAll('.product-faq-question');
    Array.prototype.forEach.call(faqQuestions, function (question) {
      question.addEventListener('click', function () {
        var answerId = question.getAttribute('aria-controls');
        var answer = answerId ? document.getElementById(answerId) : null;
        if (!answer) {
          return;
        }
        var expanded = question.getAttribute('aria-expanded') === 'true';
        if (expanded) {
          question.setAttribute('aria-expanded', 'false');
          answer.setAttribute('hidden', '');
        } else {
          question.setAttribute('aria-expanded', 'true');
          answer.removeAttribute('hidden');
        }
      });
    });
  }
});
